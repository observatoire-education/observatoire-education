import { expect, test } from "bun:test";
import {
  estJourDeClasse,
  periodesVacances,
  type ContexteCalendrier,
  type LigneCalendrier,
} from "@obs/quotidien/regles/calendrier";

const lignes = (await Bun.file("tests/fixtures/quotidien/calendrier-nantes-2026-2027.json").json()) as LigneCalendrier[];
const ctx: ContexteCalendrier = { vacances: periodesVacances(lignes), territoire: "metropole", samediMatin: false, aujourdhui: "2026-12-15" };

test("vacances de Noël zone B", () => {
  expect(estJourDeClasse("2026-12-18", ctx)).toBe(true); // vendredi, dernier jour
  expect(estJourDeClasse("2026-12-21", ctx)).toBe(false); // lundi de vacances
  expect(estJourDeClasse("2027-01-04", ctx)).toBe(true); // reprise
});
test("pont de l'Ascension d'un seul jour exclu", () => {
  expect(estJourDeClasse("2027-05-07", ctx)).toBe(false);
  expect(estJourDeClasse("2027-05-06", ctx)).toBe(false); // jeudi de l'Ascension, férié
  expect(estJourDeClasse("2027-05-10", ctx)).toBe(true);
});
test("été : la ligne Élèves fait foi", () => {
  expect(periodesVacances(lignes).filter((p) => p.libelle === "Vacances d'Été")).toHaveLength(1);
  expect(estJourDeClasse("2027-09-01", ctx)).toBe(false); // vacances élèves jusqu'au 1er inclus
  expect(estJourDeClasse("2027-09-02", ctx)).toBe(true);
});
test("week-end, férié, samedi matin", () => {
  expect(estJourDeClasse("2026-12-19", ctx)).toBe(false);
  expect(estJourDeClasse("2026-11-11", ctx)).toBe(false);
  expect(estJourDeClasse("2026-12-12", { ...ctx, samediMatin: true })).toBe(true);
  expect(estJourDeClasse("2026-12-13", { ...ctx, samediMatin: true })).toBe(false); // dimanche
});
