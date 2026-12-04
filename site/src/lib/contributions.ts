// Encart « Contributions scolaires entre collectivités » de la page commune : forme du bloc et montants.
import type { ContributionsCommune, ExerciceContributions } from "@obs/shared/donnees";
import { absence, entier, FINE, nombre } from "@obs/shared/format";
import { LIBELLES_CONTRIBUTIONS as L } from "@obs/shared/libelles";

/**
 * Paragraphe d'absence seulement si au moins un exercice est publié et qu'aucun n'a de montant non nul ; table sinon
 * (dont le cas où aucun exercice n'est publié : chaque cellule porte alors son libellé de fusion ou d'absence).
 */
export function formeContributions(c: ContributionsCommune): "table" | "absence" {
  if (!c.exercices.some((e) => e.statut === "publie")) return "table";
  return c.exercices.some((e) => e.statut === "publie" && ((e.verse ?? 0) !== 0 || (e.recu ?? 0) !== 0)) ? "table" : "absence";
}

/** Montant arrondi à l'euro ; tiret d'une cellule absente si publié sans montant ; absence habituelle ou mention de fusion sinon. */
export function montantContribution(v: number | null, statut: ExerciceContributions["statut"]): string {
  if (statut === "fusionnee") return L.fusionnee;
  if (statut === "non_publie") return absence("non_disponible");
  return v === null ? nombre(null) : `${entier(v)}${FINE}€`;
}

/** Libellé de la ligne versée : sans école privée sous contrat dans la commune, le versé concerne d'autres communes. */
export function libelleVerseContributions(c: ContributionsCommune): string {
  return c.sansEcolePrivee ? L.verseAutresCommunes : L.verse;
}
