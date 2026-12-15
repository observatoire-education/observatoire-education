import { expect, test } from "bun:test";
import { ligneEtablissement, normaliserRecherche, type FicheSource } from "@obs/quotidien/referentiel/etablissement";
import maternelle from "../fixtures/quotidien/fiches/maternelle.json";
import collegeAin from "../fixtures/quotidien/fiches/college-ain.json";
import lpo from "../fixtures/quotidien/fiches/lpo.json";
import moselle from "../fixtures/quotidien/fiches/moselle.json";
import reunion from "../fixtures/quotidien/fiches/reunion.json";
import cfa from "../fixtures/quotidien/fiches/cfa.json";
import ferme from "../fixtures/quotidien/fiches/ferme.json";

const f = (base: object, surcharge: Partial<FicheSource> = {}): FicheSource => ({ ...(base as FicheSource), ...surcharge });

test("maternelle : premier degré, 2 classes", () => {
  const l = ligneEtablissement(f(maternelle));
  expect(l?.degre).toBe("premier");
  expect(l?.nbClasses).toBe(2);
  expect(l?.territoire).toBe("metropole");
  expect(l?.academie).toBe("Lyon");
});

test("collège dont les 4 niveaux ont des élèves : 4 classes minimum", () => {
  const l = ligneEtablissement(f(collegeAin));
  expect(l?.degre).toBe("second");
  expect(l?.nbClasses).toBe(4);
});

test("lycée polyvalent sans niveaux : nombre de classes inconnu, internat conservé", () => {
  const l = ligneEtablissement(f(lpo));
  expect(l?.nbClasses).toBeNull();
  expect(l?.internat).toBe(true);
});

test("territoires fériés : Moselle et La Réunion", () => {
  expect(ligneEtablissement(f(moselle))?.territoire).toBe("alsace-moselle");
  expect(ligneEtablissement(f(reunion))?.territoire).toBe("reunion");
});

test("hors périmètre : CFA, établissement fermé, département 987, disparu", () => {
  expect(ligneEtablissement(f(cfa))).toBeNull();
  expect(ligneEtablissement(f(ferme))).toBeNull();
  expect(ligneEtablissement(f(collegeAin, { dep: "987" }))).toBeNull();
  expect(ligneEtablissement(f(collegeAin, { disparuLe: "2024-08-31" }))).toBeNull();
  expect(ligneEtablissement(f(collegeAin, { famille: "mfr" }))).toBeNull();
});

test("nombre de classes à 0, négatif ou infini : inconnu", () => {
  for (const total of [0, -1, Infinity]) {
    expect(ligneEtablissement(f(maternelle, { classes: { total } }))?.nbClasses).toBeNull();
  }
});

test("normaliserRecherche : accents, apostrophes et tirets", () => {
  expect(normaliserRecherche("Collège Saint-Exupéry")).toBe("college saint exupery");
  expect(normaliserRecherche("L'Isle-d'Abeau")).toBe("l isle d abeau");
  expect(normaliserRecherche("  École   du  Centre ")).toBe("ecole du centre");
});
