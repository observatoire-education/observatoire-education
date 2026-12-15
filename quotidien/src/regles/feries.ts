import { ajouterJours } from "./dates.ts";

export type Territoire =
  | "metropole"
  | "alsace-moselle"
  | "guadeloupe"
  | "martinique"
  | "guyane"
  | "reunion"
  | "mayotte";

/** Dimanche de Pâques (algorithme de Meeus/Jones/Butcher), au format AAAA-MM-JJ. */
function paques(annee: number): string {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return `${annee}-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
}

// Jour d'abolition de l'esclavage, propre à chaque territoire (MM-JJ).
const ABOLITION: Partial<Record<Territoire, string>> = {
  mayotte: "04-27",
  martinique: "05-22",
  guadeloupe: "05-27",
  guyane: "06-10",
  reunion: "12-20",
};

/** Jours fériés d'une année civile pour un territoire. */
export function joursFeries(annee: number, territoire: Territoire): Set<string> {
  const p = paques(annee);
  const fixes = ["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"];
  const feries = new Set<string>(fixes.map((md) => `${annee}-${md}`));
  feries.add(ajouterJours(p, 1)); // lundi de Pâques
  feries.add(ajouterJours(p, 39)); // Ascension
  feries.add(ajouterJours(p, 50)); // lundi de Pentecôte
  if (territoire === "alsace-moselle") {
    feries.add(ajouterJours(p, -2)); // Vendredi saint
    feries.add(`${annee}-12-26`);
  }
  const abolition = ABOLITION[territoire];
  if (abolition) feries.add(`${annee}-${abolition}`);
  return feries;
}
