// Lectures de la base : recherche, établissement, vacances, constats avec leurs déclarations.
import type { LigneEtablissement } from "../referentiel/etablissement.ts";
import { normaliserRecherche } from "../referentiel/etablissement.ts";
import type { PeriodeVacances } from "../regles/calendrier.ts";
import type { Constat, Declaration } from "../regles/fusion.ts";
import type { Degre } from "../regles/types-constat.ts";
import type { Base } from "./base.ts";

const LONGUEUR_MINI = 3;
const RESULTATS_MAX = 10;
/** Mots pris en compte dans une recherche ; les suivants sont ignorés (borne le nombre de paramètres liés). */
const MOTS_MAX = 8;

export interface ResultatRecherche {
  uai: string;
  nom: string;
  commune: string;
}

// `%`, `_` et `\` sont des caractères littéraux dans la saisie (clause `escape '\'`).
const echapperLike = (mot: string): string => mot.replace(/[\\%_]/g, "\\$&");

export async function chercherEtablissements(db: Base, q: string): Promise<ResultatRecherche[]> {
  const normalisee = normaliserRecherche(q);
  if (normalisee.length < LONGUEUR_MINI) return [];
  const mots = normalisee.split(" ").slice(0, MOTS_MAX);
  // Pivot : le mot le plus long (le premier en cas d'égalité) ; l'index borne les candidats à ses préfixes.
  const pivot = mots.filter((m) => m.length >= 2).reduce<string | null>((p, m) => (p === null || m.length > p.length ? m : p), null);
  if (pivot === null) return [];
  const autres = mots.filter((m) => m !== pivot);
  const filtres = autres.map(() => " and e.nom_recherche like ? escape '\\'").join("");
  const { results } = await db
    .prepare(
      `select distinct e.uai, e.nom, e.commune from mots_recherche join etablissements e on e.uai = mots_recherche.uai where mots_recherche.mot >= ?1 and mots_recherche.mot < ?1 || char(65535) and e.actif = 1${filtres} order by e.nom, e.uai limit ${RESULTATS_MAX}`,
    )
    .bind(pivot, ...autres.map((m) => `%${echapperLike(m)}%`))
    .all<ResultatRecherche>();
  return results;
}

interface LigneBase {
  uai: string;
  nom: string;
  nom_recherche: string;
  commune: string;
  code_commune: string | null;
  dep: string;
  academie: string;
  degre: Degre;
  famille: string;
  secteur: string;
  internat: number;
  nb_classes: number | null;
  territoire: LigneEtablissement["territoire"];
}

/** Un établissement désactivé (`actif = 0`) est traité comme inconnu. */
export async function etablissement(db: Base, uai: string): Promise<LigneEtablissement | null> {
  const r = await db.prepare("select * from etablissements where uai = ? and actif = 1").bind(uai).first<LigneBase>();
  if (!r) return null;
  return {
    uai: r.uai,
    nom: r.nom,
    nomRecherche: r.nom_recherche,
    commune: r.commune,
    codeCommune: r.code_commune,
    dep: r.dep,
    academie: r.academie,
    degre: r.degre,
    famille: r.famille,
    secteur: r.secteur,
    internat: r.internat === 1,
    nbClasses: r.nb_classes,
    territoire: r.territoire,
  };
}

export async function vacancesDeLAcademie(db: Base, academie: string): Promise<PeriodeVacances[]> {
  const { results } = await db
    .prepare("select debut, fin_exclue, libelle from vacances where academie = ? order by debut")
    .bind(academie)
    .all<{ debut: string; fin_exclue: string; libelle: string }>();
  return results.map((v) => ({ debut: v.debut, finExclue: v.fin_exclue, libelle: v.libelle }));
}

function decoderCases(brut: string, constatId: string): string[] {
  let v: unknown;
  try {
    v = JSON.parse(brut);
  } catch {
    v = null;
  }
  if (!Array.isArray(v) || !v.every((c) => typeof c === "string")) throw new Error(`Cases illisibles pour le constat ${constatId}`);
  // Une case cochée deux fois ne compte qu'une fois (sinon le prorata de l'année serait faussé).
  return [...new Set(v)];
}

/** Constats de l'établissement avec leurs déclarations (`cases` décodées). */
export async function constatsDeLEtablissement(db: Base, uai: string): Promise<Constat[]> {
  const constats = await db
    .prepare("select id, type, degre, classe from constats where uai = ? order by id")
    .bind(uai)
    .all<{ id: string; type: string; degre: Degre; classe: string | null }>();
  const declarations = await db
    .prepare(
      "select d.constat_id, d.compte, d.personnel, d.cases, d.quantite from declarations d join constats c on c.id = d.constat_id where c.uai = ? order by d.constat_id, d.compte",
    )
    .bind(uai)
    .all<{ constat_id: string; compte: string; personnel: number; cases: string; quantite: number | null }>();
  const parConstat = new Map<string, Declaration[]>();
  for (const d of declarations.results) {
    const liste = parConstat.get(d.constat_id) ?? [];
    liste.push({
      compte: d.compte,
      personnel: d.personnel === 1,
      cases: decoderCases(d.cases, d.constat_id),
      ...(d.quantite === null ? {} : { quantite: d.quantite }),
    });
    parConstat.set(d.constat_id, liste);
  }
  return constats.results.map((c) => ({
    id: c.id,
    type: c.type,
    degre: c.degre,
    ...(c.classe === null ? {} : { classe: c.classe }),
    declarations: parConstat.get(c.id) ?? [],
  }));
}
