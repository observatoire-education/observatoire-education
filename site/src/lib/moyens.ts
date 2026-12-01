// Mise en forme des indicateurs d'encadrement H/E et E/S (fiche et pages de territoire).
import { absence, ecart, nombre } from "@obs/shared/format";
import { LIBELLES_MOYENS } from "@obs/shared/libelles";
import type { CodeMoyens, ValeurMoyens } from "@obs/shared/types";

export const DECIMALES_MOYENS: Record<CodeMoyens, number> = { h_e: 2, e_s: 1 };

/** La valeur formatée, ou l'absence en toutes lettres selon le statut. */
export function valeurMoyens(v: Pick<ValeurMoyens, "code" | "valeur" | "statut">): string {
  if (v.statut === "non_significatif") return LIBELLES_MOYENS.nonSignificatif;
  if (v.statut === "non_publie" || v.valeur === null) return LIBELLES_MOYENS.nonPublie;
  return nombre(v.valeur, DECIMALES_MOYENS[v.code]);
}

/** Écart signé à la moyenne et moyenne entre parenthèses ; « (moyenne) » sans valeur ; « non disponible » sans moyenne. */
export function celluleMoyens(v: Pick<ValeurMoyens, "code" | "valeur" | "statut">, ref: number | null): string {
  const d = DECIMALES_MOYENS[v.code];
  if (ref === null) return absence("non_disponible");
  if (v.statut !== "ok" || v.valeur === null) return `(${nombre(ref, d)})`;
  return ecart(v.valeur, ref, d);
}
