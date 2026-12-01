// Écoles de Marseille : bloc par école (travaux du quotidien, Plan Écoles, audit 2019, amiante) et synthèse de la page
// commune, à partir des tables de l'étape des données figées (figees/etape.ts). Une école n'a le bloc que si son
// rattachement a été relu (verifie) ; la synthèse porte sur toutes les écoles de la carte, rattachées ou non.
import type { SyntheseEcolesVille } from "@obs/shared/donnees";
import { LIBELLES_POSTES_AUDIT } from "@obs/shared/libelles";
import type { EcoleVille, SourceFigee, SourceRef } from "@obs/shared/types";
import type { Db } from "./db.ts";
import { normaliserNom } from "./figees/rattachement.ts";

const FAMILLES = ["upep", "locaux", "equipement"] as const;
const arrondi1 = (x: number) => Math.round(x * 10) / 10;
const n = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
/** Somme des montants publiés ; null si aucun ne l'est (jamais 0 pour une absence). */
const somme = (v: (number | null)[]): number | null => (v.some((x) => x !== null) ? v.reduce<number>((s, x) => s + (x ?? 0), 0) : null);

/** Références des sources figées présentes, pour les sources citées par les fiches et la page Sources. */
export async function refsFigees(db: Db): Promise<Partial<Record<SourceFigee, SourceRef>>> {
  const lignes = await db.sql<{ id: SourceFigee; titre: string; producteur: string; page_url: string; releve: string; archive: string | null }>(
    "select id, titre, producteur, page_url, releve, archive from fg_provenance");
  return Object.fromEntries(lignes.map((l) => [l.id, {
    id: l.id, producteur: l.producteur, titre: l.titre, pageUrl: l.page_url, rentree: null, collecteLe: l.releve,
    // Page de la release qui archive les fichiers d'origine ; à défaut, la page du jeu.
    brutUrl: l.archive ? l.archive.replace(/\/releases\/download\/([^/]+)\/.*$/, "/releases/tag/$1") : l.page_url,
  } satisfies SourceRef]));
}

export async function calculerEcolesVille(db: Db): Promise<Map<string, EcoleVille>> {
  const res = new Map<string, EcoleVille>();
  const [{ releve } = { releve: null }] = await db.sql<{ releve: string | null }>(
    "select releve from fg_provenance where id = 'figee_marseille_carte_ecoles'");
  const entree = (uai: string): EcoleVille => {
    let e = res.get(uai);
    if (!e) res.set(uai, (e = { releveLe: null, lienVille: null, plan: null, travaux: [], audit: null, amiante: [] }));
    return e;
  };

  // Carte de la Ville : rattachements relus seulement
  const plans = await db.sql<{
    uai: string; vague: number | null; spem: boolean | null; type_gros_travaux: string | null; livraison: number | null; montant_spem: number | null; lien_ville: string | null;
  }>(`select e.uai, p.vague, p.spem, p.type_gros_travaux, p.livraison, p.montant_spem, p.lien_ville
      from fg_carte_plan p join fg_carte_ecoles e using (id_ville)
      where e.verifie and e.uai is not null order by e.uai, p.id_ville`);
  for (const p of plans) {
    const e = entree(p.uai);
    e.releveLe = releve;
    // Lien tiré des données de la Ville : http(s) seulement (jamais javascript: ni autre schéma)
    if (p.lien_ville && /^https?:\/\//i.test(p.lien_ville)) e.lienVille ??= p.lien_ville;
    const vague = n(p.vague);
    if (e.plan === null && (vague === 1 || vague === 2 || vague === 3)) {
      e.plan = { vague, spem: p.spem, typeGrosTravaux: p.type_gros_travaux, livraison: n(p.livraison), montant: n(p.montant_spem) };
    }
  }
  const travaux = await db.sql<{ uai: string; annee: number; categories: string; montant: number | null }>(
    `select e.uai, t.annee, t.categories, t.montant
     from fg_carte_travaux t join fg_carte_ecoles e using (id_ville)
     where e.verifie and e.uai is not null order by e.uai, t.annee, t.id_ville`);
  for (const t of travaux) {
    const e = entree(t.uai);
    e.releveLe = releve;
    const annee = Number(t.annee);
    const categories = t.categories.split(" | ").filter(Boolean);
    const montant = n(t.montant);
    // École primaire décrite par deux lignes de la Ville (élémentaire et maternelle) : une seule année, catégories
    // réunies, montants publiés additionnés (null si aucun ne l'est).
    const meme = e.travaux.find((x) => x.annee === annee);
    if (meme) {
      meme.categories = [...new Set([...meme.categories, ...categories])];
      meme.montant = meme.montant === null && montant === null ? null : (meme.montant ?? 0) + (montant ?? 0);
    } else e.travaux.push({ annee, categories, montant });
  }

  // Audit 2019 : synthèse rattachée et relue ; la première par UAI (numéro d'équipement croissant)
  const sites = await db.sql<{
    uai: string; equipement: string; prestataire: "qualiconsult" | "second"; date_visite: string | null; statut: string;
    url_synthese: string; archive_synthese: string | null;
  }>(`select uai, equipement, prestataire, date_visite, statut, url_synthese, archive_synthese from fg_audit_sites
      where verifie and uai is not null and type in ('maternelle', 'elementaire', 'primaire')
      order by uai, try_cast(equipement as integer)`);
  const postes = Map.groupBy(
    await db.sql<{ equipement: string; code: string; famille: (typeof FAMILLES)[number]; note: number | null }>(
      "select equipement, code, famille, note from fg_audit_postes"),
    (p) => p.equipement,
  );
  for (const s of sites) {
    const e = entree(s.uai);
    if (e.audit) continue;
    const notes = (postes.get(s.equipement) ?? []).filter((p) => p.note !== null) as { code: string; famille: (typeof FAMILLES)[number]; note: number }[];
    const familles = notes.length
      ? FAMILLES.map((famille) => {
        const v = notes.filter((p) => p.famille === famille).map((p) => p.note);
        return { famille, moyenne: v.length ? arrondi1(v.reduce((a, b) => a + b, 0) / v.length) : null };
      })
      : [];
    const critiques = notes
      .filter((p) => p.note <= 2)
      .map((p) => ({ code: p.code, libelle: LIBELLES_POSTES_AUDIT[p.code] ?? p.code, note: p.note }))
      .sort((a, b) => a.note - b.note || a.code.localeCompare(b.code));
    e.audit = {
      dateVisite: s.date_visite, prestataire: s.prestataire, familles, critiques,
      archive: s.archive_synthese, origine: s.url_synthese, indisponible: s.statut !== "extrait",
    };
  }

  // Amiante : l'UAI vient de la Ville, pas de rattachement à relire
  for (const a of await db.sql<{ uai: string; batiment: string | null; annee: number | null; fiche_url: string }>(
    "select uai, batiment, annee, fiche_url from amiante order by uai, annee desc nulls last, batiment nulls first")) {
    entree(a.uai).amiante.push({ batiment: a.batiment, annee: n(a.annee), ficheUrl: a.fiche_url });
  }
  return res;
}

export async function syntheseEcolesVille(db: Db): Promise<{ commune: string; synthese: SyntheseEcolesVille } | null> {
  const prov = await db.sql<{ id: string; commune: string; releve: string }>("select id, commune, releve from fg_provenance order by id");
  if (!prov.length) return null;
  const releveLe = prov.find((p) => p.id === "figee_marseille_carte_ecoles")?.releve ?? null;

  const lignes = await db.sql<{ id_ville: string; annee: number; categories: string; montant: number | null; cp: string | null }>(
    `select t.id_ville, t.annee, t.categories, t.montant, p.cp
     from fg_carte_travaux t left join fg_carte_plan p using (id_ville)`);
  const travaux = [...Map.groupBy(lignes, (l) => Number(l.annee))].sort(([a], [b]) => a - b).map(([annee, l]) => {
    const parCp = [...Map.groupBy(l, (x) => x.cp ?? "")].sort(([a], [b]) => a.localeCompare(b))
      .map(([cp, x]) => ({ cp, ecoles: new Set(x.map((y) => y.id_ville)).size, montant: somme(x.map((y) => n(y.montant))) }));
    const cats = new Map<string, Set<string>>();
    for (const x of l) for (const c of x.categories.split(" | ").filter(Boolean)) cats.set(c, (cats.get(c) ?? new Set()).add(x.id_ville));
    return {
      annee,
      ecoles: new Set(l.map((x) => x.id_ville)).size,
      montant: somme(l.map((x) => n(x.montant))),
      sansMontant: new Set(l.filter((x) => x.montant === null).map((x) => x.id_ville)).size,
      parArrondissement: parCp,
      categories: [...cats].map(([categorie, e]) => ({ categorie, ecoles: e.size }))
        .sort((a, b) => b.ecoles - a.ecoles || a.categorie.localeCompare(b.categorie, "fr")),
    };
  });

  const plans = await db.sql<{ id_ville: string; nom: string; cp: string; vague: number; montant_spem: number | null; type_gros_travaux: string | null }>(
    "select id_ville, nom, cp, vague, montant_spem, type_gros_travaux from fg_carte_plan where vague in (1, 2, 3)");
  const plan = [...Map.groupBy(plans, (p) => Number(p.vague) as 1 | 2 | 3)].sort(([a], [b]) => a - b).map(([vague, l]) => {
    // Un projet : un nom de groupe scolaire dans la vague ; un montant répété sur ses écoles n'est compté qu'une fois.
    // Clé d'un projet : le montant indiqué, s'il existe, avec la vague, le code postal et le type de travaux (Solidarité I
    // et II : deux maternelles, un projet de 9 M€) ; sinon le nom du groupe scolaire.
    const projets = Map.groupBy(l, (p) => (n(p.montant_spem) !== null
      ? `${p.cp}|${n(p.montant_spem)}|${p.type_gros_travaux ?? ""}`
      : normaliserNom(p.nom)));
    const montants = [...projets.values()].map((p) => [...new Set(p.map((x) => n(x.montant_spem)).filter((m) => m !== null))]);
    return {
      vague, ecoles: l.length, projets: projets.size,
      projetsChiffres: montants.filter((m) => m.length > 0).length,
      montant: montants.flat().reduce((s, m) => s + m!, 0),
      parArrondissement: [...Map.groupBy(l, (p) => p.cp)].sort(([a], [b]) => a.localeCompare(b)).map(([cp, x]) => ({ cp, ecoles: x.length })),
    };
  });

  const sites = await db.sql<{ arrondissement: string; statut: string }>("select arrondissement, statut from fg_audit_sites");
  const audit = {
    sites: sites.length,
    extraits: sites.filter((s) => s.statut === "extrait").length,
    indisponibles: sites.filter((s) => s.statut !== "extrait").length,
    parArrondissement: [...Map.groupBy(sites, (s) => s.arrondissement)].sort(([a], [b]) => a.localeCompare(b)).map(([arrondissement, x]) => ({
      arrondissement, extraits: x.filter((s) => s.statut === "extrait").length, indisponibles: x.filter((s) => s.statut !== "extrait").length,
    })),
  };
  return { commune: prov[0]!.commune, synthese: { releveLe, travaux, plan, audit } };
}
