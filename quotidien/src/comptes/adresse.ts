// Adresses e-mail : validation, forme canonique (empreinte), messageries jetables, domaines académiques.
import { DOMAINES_JETABLES } from "./domaines-jetables.ts";

/** Domaines académiques exacts (sans sous-domaine) → libellé d'académie du référentiel. */
export const DOMAINES_ACADEMIQUES: ReadonlyMap<string, string> = new Map([
  ["ac-aix-marseille.fr", "Aix-Marseille"],
  ["ac-amiens.fr", "Amiens"],
  ["ac-besancon.fr", "Besançon"],
  ["ac-bordeaux.fr", "Bordeaux"],
  ["ac-clermont.fr", "Clermont-Ferrand"],
  ["ac-corse.fr", "Corse"],
  ["ac-creteil.fr", "Créteil"],
  ["ac-dijon.fr", "Dijon"],
  ["ac-grenoble.fr", "Grenoble"],
  ["ac-guadeloupe.fr", "Guadeloupe"],
  ["ac-guyane.fr", "Guyane"],
  ["ac-reunion.fr", "La Réunion"],
  ["ac-lille.fr", "Lille"],
  ["ac-limoges.fr", "Limoges"],
  ["ac-lyon.fr", "Lyon"],
  ["ac-martinique.fr", "Martinique"],
  ["ac-mayotte.fr", "Mayotte"],
  ["ac-montpellier.fr", "Montpellier"],
  ["ac-nancy-metz.fr", "Nancy-Metz"],
  ["ac-nantes.fr", "Nantes"],
  ["ac-nice.fr", "Nice"],
  ["ac-normandie.fr", "Normandie"],
  ["ac-caen.fr", "Normandie"],
  ["ac-rouen.fr", "Normandie"],
  ["ac-orleans-tours.fr", "Orléans-Tours"],
  ["ac-paris.fr", "Paris"],
  ["ac-poitiers.fr", "Poitiers"],
  ["ac-reims.fr", "Reims"],
  ["ac-rennes.fr", "Rennes"],
  ["ac-strasbourg.fr", "Strasbourg"],
  ["ac-toulouse.fr", "Toulouse"],
  ["ac-versailles.fr", "Versailles"],
]);

const PARTIE_LOCALE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
// Domaine ASCII uniquement (les domaines internationalisés sont refusés) : étiquettes de 1 à 63 caractères.
const DOMAINE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMAINES_GMAIL = new Set(["gmail.com", "googlemail.com"]);

/** Retire les espaces autour et met le domaine en minuscules ; `null` si l'adresse est invalide. */
export function normaliserAdresse(brute: string): string | null {
  const adresse = brute.trim();
  if (adresse.length > 254) return null;
  const morceaux = adresse.split("@");
  if (morceaux.length !== 2) return null;
  const [local, domaine] = morceaux as [string, string];
  if (local.length === 0 || local.length > 64 || !PARTIE_LOCALE.test(local)) return null;
  // Une partie locale vide après suppression du suffixe + ou des points fusionnerait des personnes différentes.
  if (local.startsWith("+") || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return null;
  const domaineBas = domaine.toLowerCase();
  if (!domaineBas.includes(".") || !DOMAINE.test(domaineBas)) return null;
  return `${local}@${domaineBas}`;
}

/** Domaine d'une adresse normalisée. */
export function domaineDe(adresse: string): string {
  return adresse.slice(adresse.lastIndexOf("@") + 1);
}

/**
 * Clé anti-doublon (adresse normalisée en entrée) : minuscules, sans suffixe `+…` ; Gmail sans points, googlemail.com → gmail.com.
 * Sert à refuser un second compte sur une boîte déjà utilisée. Elle ne doit PAS servir à identifier qui se connecte : voir `formeConnexion`.
 */
export function formeCanonique(adresse: string): string {
  const bas = adresse.toLowerCase();
  const arobase = bas.lastIndexOf("@");
  let local = bas.slice(0, arobase);
  let domaine = bas.slice(arobase + 1);
  const plus = local.indexOf("+");
  if (plus >= 0) local = local.slice(0, plus);
  if (DOMAINES_GMAIL.has(domaine)) {
    local = local.replaceAll(".", "");
    domaine = "gmail.com";
  }
  return `${local}@${domaine}`;
}

/**
 * Identité de connexion (adresse normalisée en entrée). Pour Gmail, elle égale `formeCanonique` (même boîte garantie).
 * Ailleurs, c'est l'adresse entière en minuscules, `+…` et points conservés : `a+b@corp.fr` peut être une autre boîte que `a@corp.fr`.
 */
export function formeConnexion(adresse: string): string {
  const bas = adresse.toLowerCase();
  return DOMAINES_GMAIL.has(domaineDe(bas)) ? formeCanonique(bas) : bas;
}

/** Vrai si le domaine, ou l'un de ses domaines parents, figure dans la liste des messageries jetables. */
export function estJetable(domaine: string): boolean {
  const etiquettes = domaine.toLowerCase().split(".");
  for (let i = 0; i < etiquettes.length - 1; i++) {
    if (DOMAINES_JETABLES.has(etiquettes.slice(i).join("."))) return true;
  }
  return false;
}

/** Libellé de l'académie d'un domaine académique exact, sinon `null`. */
export function academieDuDomaine(domaine: string): string | null {
  return DOMAINES_ACADEMIQUES.get(domaine.toLowerCase()) ?? null;
}
