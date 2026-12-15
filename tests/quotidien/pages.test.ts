// Rendu des chiffres d'une fiche : décisions de `lignesChiffres`, que `Chiffres.astro` affiche telles quelles.
import { expect, test } from "bun:test";
import type { ChiffresFiche } from "@obs/quotidien/regles/fiche";
import { aujourdhuiAParis, lignesChiffres, type LigneChiffre } from "@obs/quotidien/serveur/presentation";

const TOUT_NULL: ChiffresFiche = {
  heuresPerdues: null, uniteHeures: "heures", fermeturesTotales: null, uniteFermetures: "journees", autresPersonnelsJours: null,
  batimentJours: null, froidPlusHaute: null, chaudPlusBasse: null, transportTrajets: null, internatNuits: null, accueilJours: null,
};

/** Texte tel que lu à l'écran (libellé, valeur, mention « au minimum » des valeurs). */
const rendu = (lignes: LigneChiffre[]): string =>
  lignes.map((l) => `${l.libelle} ${l.texte}${l.nature === "valeur" ? " (au minimum)" : ""}`).join("\n");

test("collège : heures perdues en heures, au minimum", () => {
  const lignes = lignesChiffres({ ...TOUT_NULL, heuresPerdues: { valeur: 312 } }, "second");
  expect(lignes[0]).toEqual({ libelle: "Heures de cours perdues", texte: "≥ 312 h", nature: "valeur" });
  const texte = rendu(lignes);
  expect(texte).toContain("≥ 312 h");
  expect(texte).toContain("au minimum");
});

test("petite école : volume masqué, aucun nombre d'heures", () => {
  const texte = rendu(lignesChiffres({ ...TOUT_NULL, uniteHeures: "demi-journees", uniteFermetures: "demi-journees", heuresPerdues: { masque: "petite-ecole" } }, "premier"));
  expect(texte).toContain("non publié (moins de 3 classes)");
  expect(texte.replace("moins de 3 classes", "")).not.toMatch(/\d/);
});

test("tout null : six familles sans constat confirmé, aucun zéro", () => {
  const lignes = lignesChiffres(TOUT_NULL, "second");
  const texte = rendu(lignes);
  expect(texte.match(/pas assez de constats confirmés/g)).toHaveLength(6);
  expect(texte).not.toContain("0");
  expect(lignes.map((l) => l.libelle)).toEqual([
    "Heures de cours perdues", "Autres personnels absents", "Bâtiment", "Transport", "Internat", "Accueil",
  ]);
  expect(lignes.every((l) => l.texte === "— pas assez de constats confirmés")).toBe(true);
});

test("ordre de la maquette, fermetures et températures seulement quand elles existent", () => {
  const lignes = lignesChiffres(
    {
      heuresPerdues: null, uniteHeures: "demi-journees", fermeturesTotales: 3, uniteFermetures: "demi-journees", autresPersonnelsJours: 11,
      batimentJours: 18, froidPlusHaute: 14, chaudPlusBasse: 29, transportTrajets: 9, internatNuits: 1, accueilJours: 2,
    },
    "premier",
  );
  expect(lignes.map((l) => [l.libelle, l.texte])).toEqual([
    ["Demi-journées de classe perdues", "— pas assez de constats confirmés"],
    ["Fermetures totales", "≥ 3 demi-journées"],
    ["Autres personnels absents", "≥ 11 jours avec un constat"],
    ["Bâtiment", "≥ 18 jours avec un constat"],
    ["dont froid", "relevé le plus chaud 14 °C"],
    ["dont chaud", "relevé le plus frais 29 °C"],
    ["Transport", "≥ 9 trajets non assurés"],
    ["Internat", "≥ 1 nuit avec un constat"],
    ["Accueil", "≥ 2 jours avec un constat"],
  ]);
  expect(lignes.find((l) => l.libelle === "dont froid")?.nature).toBe("detail");
});

test("unités : demi-journées perdues, fermetures en journées, singulier", () => {
  const premier = lignesChiffres({ ...TOUT_NULL, uniteHeures: "demi-journees", heuresPerdues: { valeur: 1 } }, "premier");
  expect(premier[0]?.texte).toBe("≥ 1 demi-journée");
  const second = lignesChiffres({ ...TOUT_NULL, fermeturesTotales: 2, transportTrajets: 1 }, "second");
  expect(second.find((l) => l.libelle === "Fermetures totales")?.texte).toBe("≥ 2 journées");
  expect(second.find((l) => l.libelle === "Transport")?.texte).toBe("≥ 1 trajet non assuré");
});

test("un volume proratisé est arrondi vers le bas, jamais vers le haut", () => {
  const texte = (v: number) => lignesChiffres({ ...TOUT_NULL, heuresPerdues: { valeur: v } }, "second")[0]?.texte;
  expect(texte(12.99)).toBe("≥ 12,9 h");
  expect(texte(1234)).toBe("≥ 1 234 h");
  expect(texte(0.04)).toBe("≥ 0 h");
});

test("date du jour à Paris, pas en UTC", () => {
  expect(aujourdhuiAParis(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  expect(aujourdhuiAParis(new Date("2026-07-01T21:59:00Z"))).toBe("2026-07-01");
  expect(aujourdhuiAParis(new Date("2026-07-01T22:00:00Z"))).toBe("2026-07-02");
});

test("températures arrondies du côté prudent : froid vers le haut, chaud vers le bas", () => {
  const lignes = lignesChiffres({ ...TOUT_NULL, batimentJours: 2, froidPlusHaute: 13.42, chaudPlusBasse: 28.97 }, "second");
  expect(lignes.find((l) => l.libelle === "dont froid")?.texte).toBe("relevé le plus chaud 13,5 °C");
  expect(lignes.find((l) => l.libelle === "dont chaud")?.texte).toBe("relevé le plus frais 28,9 °C");
  const negatif = lignesChiffres({ ...TOUT_NULL, froidPlusHaute: -2.04, chaudPlusBasse: 30 }, "second");
  expect(negatif.find((l) => l.libelle === "dont froid")?.texte).toBe("relevé le plus chaud -2 °C");
  expect(negatif.find((l) => l.libelle === "dont chaud")?.texte).toBe("relevé le plus frais 30 °C");
});
