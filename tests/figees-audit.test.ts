import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CODES_POSTES, famillePoste, lireSyntheseQualiconsult, lireSyntheseSecondFormat, NoteInvalide, prestataireDuFichier,
} from "../pipeline/src/figees/audit-marseille.ts";

const F = join(import.meta.dir, "fixtures", "figees-bruts");
const texte = (n: string) => readFileSync(join(F, n), "utf8");

describe("synthèse du second prestataire (arrondissements 2 à 5 et 13 à 16)", () => {
  const s = () => lireSyntheseSecondFormat(texte("synthese_belle_de_mai.txt"));

  test("numéro d'équipement de la Ville", () => {
    expect(s().equipement).toBe("1279");
  });

  test("notes par poste, moyennes décimales des locaux, SO = sans objet", () => {
    const note = (code: string) => s().postes.find((p) => p.code === code)?.note;
    expect([note("02A"), note("02B"), note("03"), note("04")]).toEqual([4, 4, 4, 3]);
    expect([note("05A"), note("05B"), note("08B")]).toEqual([3.7, 2.9, 3]);
    expect([note("06C"), note("06D"), note("10B")]).toEqual([null, null, null]);
    expect([note("09A"), note("09E"), note("14B")]).toEqual([1, 1, 4]);
  });

  test("un code n'est lu qu'une fois : les étiquettes du graphique ne remplacent pas la note (04 reste 3)", () => {
    expect(s().postes.filter((p) => p.code === "04")).toEqual([{ code: "04", famille: "upep", note: 3 }]);
  });

  test("35 postes de la grille, 32 notés", () => {
    expect(s().postes).toHaveLength(35);
    expect(s().postes.filter((p) => p.note !== null)).toHaveLength(32);
    expect(s().postes.every((p) => CODES_POSTES.includes(p.code))).toBe(true);
  });

  test("note hors de l'échelle 1 à 5 : erreur", () => {
    const faux = texte("synthese_belle_de_mai.txt").replace("Evacuation en cas d'urgence                              09A          1",
      "Evacuation en cas d'urgence                              09A          7");
    expect(() => lireSyntheseSecondFormat(faux)).toThrow(NoteInvalide);
  });

  test("texte sans numéro d'équipement : erreur", () => {
    expect(() => lireSyntheseSecondFormat("FICHE DE SYNTHESE\n")).toThrow("numéro d'équipement");
  });
});

describe("familles de postes", () => {
  test("structure, locaux, équipement", () => {
    expect(["02A", "02B", "03", "04"].map(famillePoste)).toEqual(["upep", "upep", "upep", "upep"]);
    expect(["05A", "05D", "07B", "07D", "08A", "08D"].map(famillePoste)).toEqual(Array(6).fill("locaux"));
    expect(["06A", "09C", "10E", "11", "12", "13B", "14B"].map(famillePoste)).toEqual(Array(7).fill("equipement"));
  });
});

describe("synthèse Qualiconsult (arrondissements 1 et 6 à 12) : seule la page 2 est du texte", () => {
  test("équipement, catégorie, effectif, date de visite", () => {
    expect(lireSyntheseQualiconsult(texte("synthese_abeilles.txt"))).toEqual({
      equipement: "1277", categorie: 3, effectif: 265, dateVisite: "2019-11-18",
    });
  });
});

describe("prestataireDuFichier", () => {
  test("d'après le nom du fichier de l'index", () => {
    expect(prestataireDuFichier("1279_Synthese_Maternelle_Belle_De_Mai.pdf")).toBe("second");
    expect(prestataireDuFichier("1038-Synthese-elementaire_Batarelle.pdf")).toBe("second");
    expect(prestataireDuFichier("rapport_synthese_1277-Ecole élémentaire-Abeilles.pdf")).toBe("qualiconsult");
    expect(prestataireDuFichier("rapport_1277-Ecole élémentaire-Abeilles.pdf")).toBe("qualiconsult");
    expect(prestataireDuFichier("13001_Abeilles.zip")).toBeNull();
  });
});
