// Classes multiniveaux d'un groupe d'écoles (spec 2026-12-02) : typologie des classes de la dernière rentrée publiée.
// Classe élémentaire : tout type sauf « Preel » (la maternelle n'est publiée que d'un bloc) ; multiniveaux : deux
// niveaux ou plus (« Preel-CP » compte). Part Σ ÷ Σ arrondie à 0,1 ; null sans classe élémentaire (jamais 0).
import type { CompteMultiniveaux, SyntheseMultiniveaux, TrancheTaille } from "@obs/shared/donnees";
import type { Classes, Fiche, TypeClasses } from "@obs/shared/types";

const MATERNELLE = "Preel";
const TRANCHES: { tranche: TrancheTaille; max: number }[] = [
  { tranche: "1-3", max: 3 }, { tranche: "4-6", max: 6 }, { tranche: "7-10", max: 10 }, { tranche: "11+", max: Infinity },
];

const arrondi1 = (x: number) => Math.round(x * 10) / 10;
const compte = (classes: number, multiniveaux: number): CompteMultiniveaux =>
  ({ classes, multiniveaux, part: classes > 0 ? arrondi1((100 * multiniveaux) / classes) : null });

type Ecole = Pick<Fiche, "secteur" | "famille" | "classes">;

/** Typologie d'une école : celle de la rentrée des effectifs, sinon la plus récente publiée à part. */
const typologieDe = (c: Classes | null | undefined): { rentree: number; types: TypeClasses[] } | null =>
  c?.types ? { rentree: c.rentree, types: c.types } : (c?.typologie ?? null);

/** Rentrée de référence : la plus récente des typologies des écoles (null s'il n'y en a aucune). */
export function rentreeTypologie(ecoles: Ecole[]): number | null {
  const r = ecoles.map((e) => typologieDe(e.classes)?.rentree).filter((x) => x !== undefined);
  return r.length ? Math.max(...r) : null;
}

/**
 * Synthèse d'un groupe d'écoles ; null s'il n'a aucune classe élémentaire. `rentree` : rentrée de référence, la même
 * pour tous les territoires (par défaut, la plus récente du groupe). `comparaison` est rempli par l'appelant.
 */
export function syntheseMultiniveaux(ecoles: Ecole[], rentreeReference?: number | null): SyntheseMultiniveaux | null {
  const rentree = rentreeReference ?? rentreeTypologie(ecoles);
  if (rentree === null) return null;
  const somme = { ensemble: [0, 0], public: [0, 0], prive: [0, 0] };
  const tailles = TRANCHES.map(() => [0, 0]);
  let elementaires = 0;
  let avecMultiniveaux = 0;
  let sansTypologie = 0;
  for (const e of ecoles) {
    const t = typologieDe(e.classes);
    const types = t?.rentree === rentree ? t.types : null;
    if (!types) {
      // une maternelle n'a que des classes « Preel » : sa typologie n'apporterait rien au calcul
      if (e.famille !== "maternelle") sansTypologie++;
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
    const tranche = tailles[TRANCHES.findIndex((x) => n <= x.max)]!;
    tranche[0]! += n;
    tranche[1]! += m;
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
