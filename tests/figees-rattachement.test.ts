import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { fusionner, lireReferencesVille, normaliserNom, rapprocher, type Rattachement } from "../pipeline/src/figees/rattachement.ts";

const F = join(import.meta.dir, "fixtures", "figees-bruts");
const refs = () => lireReferencesVille(join(F, "ecoles_elementaires_2024.csv"), join(F, "ecoles_maternelles_2024.csv"));

describe("normaliserNom", () => {
  test("accents, tirets, apostrophes et « Saint » abrégé ramenés à une forme commune", () => {
    expect(normaliserNom("SAINT-ANTOINE CENTRE")).toBe("SAINT ANTOINE CENTRE");
    expect(normaliserNom("Solidarité  I")).toBe("SOLIDARITE I");
    expect(normaliserNom("ST ANTOINE CENTRE")).toBe("SAINT ANTOINE CENTRE");
    expect(normaliserNom("Ste-Marthe")).toBe("SAINTE MARTHE");
    expect(normaliserNom("ABBÉ DE L'ÉPÉE")).toBe("ABBE DE L EPEE");
    expect(normaliserNom("VincentLeblanc")).toBe("VINCENT LEBLANC");
    expect(normaliserNom("ButtesDesCarmes")).toBe("BUTTES DES CARMES");
  });
});

describe("lireReferencesVille", () => {
  test("les deux listes de la Ville, colonnes de coordonnées différentes", async () => {
    const r = await refs();
    expect(r).toHaveLength(11);
    expect(r.find((x) => x.uai === "0132611T")).toMatchObject({ type: "maternelle", nom: "SOLIDARITE I", cp: "13015" });
    expect(r.find((x) => x.uai === "0132611T")!.lat).toBeCloseTo(43.388, 3);
    expect(r.find((x) => x.uai === "0132428U")!.lon).toBeCloseTo(5.4294, 3);
  });
});

describe("rapprocher", () => {
  const src = (cle: string, type: "maternelle" | "elementaire", nom: string, cp: string, lat: number | null = null, lon: number | null = null) =>
    ({ cle, type, nom, cp, lat, lon });

  test("même type, même nom normalisé, même code postal : rattaché par le nom, non vérifié", async () => {
    const [a, b] = rapprocher([
      src("MAT_SOLIDARITE_I", "maternelle", "SOLIDARITÉ I", "13015"),
      src("MAT_SAINT_ANTOINE_CENTRE", "maternelle", "SAINT-ANTOINE CENTRE", "13015"),
    ], await refs());
    expect(a).toMatchObject({ cle: "MAT_SOLIDARITE_I", uai: "0132611T", methode: "auto-nom", verifie: false });
    expect(b).toMatchObject({ uai: "0130925K", methode: "auto-nom", nomReference: "SAINT ANTOINE CENTRE" });
  });

  test("école primaire : cherchée parmi les élémentaires et les maternelles de la Ville", async () => {
    const [a] = rapprocher([{ cle: "P", type: "primaire", nom: "Chanterelle", cp: "13001", lat: null, lon: null }], await refs());
    expect(a).toMatchObject({ uai: "0134273Z", methode: "auto-nom" });
  });

  test("le type départage deux écoles du même nom (Air Bel)", async () => {
    const [a] = rapprocher([src("ELEM_AIR_BEL", "elementaire", "AIR BEL", "13011")], await refs());
    expect(a!.uai).toBe("0132428U");
  });

  test("nom différent mais contenu dans l'autre, à moins de 150 m : rattaché par nom et distance", async () => {
    const [a] = rapprocher([src("ELEM_AYGALADES", "elementaire", "AYGALADES", "13015", 43.35450, 5.36861)], await refs());
    expect(a).toMatchObject({ uai: "0131238A", methode: "auto-nom-distance", verifie: false });
    expect(a!.distanceM).toBeLessThan(150);
  });

  test("aucune école proche du même nom : non rattaché", async () => {
    const [a] = rapprocher([src("ELEM_INCONNUE", "elementaire", "INCONNUE", "13015", 43.36, 5.37)], await refs());
    expect(a).toMatchObject({ uai: null, methode: "aucun", verifie: false, nomReference: null });
  });
});

describe("fusionner", () => {
  const r = (cle: string, uai: string | null, verifie: boolean, methode: Rattachement["methode"] = "auto-nom"): Rattachement =>
    ({ cle, uai, methode, verifie, distanceM: null, nomSource: cle, nomReference: null });

  test("une relecture déjà faite l'emporte ; une clé nouvelle arrive non vérifiée ; tri par clé", () => {
    const f = fusionner([r("X", "A", true), r("M", "Z", false, "manuel")], [r("X", "B", false), r("M", "Y", false), r("N", "C", false)]);
    expect(f.map((x) => [x.cle, x.uai, x.verifie, x.methode])).toEqual([
      ["M", "Z", false, "manuel"],
      ["N", "C", false, "auto-nom"],
      ["X", "A", true, "auto-nom"],
    ]);
  });

  test("une proposition non relue est remplacée par la nouvelle", () => {
    expect(fusionner([r("X", "A", false)], [r("X", "B", false)])[0]!.uai).toBe("B");
  });
});
