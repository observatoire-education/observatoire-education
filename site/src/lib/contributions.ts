// Encart « Contributions scolaires entre collectivités » de la page commune : forme du bloc et montants.
import type { ContributionsCommune, ExerciceContributions } from "@obs/shared/donnees";
import { absence, entier, FINE, nombre } from "@obs/shared/format";
import { LIBELLES_CONTRIBUTIONS as L } from "@obs/shared/libelles";

/** Table des montants dès qu'un exercice publié a un versé ou un reçu non nul ; sinon le seul paragraphe d'absence. */
export function formeContributions(c: ContributionsCommune): "table" | "absence" {
  return c.exercices.some((e) => e.statut === "publie" && ((e.verse ?? 0) !== 0 || (e.recu ?? 0) !== 0)) ? "table" : "absence";
}

/** Montant arrondi à l'euro ; tiret d'une cellule absente si publié sans montant ; absence habituelle ou mention de fusion sinon. */
export function montantContribution(v: number | null, statut: ExerciceContributions["statut"]): string {
  if (statut === "fusionnee") return L.fusionnee;
  if (statut === "non_publie") return absence("non_disponible");
  return v === null ? nombre(null) : `${entier(v)}${FINE}€`;
}
