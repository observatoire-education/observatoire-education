import { expect, test } from "bun:test";
import { periodesVacances, type ContexteCalendrier, type LigneCalendrier } from "@obs/quotidien/regles/calendrier";
import { fusionner, type Declaration } from "@obs/quotidien/regles/fusion";

const lignes = (await Bun.file("tests/fixtures/quotidien/calendrier-nantes-2026-2027.json").json()) as LigneCalendrier[];
const ctx: ContexteCalendrier = { vacances: periodesVacances(lignes), territoire: "metropole", samediMatin: false, aujourdhui: "2026-12-15" };

const d = (compte: string, cases: string[], quantite?: number, personnel = false): Declaration => ({ compte, personnel, cases, quantite });
const prof2nd = (decls: Declaration[]) => ({ id: "c1", type: "prof-absent", degre: "second" as const, classe: "4e B", declarations: decls });

test("une seule déclaration de parent ne confirme rien", () => {
  expect(fusionner(prof2nd([d("a", ["2026-12-14"], 4)]), ctx)).toMatchObject({ cases: [], quantite: null });
});
test("deux comptes : cases communes et plus petite quantité", () => {
  const r = fusionner(prof2nd([d("a", ["2026-12-10", "2026-12-11", "2026-12-14"], 12), d("b", ["2026-12-11", "2026-12-14"], 7)]), ctx);
  expect(r.cases).toEqual(["2026-12-11", "2026-12-14"]);
  expect(r.quantite).toBe(7);
  expect(r.classe).toBe("4e B");
});
test("un personnel suffit, plafond de 6 h par journée", () => {
  expect(fusionner(prof2nd([d("p", ["2026-12-14"], 9, true)]), ctx).quantite).toBe(6);
});
test("même compte deux fois = un seul déclarant", () => {
  expect(fusionner(prof2nd([d("a", ["2026-12-14"], 3), d("a", ["2026-12-14"], 3)]), ctx).cases).toEqual([]);
});
test("cases hors grille ignorées (week-end, à venir, vacances)", () => {
  const r = fusionner(prof2nd([d("p", ["2026-12-13", "2026-12-16", "2026-12-21", "2026-12-14"], 4, true)]), ctx);
  expect(r.cases).toEqual(["2026-12-14"]);
});
test("quantités invalides ignorées", () => {
  const r = fusionner(prof2nd([d("a", ["2026-12-14"], 0), d("b", ["2026-12-14"], Number.NaN), d("c", ["2026-12-14"], 5)]), ctx);
  expect(r.quantite).toBe(5);
});
test("froid : la plus haute ; chaud : la plus basse", () => {
  const f = (type: string) => fusionner({ id: "t", type, degre: "premier", declarations: [d("a", ["2026-12-14"], 12), d("b", ["2026-12-14"], 15)] }, ctx).quantite;
  expect(f("froid")).toBe(15);
  expect(f("chaud")).toBe(12);
});
test("un déclarant sans case confirmée ne pèse pas sur la quantité", () => {
  const r = fusionner(prof2nd([d("a", ["2026-12-14"], 2), d("b", ["2026-12-14"], 5), d("c", ["2026-12-11"], 1)]), ctx);
  expect(r.cases).toEqual(["2026-12-14"]);
  expect(r.quantite).toBe(2);
});
test("même compte : union des cases, plus petite quantité valide, personnel si l'une l'est", () => {
  const r = fusionner(prof2nd([d("a", ["2026-12-10"], 9), d("a", ["2026-12-11"], 3, true)]), ctx);
  expect(r.cases).toEqual(["2026-12-10", "2026-12-11"]);
  expect(r.quantite).toBe(3);
});
test("température hors bornes ignorée", () => {
  const r = fusionner({ id: "t", type: "froid", degre: "premier", declarations: [d("a", ["2026-12-14"], 99), d("b", ["2026-12-14"], 14)] }, ctx);
  expect(r.quantite).toBe(14);
});
test("type inconnu : aucune case, pas de classe", () => {
  expect(fusionner({ id: "x", type: "inconnu", degre: "premier", declarations: [d("p", ["2026-12-14"], 1, true)] }, ctx)).toEqual({ id: "x", type: "inconnu", cases: [], quantite: null });
});
test("température : un compte garde sa valeur la plus haute (froid) ou la plus basse (chaud)", () => {
  const f = (type: string) => fusionner({ id: "t", type, degre: "premier", declarations: [d("a", ["2026-12-14"], 12), d("a", ["2026-12-14"], 15), d("b", ["2026-12-14"], 14)] }, ctx).quantite;
  expect(f("froid")).toBe(15);
  expect(f("chaud")).toBe(12);
});

test("quantité proratisée aux cases confirmées : 15 h sur 5 jours, un seul jour confirmé = 3 h", () => {
  const a = d("a", ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"], 15);
  const b = d("b", ["2026-12-11", "2026-12-14", "2026-12-15", "2026-12-02", "2026-12-03"], 15);
  const r = fusionner(prof2nd([a, b]), ctx);
  expect(r.cases).toEqual(["2026-12-11"]);
  expect(r.quantite).toBe(3);
});
test("proratisation : heures arrondies vers le bas à 0,5 h, trajets à l'entier", () => {
  const a = d("a", ["2026-12-10", "2026-12-11", "2026-12-14"], 5);
  const b = d("b", ["2026-12-11", "2026-12-14"], 5);
  // a : 5 × 2/3 = 3,33 → 3 h ; b : 5
  expect(fusionner(prof2nd([a, b]), ctx).quantite).toBe(3);
  const c = d("a", ["2026-12-10", "2026-12-11", "2026-12-14"], 1.9);
  // 1,9 × 2/3 = 1,27 → 1 h ; b ci-dessous plus grand
  expect(fusionner(prof2nd([c, d("b", ["2026-12-11", "2026-12-14"], 9)]), ctx).quantite).toBe(1);
  const t = (decls: Declaration[]) => fusionner({ id: "t", type: "car-absent", degre: "second", declarations: decls }, ctx).quantite;
  // 2 × 2/3 = 1,33 → 1 trajet
  expect(t([d("a", ["2026-12-10", "2026-12-11", "2026-12-14"], 2), d("b", ["2026-12-11", "2026-12-14"], 2)])).toBe(1);
});
test("transport : plafond de 2 trajets par journée confirmée", () => {
  const r = fusionner({ id: "t", type: "car-absent", degre: "second", declarations: [d("a", ["2026-12-14"], 5), d("b", ["2026-12-14"], 5)] }, ctx);
  expect(r.quantite).toBe(2);
});
