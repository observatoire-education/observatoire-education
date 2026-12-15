// Ligne de référentiel d'un établissement, tirée d'une fiche de l'observatoire.
import type { Territoire } from "../regles/feries.ts";
import type { Degre } from "../regles/types-constat.ts";

export interface FicheSource {
  uai: string;
  nom: string;
  famille: string;
  secteur: string;
  dep: string;
  acaLibelle: string;
  commune: string;
  codeCommune: string | null;
  internat: boolean | null;
  fermeLe: string | null;
  disparuLe: string | null;
  classes?: { total: number | null } | null;
  eleves?: { niveaux?: { eleves: number | null }[] } | null;
}

export interface LigneEtablissement {
  uai: string;
  nom: string;
  nomRecherche: string;
  commune: string;
  codeCommune: string | null;
  dep: string;
  academie: string;
  degre: Degre;
  famille: string;
  secteur: string;
  internat: boolean;
  nbClasses: number | null;
  territoire: Territoire;
}

const FAMILLES_PREMIER_DEGRE = new Set(["maternelle", "elementaire", "primaire"]);
const FAMILLES_SECOND_DEGRE = new Set(["college", "legt", "lp", "lpo", "erea"]);
// Collectivités d'outre-mer : jours fériés non modélisés.
const DEPARTEMENTS_EXCLUS = new Set(["975", "986", "987", "988"]);

const TERRITOIRES: Record<string, Territoire> = {
  "57": "alsace-moselle",
  "67": "alsace-moselle",
  "68": "alsace-moselle",
  "971": "guadeloupe",
  "972": "martinique",
  "973": "guyane",
  "974": "reunion",
  "976": "mayotte",
};

/** Minuscules, sans accents ; apostrophes et tirets deviennent des espaces, les espaces multiples sont réduits. */
export function normaliserRecherche(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/['’\-‐‑–]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nombreDeClasses(f: FicheSource, degre: Degre): number | null {
  if (degre === "premier") {
    const total = f.classes?.total;
    return typeof total === "number" && Number.isFinite(total) && total > 0 ? total : null;
  }
  // Second degré : l'open data ne publie pas les classes ; minorant = niveaux qui ont au moins un élève.
  const niveaux = f.eleves?.niveaux ?? [];
  const n = niveaux.filter((v) => typeof v.eleves === "number" && v.eleves > 0).length;
  return n > 0 ? n : null;
}

/** Renvoie `null` pour un établissement hors périmètre (famille, fermé, disparu, outre-mer non modélisé). */
export function ligneEtablissement(f: FicheSource): LigneEtablissement | null {
  const premier = FAMILLES_PREMIER_DEGRE.has(f.famille);
  if (!premier && !FAMILLES_SECOND_DEGRE.has(f.famille)) return null;
  if (f.fermeLe || f.disparuLe) return null;
  if (DEPARTEMENTS_EXCLUS.has(f.dep)) return null;
  const degre: Degre = premier ? "premier" : "second";
  return {
    uai: f.uai,
    nom: f.nom,
    nomRecherche: normaliserRecherche(`${f.nom} ${f.commune}`),
    commune: f.commune,
    codeCommune: f.codeCommune,
    dep: f.dep,
    academie: f.acaLibelle,
    degre,
    famille: f.famille,
    secteur: f.secteur,
    internat: f.internat === true,
    nbClasses: nombreDeClasses(f, degre),
    territoire: TERRITOIRES[f.dep] ?? "metropole",
  };
}
