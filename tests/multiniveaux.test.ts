import { describe, expect, test } from "bun:test";
import type { Classes, FamilleEcole, Secteur } from "@obs/shared/types";
import { syntheseMultiniveaux } from "../pipeline/src/multiniveaux.ts";

/** École minimale : secteur et typologie d'une rentrée (`niveaux` = segments séparés par « - »). */
const typesDe = (types: [string, number][]) =>
  types.map(([libelle, classes]) => ({ libelle, niveaux: libelle.split("-").length, classes }));
const ecole = (secteur: Secteur, rentree: number, types: [string, number][], famille: FamilleEcole = "primaire") => ({
  secteur, famille,
  classes: {
    rentree, total: null, historique: [], source: [],
    types: typesDe(types),
  } satisfies Classes,
});
const sansClasses = (secteur: Secteur, famille: FamilleEcole = "primaire") => ({ secteur, famille, classes: null });

describe("classes multiniveaux (calcul)", () => {
  test("maternelle seule : rien", () => {
    expect(syntheseMultiniveaux([ecole("public", 2025, [["Preel", 4]])])).toBeNull();
  });

  test("Loire-Atlantique de test", () => {
    const m = syntheseMultiniveaux([
      ecole("public", 2025, [["Preel", 4]]),
      ecole("public", 2025, [["CP", 2], ["CE1", 2], ["CE2", 1], ["CM1", 2], ["CM2", 1]]),
      ecole("prive_sous_contrat", 2025, [["Preel", 1], ["Preel-CP", 1], ["CE1", 3], ["CM1-CM2", 2]]),
      ecole("public", 2025, [["CP-CE1-CE2-CM1-CM2", 1]]),
      sansClasses("public"),
    ]);
    expect(m).toEqual({
      rentree: 2025,
      ensemble: { classes: 15, multiniveaux: 4, part: 26.7 },
      public: { classes: 9, multiniveaux: 1, part: 11.1 },
      prive: { classes: 6, multiniveaux: 3, part: 50 },
      ecoles: { elementaires: 3, avecMultiniveaux: 2, sansTypologie: 1 },
      tailles: [
        { tranche: "1-3", classes: 1, part: 100 },
        { tranche: "4-6", classes: 6, part: 50 },
        { tranche: "7-10", classes: 8, part: 0 },
        { tranche: "11+", classes: 0, part: null },
      ],
      comparaison: null,
    });
  });

  test("rentrée la plus récente seulement", () => {
    const m = syntheseMultiniveaux([ecole("public", 2024, [["CP-CE1", 1]]), ecole("public", 2025, [["CP", 1]])])!;
    expect(m.rentree).toBe(2025);
    expect(m.ensemble).toEqual({ classes: 1, multiniveaux: 0, part: 0 });
    expect(m.ecoles.sansTypologie).toBe(1);
  });

  test("secteur sans classe élémentaire : part null", () => {
    const m = syntheseMultiniveaux([ecole("public", 2025, [["CP-CE1", 1]])])!;
    expect(m.prive).toEqual({ classes: 0, multiniveaux: 0, part: null });
  });

  test("maternelle sans typologie : pas comptée parmi les écoles sans typologie", () => {
    const m = syntheseMultiniveaux([ecole("public", 2025, [["CP-CE1", 1]]), sansClasses("public", "maternelle")])!;
    expect(m.ecoles.sansTypologie).toBe(0);
  });

  test("typologie d'une rentrée antérieure aux effectifs : retenue", () => {
    const e = {
      secteur: "public" as const, famille: "primaire" as const,
      classes: { rentree: 2026, total: 2, historique: [], source: [], types: null,
        typologie: { rentree: 2025, types: typesDe([["CP-CE1", 1], ["CE2", 1]]) } } satisfies Classes,
    };
    const m = syntheseMultiniveaux([e])!;
    expect(m.rentree).toBe(2025);
    expect(m.ensemble).toEqual({ classes: 2, multiniveaux: 1, part: 50 });
  });

  test("rentrée de référence imposée : une typologie plus ancienne ne compte pas", () => {
    expect(syntheseMultiniveaux([ecole("public", 2024, [["CP-CE1", 1]])], 2025)).toBeNull();
    const m = syntheseMultiniveaux([ecole("public", 2024, [["CP-CE1", 1]]), ecole("public", 2025, [["CP", 1]])], 2025)!;
    expect(m.rentree).toBe(2025);
    expect(m.ecoles.sansTypologie).toBe(1);
  });
});
