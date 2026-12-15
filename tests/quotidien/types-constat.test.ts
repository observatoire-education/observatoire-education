import { expect, test } from "bun:test";
import { TYPES_CONSTAT, typeConstat, type Degre, type Famille } from "@obs/quotidien/regles/types-constat";

const CODES: Record<string, Famille> = {
  "prof-absent": "heures", "classe-renvoyee": "heures", "fermeture-totale": "heures",
  aesh: "autres-personnels", aed: "autres-personnels", cpe: "autres-personnels", infirmiere: "autres-personnels", atsem: "autres-personnels",
  froid: "batiment", chaud: "batiment", fuite: "batiment", toilettes: "batiment", "eau-chaude": "batiment", nuisibles: "batiment", electricite: "batiment",
  "car-absent": "transport", "car-retard": "transport", "non-pris-en-charge": "transport",
  "internat-froid": "internat", "internat-chaud": "internat", "internat-sanitaires": "internat",
  "internat-surveillance": "internat", "internat-ferme": "internat", "internat-sans-place": "internat",
  "cantine-sans-place": "accueil", "cantine-fermee": "accueil", "sans-affectation": "accueil",
};
const DEGRES: Degre[] = ["premier", "second"];

test("chaque code existe une fois, avec sa famille", () => {
  expect(TYPES_CONSTAT.map((t) => t.code).sort()).toEqual(Object.keys(CODES).sort());
  for (const [code, famille] of Object.entries(CODES)) {
    expect(typeConstat(code)!.famille).toBe(famille);
    expect(typeConstat(code)!.libelle.length).toBeGreaterThan(0);
  }
  expect(typeConstat("inconnu")).toBeUndefined();
});

test("granularité", () => {
  for (const t of TYPES_CONSTAT) {
    for (const d of DEGRES) {
      const attendu = t.famille === "heures" ? (d === "premier" ? "demi" : "jour") : t.famille === "internat" ? "nuit" : "jour";
      expect(t.granularite(d)).toBe(attendu);
    }
  }
  expect(typeConstat("prof-absent")!.granularite("premier")).toBe("demi");
  expect(typeConstat("internat-surveillance")!.granularite("second")).toBe("nuit");
});

test("quantité", () => {
  for (const t of TYPES_CONSTAT) {
    for (const d of DEGRES) {
      let attendu: string | null = null;
      if (t.code === "froid" || t.code === "chaud" || t.code === "internat-froid" || t.code === "internat-chaud") attendu = "temperature";
      else if (t.famille === "transport") attendu = "trajets";
      else if ((t.code === "prof-absent" || t.code === "classe-renvoyee") && d === "second") attendu = "heures";
      expect(t.quantite(d)).toBe(attendu as never);
    }
  }
  expect(typeConstat("prof-absent")!.quantite("second")).toBe("heures");
  expect(typeConstat("prof-absent")!.quantite("premier")).toBeNull();
});

test("parClasse et motif", () => {
  for (const t of TYPES_CONSTAT) {
    expect(t.parClasse).toBe(t.code === "prof-absent" || t.code === "classe-renvoyee");
    expect(t.motif).toBe(t.code === "fermeture-totale" || t.code === "classe-renvoyee");
  }
  expect(typeConstat("aesh")!.famille).toBe("autres-personnels");
});

test("tout type à quantité de température a un sens de retenue", () => {
  for (const t of TYPES_CONSTAT) {
    const temperature = DEGRES.some((d) => t.quantite(d) === "temperature");
    expect(t.sens !== undefined).toBe(temperature);
  }
  expect(typeConstat("froid")!.sens).toBe("plus-haute");
  expect(typeConstat("internat-froid")!.sens).toBe("plus-haute");
  expect(typeConstat("chaud")!.sens).toBe("plus-basse");
  expect(typeConstat("internat-chaud")!.sens).toBe("plus-basse");
});
