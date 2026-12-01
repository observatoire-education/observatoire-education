// Rattachement d'une école ou d'un bâtiment de la Ville de Marseille à un UAI. Références : les listes « Écoles
// élémentaires / maternelles 2024 » de la Ville (UAI, nom au format de la Ville, coordonnées). Tout rattachement
// automatique sort non vérifié : il n'est affiché qu'une fois relu (a-relire.csv).
import { connexion, lignes, litteral } from "../duck.ts";
import type { TypeEcole } from "./carte-marseille.ts";

export interface Reference {
  uai: string;
  type: TypeEcole;
  nom: string;
  cp: string;
  lat: number | null;
  lon: number | null;
}

export type Methode = "auto-nom" | "auto-nom-distance" | "manuel" | "aucun";

export interface Rattachement {
  cle: string;
  uai: string | null;
  methode: Methode;
  verifie: boolean;
  distanceM: number | null;
  nomSource: string;
  nomReference: string | null;
}

export interface Candidat {
  cle: string;
  type: TypeEcole;
  nom: string;
  cp: string;
  lat: number | null;
  lon: number | null;
}

export const DISTANCE_MAX_M = 150;

export function normaliserNom(s: string): string {
  // Mots collés dans les noms de fichiers de l'audit (« VincentLeblanc ») : une minuscule suivie d'une majuscule les sépare.
  return ` ${s.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ")} `
    .replace(/ STE /g, " SAINTE ")
    .replace(/ ST /g, " SAINT ")
    .replace(/\s+/g, " ")
    .trim();
}

function distanceM(a: { lat: number | null; lon: number | null }, b: { lat: number | null; lon: number | null }): number | null {
  if (a.lat === null || a.lon === null || b.lat === null || b.lon === null) return null;
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Une école primaire figure, chez la Ville, parmi les élémentaires et les maternelles (même UAI). */
const typeCompatible = (source: TypeEcole, ref: TypeEcole) => source === ref || source === "primaire";

export function rapprocher(sources: Candidat[], refs: Reference[], distanceMax = DISTANCE_MAX_M): Rattachement[] {
  const normes = refs.map((r) => ({ r, n: normaliserNom(r.nom) }));
  return sources.map((s): Rattachement => {
    const n = normaliserNom(s.nom);
    const base = { cle: s.cle, verifie: false, nomSource: s.nom };
    const exact = normes.find((x) => typeCompatible(s.type, x.r.type) && x.n === n && x.r.cp === s.cp);
    if (exact) return { ...base, uai: exact.r.uai, methode: "auto-nom", distanceM: distanceM(s, exact.r), nomReference: exact.r.nom };
    const proches = normes
      .filter((x) => typeCompatible(s.type, x.r.type) && (x.n.includes(n) || n.includes(x.n)))
      .map((x) => ({ ...x, d: distanceM(s, x.r) }))
      .filter((x): x is typeof x & { d: number } => x.d !== null && x.d <= distanceMax)
      .sort((a, b) => a.d - b.d);
    const p = proches[0];
    if (p) return { ...base, uai: p.r.uai, methode: "auto-nom-distance", distanceM: Math.round(p.d), nomReference: p.r.nom };
    return { ...base, uai: null, methode: "aucun", distanceM: null, nomReference: null };
  });
}

/** Une ligne relue (`verifie`) ou saisie à la main (`manuel`) l'emporte toujours sur une nouvelle proposition. */
export function fusionner(anciens: Rattachement[], nouveaux: Rattachement[]): Rattachement[] {
  const par = new Map(nouveaux.map((r) => [r.cle, r]));
  for (const a of anciens) if (a.verifie || a.methode === "manuel" || !par.has(a.cle)) par.set(a.cle, a);
  return [...par.values()].sort((a, b) => a.cle.localeCompare(b.cle));
}

export async function lireReferencesVille(cheminElementaires: string, cheminMaternelles: string): Promise<Reference[]> {
  const c = await connexion();
  try {
    const lire = async (chemin: string, type: TypeEcole): Promise<Reference[]> => {
      const src = `read_csv(${litteral(chemin)}, all_varchar = true, header = true)`;
      const cols = (await lignes<{ column_name: string }>(c, `describe select * from ${src}`)).map((x) => x.column_name);
      const lat = cols.includes("LATITUDE") ? "LATITUDE" : "ETAB_LAT";
      const lon = cols.includes("LONGITUDE") ? "LONGITUDE" : "ETAB_LON";
      return lignes<Reference>(c, `
        select upper(trim(ETAB_CODE_UAI)) as uai, '${type}' as type, trim(ETAB_NOM) as nom, trim(ADR_CODEPOSTAL) as cp,
          try_cast("${lat}" as double) as lat, try_cast("${lon}" as double) as lon
        from ${src} where nullif(trim(ETAB_CODE_UAI), '') is not null`);
    };
    return [...(await lire(cheminElementaires, "elementaire")), ...(await lire(cheminMaternelles, "maternelle"))];
  } finally {
    c.closeSync();
  }
}
