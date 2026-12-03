// Encart des contributions scolaires : forme du bloc et mise en forme des montants (fonctions pures).
import { describe, expect, test } from "bun:test";
import type { ContributionsCommune } from "../shared/src/donnees.ts";
import { absence, entier, FINE } from "../shared/src/format.ts";
import { LIBELLES_CONTRIBUTIONS as LC } from "../shared/src/libelles.ts";
import { formeContributions, montantContribution } from "../site/src/lib/contributions.ts";

const commune = (exercices: ContributionsCommune["exercices"]): ContributionsCommune => ({ exercices, sansEcolePrivee: false });

describe("formeContributions", () => {
  test("absence si aucun exercice publié n'a de montant", () => {
    expect(formeContributions(commune([
      { exercice: 2023, statut: "publie", verse: null, recu: null },
      { exercice: 2024, statut: "non_publie", verse: null, recu: null },
    ]))).toBe("absence");
  });
  test("table si aucun exercice n'est publié (fusionnée ou non publié) : chaque cellule porte son libellé", () => {
    expect(formeContributions(commune([
      { exercice: 2023, statut: "fusionnee", verse: null, recu: null },
      { exercice: 2024, statut: "non_publie", verse: null, recu: null },
    ]))).toBe("table");
  });
  test("absence si les montants valent zéro", () => {
    expect(formeContributions(commune([{ exercice: 2024, statut: "publie", verse: 0, recu: 0 }]))).toBe("absence");
  });
  test("table dès qu'un reçu existe", () => {
    expect(formeContributions(commune([{ exercice: 2024, statut: "publie", verse: null, recu: 40_000 }]))).toBe("table");
  });
});

describe("montantContribution", () => {
  test("publié sans montant : tiret", () => expect(montantContribution(null, "publie")).toBe("—"));
  test("publié : montant à l'euro", () => expect(montantContribution(320_000, "publie")).toBe(`${entier(320_000)}${FINE}€`));
  test("non publié : absence habituelle", () => expect(montantContribution(null, "non_publie")).toBe(absence("non_disponible")));
  test("fusionnée : libellé de fusion", () => expect(montantContribution(null, "fusionnee")).toBe(LC.fusionnee));
});
