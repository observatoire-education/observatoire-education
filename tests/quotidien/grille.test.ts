import { expect, test } from "bun:test";
import {
  estCaseCochable,
  grilleMois,
  periodesVacances,
  type ContexteCalendrier,
  type LigneCalendrier,
} from "@obs/quotidien/regles/calendrier";

const lignes = (await Bun.file("tests/fixtures/quotidien/calendrier-nantes-2026-2027.json").json()) as LigneCalendrier[];
const ctx: ContexteCalendrier = { vacances: periodesVacances(lignes), territoire: "metropole", samediMatin: false, aujourdhui: "2026-12-15" };

test("décembre 2026 en demi-journées, au 15", () => {
  const g = grilleMois("2026-12", "demi", ctx);
  expect(g[0]!.date).toBe("2026-12-01");
  expect(g.find((j) => j.date === "2026-12-05")).toBeUndefined();
  const mer9 = g.find((j) => j.date === "2026-12-09")!;
  expect(mer9.cases.map((c) => c.cochable)).toEqual([true, false]);
  expect(mer9.cases[1]!.hachure).toBe("mercredi-apres-midi");
  expect(g.find((j) => j.date === "2026-12-16")!.cases[0]!.hachure).toBe("a-venir");
  expect(g.find((j) => j.date === "2026-12-15")!.cases.map((c) => c.cochable)).toEqual([true, true]);
});
test("samedi matin seulement, quand autorisé", () => {
  const c = { ...ctx, samediMatin: true };
  const sam = grilleMois("2026-12", "demi", c).find((j) => j.date === "2026-12-12")!;
  expect(sam.cases.map((x) => x.cle)).toEqual(["2026-12-12:matin"]);
  expect(estCaseCochable("2026-12-12:matin", "demi", c)).toBe(true);
  expect(estCaseCochable("2026-12-12:apres-midi", "demi", c)).toBe(false);
  expect(estCaseCochable("2026-12-12:matin", "demi", ctx)).toBe(false);
});
test("fériés et vacances : hachures", () => {
  const nov = grilleMois("2026-11", "jour", ctx);
  expect(nov.find((j) => j.date === "2026-11-11")!.cases[0]!.hachure).toBe("ferie");
  const vac = grilleMois("2026-10", "jour", ctx).find((j) => j.date === "2026-10-26")!;
  expect(vac.cases[0]!.hachure).toBe("vacances");
  expect(estCaseCochable("2026-12-13", "jour", ctx)).toBe(false);
  expect(grilleMois("2026-12", "jour", ctx).every((j) => j.cases.length === 1)).toBe(true);
});
test("nuits d'internat", () => {
  expect(estCaseCochable("2026-12-14", "nuit", ctx)).toBe(true);
  expect(estCaseCochable("2026-12-11", "nuit", ctx)).toBe(false);
  expect(estCaseCochable("2026-12-15", "nuit", ctx)).toBe(false); // la nuit n'est pas finie
  const nuits = grilleMois("2026-12", "nuit", ctx);
  expect(nuits.find((j) => j.date === "2026-12-15")!.cases[0]!.hachure).toBe("a-venir");
  expect(nuits.find((j) => j.date === "2026-12-11")!.cases[0]!.hachure).toBe("hors-semaine");
  expect(nuits.find((j) => j.date === "2026-12-10")!.cases[0]!.cochable).toBe(true);
});
test("cle mal formée ou hors grille", () => {
  expect(estCaseCochable("2026-12-09:apres-midi", "demi", ctx)).toBe(false);
  expect(estCaseCochable("2026-12-09", "demi", ctx)).toBe(false);
  expect(estCaseCochable("2026-12-09:matin", "jour", ctx)).toBe(false);
  expect(estCaseCochable("n'importe quoi", "jour", ctx)).toBe(false);
  expect(estCaseCochable("2026-02-30", "jour", ctx)).toBe(false);
  expect(estCaseCochable("2026-12-09:matin", "demi", ctx)).toBe(true);
});
test("nuit avant un férié ou des vacances : non cochable, motif donné", () => {
  const c = { ...ctx, aujourdhui: "2026-12-15" };
  expect(estCaseCochable("2026-11-10", "nuit", c)).toBe(false); // mardi soir, veille du 11 novembre
  const nov = grilleMois("2026-11", "nuit", c);
  expect(nov.find((j) => j.date === "2026-11-10")!.cases[0]!.hachure).toBe("ferie");
  const vac = { ...ctx, vacances: [{ debut: "2026-12-04", finExclue: "2026-12-07", libelle: "x" }] };
  expect(estCaseCochable("2026-12-03", "nuit", vac)).toBe(false); // jeudi avant vacances
  expect(grilleMois("2026-12", "nuit", vac).find((j) => j.date === "2026-12-03")!.cases[0]!.hachure).toBe("vacances");
});
test("a-venir l'emporte sur ferie", () => {
  const avant = { ...ctx, aujourdhui: "2026-12-01" };
  expect(grilleMois("2026-12", "jour", avant).find((j) => j.date === "2026-12-25")!.cases[0]!.hachure).toBe("a-venir");
  const noel = grilleMois("2026-12", "jour", ctx).find((j) => j.date === "2026-12-25")!;
  expect(noel.cases[0]!.hachure).toBe("a-venir");
  expect(grilleMois("2027-01", "jour", { ...ctx, aujourdhui: "2027-02-01" }).find((j) => j.date === "2027-01-01")!.cases[0]!.hachure).toBe("ferie");
});
