// Classes multiniveaux d'un groupe d'écoles (spec 2026-12-02) : typologie des classes de la dernière rentrée publiée.
// Classe élémentaire : tout type sauf « Preel » (la maternelle n'est publiée que d'un bloc) ; multiniveaux : deux
// niveaux ou plus (« Preel-CP » compte). Part Σ ÷ Σ arrondie à 0,1 ; null sans classe élémentaire (jamais 0).
import type { CompteMultiniveaux, SyntheseMultiniveaux, TrancheTaille } from "@obs/shared/donnees";
import type { Fiche, TypeClasses } from "@obs/shared/types";

const MATERNELLE = "Preel";
const TRANCHES: { tranche: TrancheTaille; max: number }[] = [
  { tranche: "1-3", max: 3 }, { tranche: "4-6", max: 6 }, { tranche: "7-10", max: 10 }, { tranche: "11+", max: Infinity },
];

const arrondi1 = (x: number) => Math.round(x * 10) / 10;
const compte = (classes: number, multiniveaux: number): CompteMultiniveaux =>
  ({ classes, multiniveaux, part: classes > 0 ? arrondi1((100 * multiniveaux) / classes) : null });

/** Synthèse d'un groupe d'écoles ; null s'il n'a aucune classe élémentaire. `comparaison` est rempli par l'appelant. */
export function syntheseMultiniveaux(ecoles: Pick<Fiche, "secteur" | "classes">[]): SyntheseMultiniveaux | null {
  const typees = ecoles.filter((e) => e.classes?.types);
  if (!typees.length) return null;
  const rentree = Math.max(...typees.map((e) => e.classes!.rentree));
  const somme = { ensemble: [0, 0], public: [0, 0], prive: [0, 0] };
  const tailles = TRANCHES.map(() => [0, 0]);
  let elementaires = 0;
  let avecMultiniveaux = 0;
  let sansTypologie = 0;
  for (const e of ecoles) {
    const types: TypeClasses[] | null = e.classes?.types && e.classes.rentree === rentree ? e.classes.types : null;
    if (!types) {
      sansTypologie++;
      continue;
    }
    const elem = types.filter((t) => t.libelle !== MATERNELLE);
    const n = elem.reduce((a, t) => a + t.classes, 0);
    if (n === 0) continue;
    const m = elem.filter((t) => t.niveaux >= 2).reduce((a, t) => a + t.classes, 0);
    elementaires++;
    if (m > 0) avecMultiniveaux++;
    for (const s of [somme.ensemble, e.secteur === "public" ? somme.public : somme.prive]) {
      s[0]! += n;
      s[1]! += m;
    }
    const t = tailles[TRANCHES.findIndex((x) => n <= x.max)]!;
    t[0]! += n;
    t[1]! += m;
  }
  if (somme.ensemble[0] === 0) return null;
  return {
    rentree,
    ensemble: compte(somme.ensemble[0]!, somme.ensemble[1]!),
    public: compte(somme.public[0]!, somme.public[1]!),
    prive: compte(somme.prive[0]!, somme.prive[1]!),
    ecoles: { elementaires, avecMultiniveaux, sansTypologie },
    tailles: TRANCHES.map(({ tranche }, i) => ({ tranche, classes: tailles[i]![0]!, part: compte(tailles[i]![0]!, tailles[i]![1]!).part })),
    comparaison: null,
  };
}
