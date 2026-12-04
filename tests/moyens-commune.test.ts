import { describe, expect, test } from "bun:test";
import { resumeMoyensCommune } from "../site/src/lib/moyens-commune.ts";
import type { BudgetTerritoire, ExerciceBudget, MontantBudget, StatutBudget } from "../shared/src/donnees.ts";

const m = (total: number | null, statut: StatutBudget = "ok"): MontantBudget => ({ total, parEleve: total === null ? null : total / 1000, statut });

function exercice(n: number, avec: MontantBudget, hors: MontantBudget): ExerciceBudget {
  return {
    exercice: n, rentree: n - 1, source: "budget_" + n as never, eleves: { public: 1, prive: 1 } as never,
    public: { avecPersonnel: avec, horsPersonnel: hors, investissement: m(1) },
    prive: { fonctionnement: m(null, "non_disponible"), investissement: m(null, "non_disponible") },
    citesScolaires: null,
  };
}

function budget(o: {
  avec?: MontantBudget; hors?: MontantBudget; verse?: number | null; sansEcolePrivee?: boolean;
  eleves?: { public: number | null; prive: number | null } | null; ecoles?: boolean;
}): BudgetTerritoire {
  const ex = [exercice(2023, m(1), m(1)), exercice(2024, o.avec ?? m(61_000_000), o.hors ?? m(10_000_000))];
  return {
    collectivites: o.ecoles === false ? [] : [{ id: "commune-x" as never, libelle: "X", niveau: "ecoles", exercices: ex, mentions: [] }],
    france: [],
    contributions: {
      exercices: [{ exercice: 2023, statut: "publie", verse: 1, recu: 1 }, { exercice: 2024, statut: "publie", verse: o.verse ?? null, recu: 500 }],
      sansEcolePrivee: o.sansEcolePrivee ?? false,
    },
    elevesEcoles: o.eleves === null ? [] : [{ rentree: 2023, ...(o.eleves ?? { public: 19_800, prive: 8_300 }) }],
  };
}

describe("resumeMoyensCommune", () => {
  test("public avec personnel, versé au privé, élèves", () => {
    const r = resumeMoyensCommune(budget({ verse: 6_800_000 }))!;
    expect(r.exercice).toBe(2024);
    expect(r.rentree).toBe(2023);
    expect(r.public).toEqual({ montant: 61_000_000, horsPersonnel: false });
    expect(r.verse).toEqual({ montant: 6_800_000, vers: "prive" });
    expect(r.total).toBe(67_800_000);
    expect(r.recu).toBe(500);
    expect(r.eleves).toEqual({ public: 19_800, prive: 8_300, total: 28_100 });
    expect(r.priveNonRattache).toBe(false);
    expect(r.absencePublic).toBeNull();
  });
  test("personnel non rattaché : hors personnel", () => {
    const r = resumeMoyensCommune(budget({ avec: m(null, "personnel_non_rattache"), hors: m(4_000_000), verse: 1_000_000 }))!;
    expect(r.public).toEqual({ montant: 4_000_000, horsPersonnel: true });
    expect(r.total).toBe(5_000_000);
  });
  test("sans école privée : autres communes", () => {
    expect(resumeMoyensCommune(budget({ verse: 300_000, sansEcolePrivee: true }))!.verse?.vers).toBe("autres_communes");
  });
  test("pas de versé, élèves du privé : non rattaché", () => {
    const r = resumeMoyensCommune(budget({ eleves: { public: 100, prive: 273 } }))!;
    expect(r.verse).toBeNull();
    expect(r.priveNonRattache).toBe(true);
    expect(r.total).toBe(61_000_000);
  });
  test("pas de versé, pas d'élèves du privé", () => {
    const r = resumeMoyensCommune(budget({ eleves: { public: 100, prive: null } }))!;
    expect(r.priveNonRattache).toBe(false);
    expect(r.eleves?.total).toBe(100);
  });
  test("élèves absents : null", () => {
    expect(resumeMoyensCommune(budget({ eleves: null }))!.eleves).toBeNull();
  });
  test("public absent : pas de total", () => {
    const r = resumeMoyensCommune(budget({ avec: m(null, "commune_fusionnee_apres_exercice"), hors: m(null, "commune_fusionnee_apres_exercice"), verse: 1 }))!;
    expect(r.public).toBeNull();
    expect(r.total).toBeNull();
    expect(r.absencePublic).toBeTruthy();
  });
  test("pas de budget écoles : null", () => {
    expect(resumeMoyensCommune(budget({ ecoles: false }))).toBeNull();
  });
});
