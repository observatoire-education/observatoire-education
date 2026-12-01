// Indicateurs d'encadrement H/E et E/S de la DEPP (sources moyens_public et moyens_prive), à partir des tables
// `moyens` et `sommes_moyens` (pipeline/sql/10_moyens.sql). Chaque niveau de formation d'un établissement se compare
// à la moyenne Σ / Σ du même niveau, par secteur. Une valeur absente n'est jamais un zéro.
import { REGIONS } from "@obs/shared/collectivites";
import type { LigneMoyensTerritoire, MoyensTerritoire } from "@obs/shared/donnees";
import { estSecondDegre } from "@obs/shared/libelles";
import type {
  CodeMoyens, Famille, MoyensEnseignement, Niveau, NiveauFormation, ReferenceMoyens, Secteur, SourceId, StatutMoyens, ValeurMoyens,
} from "@obs/shared/types";
import type { Db } from "./db.ts";

/** Ordre d'affichage des niveaux de formation. */
export const NIVEAUX_FORMATION: NiveauFormation[] = ["college", "segpa", "lgt", "lp", "prepa_seconde", "sts", "cpge", "erea"];
const CODES: CodeMoyens[] = ["h_e", "e_s"];
const NIVEAUX: Niveau[] = ["departement", "academie", "france"];
const SOURCE_DU_SECTEUR: Record<string, SourceId> = { public: "moyens_public", prive_sous_contrat: "moyens_prive" };

interface Ligne {
  uai: string; source: SourceId; rentree: number; niveau: NiveauFormation;
  h_e: number | null; e_s: number | null; statut_h_e: StatutMoyens; statut_e_s: StatutMoyens;
}
export interface Somme {
  niveau_formation: NiveauFormation; secteur: string; niveau: string; territoire: string; rentree: number;
  heures: number | null; eleves: number | null; eleves_ponderes: number | null; heures_structures: number | null;
  n_h_e: number; n_e_s: number;
}

/** Moyenne Σ / Σ d'un code, null sans établissement retenu. */
export function moyenneDe(s: Pick<Somme, "heures" | "eleves" | "eleves_ponderes" | "heures_structures" | "n_h_e" | "n_e_s"> | undefined, code: CodeMoyens): number | null {
  if (!s) return null;
  if (code === "h_e") return s.n_h_e > 0 && s.eleves ? s.heures! / s.eleves : null;
  return s.n_e_s > 0 && s.heures_structures ? s.eleves_ponderes! / s.heures_structures : null;
}
const nombreDe = (s: Pick<Somme, "n_h_e" | "n_e_s"> | undefined, code: CodeMoyens): number => (s ? (code === "h_e" ? s.n_h_e : s.n_e_s) : 0);

export async function sommesMoyens(db: Db): Promise<Somme[]> {
  return db.sql<Somme>("select * from sommes_moyens");
}

/** Bloc de chaque fiche du second degré : null si l'UAI n'a aucune ligne dans la dernière rentrée de sa source. */
export async function calculerMoyens(db: Db): Promise<Map<string, MoyensEnseignement | null>> {
  const dernieres = new Map(
    (await db.sql<{ source: SourceId; r: number }>("select source, max(rentree)::integer as r from moyens_lignes group by source"))
      .map((l) => [l.source, l.r]),
  );
  const lignes = await db.sql<Ligne>(
    "select uai, source, rentree, niveau, h_e, e_s, statut_h_e, statut_e_s from moyens order by uai",
  );
  const sommes = new Map<string, Somme>();
  for (const s of await sommesMoyens(db)) sommes.set([s.niveau_formation, s.secteur, s.niveau, s.territoire, s.rentree].join("|"), s);
  const fiches = await db.sql<{ uai: string; famille: Famille; secteur: string; dep: string; aca: string }>(
    "select uai, famille, secteur, dep, aca from fiches_etab",
  );
  const parUai = Map.groupBy(lignes, (l) => l.uai);

  const resultat = new Map<string, MoyensEnseignement | null>();
  for (const f of fiches) {
    if (!estSecondDegre(f.famille)) continue;
    const source = SOURCE_DU_SECTEUR[f.secteur];
    const rentree = source ? dernieres.get(source) : undefined;
    const deLaFiche = (parUai.get(f.uai) ?? []).filter((l) => l.source === source && l.rentree === rentree);
    if (!source || rentree === undefined || !deLaFiche.length) {
      resultat.set(f.uai, null);
      continue;
    }
    const territoire = (n: Niveau) => (n === "france" ? "FR" : n === "departement" ? f.dep : f.aca);
    const comparaisons = (nf: NiveauFormation, code: CodeMoyens): ReferenceMoyens[] =>
      NIVEAUX.map((n) => {
        const pub = sommes.get([nf, "public", n, territoire(n), rentree].join("|"));
        const pri = sommes.get([nf, "prive_sous_contrat", n, territoire(n), rentree].join("|"));
        return { niveau: n, public: moyenneDe(pub, code), prive: moyenneDe(pri, code), n: { public: nombreDe(pub, code), prive: nombreDe(pri, code) } };
      });
    const niveaux = NIVEAUX_FORMATION.flatMap((nf) => {
      const l = deLaFiche.find((x) => x.niveau === nf);
      if (!l) return [];
      const valeurs: ValeurMoyens[] = CODES.map((code) => ({
        code, valeur: l[code], statut: code === "h_e" ? l.statut_h_e : l.statut_e_s, comparaisons: comparaisons(nf, code),
      }));
      return [{ niveau: nf, valeurs }];
    });
    resultat.set(f.uai, { source, rentree, niveaux });
  }
  return resultat;
}

// --- Contrôle par les totaux départementaux de la DEPP ---

/** Écart toléré entre le total publié et le Σ / Σ recalculé, au-delà duquel `bun run data` avertit. */
export const SEUILS_CONTROLE: Record<CodeMoyens, number> = { h_e: 0.05, e_s: 0.5 };

export interface TotalMoyens { secteur: Secteur; rentree: number; dep_libelle: string; h_e: number | null; e_s: number | null }
export interface EcartTotal { secteur: Secteur; rentree: number; departement: string; code: CodeMoyens; publie: number; calcule: number }

/** Écarts au-delà des seuils ; un total sans calcul correspondant (ou l'inverse) est ignoré. */
export function ecartsTotaux(publies: TotalMoyens[], calcules: TotalMoyens[], seuils = SEUILS_CONTROLE): EcartTotal[] {
  const cle = (t: TotalMoyens) => [t.secteur, t.rentree, t.dep_libelle].join("|");
  const index = new Map(calcules.map((c) => [cle(c), c]));
  const ecarts: EcartTotal[] = [];
  for (const p of publies) {
    const c = index.get(cle(p));
    if (!c) continue;
    for (const code of CODES) {
      const publie = p[code];
      const calcule = c[code];
      if (publie === null || calcule === null) continue;
      if (Math.abs(publie - calcule) > seuils[code]) {
        ecarts.push({ secteur: p.secteur, rentree: p.rentree, departement: p.dep_libelle, code, publie, calcule });
      }
    }
  }
  return ecarts;
}

export async function controlerTotaux(db: Db): Promise<EcartTotal[]> {
  const q = (table: string) => db.sql<TotalMoyens>(`select secteur, rentree, dep_libelle, h_e, e_s from ${table} order by all`);
  return ecartsTotaux(await q("moyens_totaux_depp"), await q("moyens_totaux_calcules"));
}

// --- Pages de territoire ---

type NiveauPage = "departement" | "academie" | "region" | "france";
type Sommes = Pick<Somme, "heures" | "eleves" | "eleves_ponderes" | "heures_structures" | "n_h_e" | "n_e_s">;

const additionner = (a: Sommes, b: Sommes): Sommes => ({
  heures: (a.heures ?? 0) + (b.heures ?? 0),
  eleves: (a.eleves ?? 0) + (b.eleves ?? 0),
  eleves_ponderes: (a.eleves_ponderes ?? 0) + (b.eleves_ponderes ?? 0),
  heures_structures: (a.heures_structures ?? 0) + (b.heures_structures ?? 0),
  n_h_e: a.n_h_e + b.n_h_e,
  n_e_s: a.n_e_s + b.n_e_s,
});

/**
 * Tableaux des pages département, académie, région et France, à la dernière rentrée de `sommes_moyens`. La région
 * additionne les sommes de ses départements puis divise (jamais une moyenne de moyennes). null : aucune ligne.
 */
export async function moyensTerritoire(db: Db): Promise<(niveau: NiveauPage, code: string) => MoyensTerritoire | null> {
  const toutes = await sommesMoyens(db);
  // Dernière rentrée de chaque secteur : un jeu publié plus tard que l'autre ne vide pas ses colonnes.
  const derniere = new Map<string, number>();
  for (const s of toutes) derniere.set(s.secteur, Math.max(derniere.get(s.secteur) ?? s.rentree, s.rentree));
  const rentree = derniere.get("public") ?? derniere.get("prive_sous_contrat");
  const rentreePrive = derniere.get("prive_sous_contrat");
  const sommes = toutes.filter((s) => s.rentree === derniere.get(s.secteur));
  const index = new Map(sommes.map((s) => [[s.niveau_formation, s.secteur, s.niveau, s.territoire].join("|"), s]));
  const de = (nf: NiveauFormation, secteur: string, niveau: NiveauPage, code: string): Sommes | undefined => {
    if (niveau !== "region") return index.get([nf, secteur, niveau, code].join("|"));
    const deps = REGIONS.find((r) => r.code === code)?.deps ?? [];
    const parts = deps.map((d) => index.get([nf, secteur, "departement", d].join("|"))).filter((x): x is Somme => x !== undefined);
    return parts.length ? parts.reduce<Sommes>(additionner, { heures: 0, eleves: 0, eleves_ponderes: 0, heures_structures: 0, n_h_e: 0, n_e_s: 0 }) : undefined;
  };
  return (niveau, code) => {
    const lignes: LigneMoyensTerritoire[] = [];
    for (const nf of NIVEAUX_FORMATION) {
      const pub = de(nf, "public", niveau, code);
      const pri = de(nf, "prive_sous_contrat", niveau, code);
      if (!pub && !pri) continue;
      for (const c of CODES) {
        const ligne: LigneMoyensTerritoire = {
          niveau: nf, code: c, public: moyenneDe(pub, c), prive: moyenneDe(pri, c), n: { public: nombreDe(pub, c), prive: nombreDe(pri, c) },
        };
        if (niveau !== "france") {
          const fPub = de(nf, "public", "france", "FR");
          const fPri = de(nf, "prive_sous_contrat", "france", "FR");
          ligne.france = { public: moyenneDe(fPub, c), prive: moyenneDe(fPri, c), n: { public: nombreDe(fPub, c), prive: nombreDe(fPri, c) } };
        }
        lignes.push(ligne);
      }
    }
    if (!lignes.length || rentree === undefined) return null;
    return { rentree, ...(rentreePrive !== undefined && rentreePrive !== rentree ? { rentreePrive } : {}), lignes };
  };
}
