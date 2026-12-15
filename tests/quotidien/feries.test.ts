import { expect, test } from "bun:test";
import { joursFeries } from "@obs/quotidien/regles/feries";

test("fériés 2027 en métropole", () => {
  const f = joursFeries(2027, "metropole");
  expect(f.has("2027-03-29")).toBe(true); // lundi de Pâques (Pâques 2027 = 28 mars)
  expect(f.has("2027-05-06")).toBe(true); // Ascension
  expect(f.has("2027-05-17")).toBe(true); // Pentecôte
  expect(f.has("2027-03-26")).toBe(false); // Vendredi saint : pas en métropole
  expect(f.size).toBe(11);
});

test("Alsace-Moselle et DROM", () => {
  expect(joursFeries(2027, "alsace-moselle").has("2027-03-26")).toBe(true);
  expect(joursFeries(2026, "alsace-moselle").has("2026-12-26")).toBe(true);
  expect(joursFeries(2026, "reunion").has("2026-12-20")).toBe(true);
  expect(joursFeries(2027, "guadeloupe").has("2027-05-27")).toBe(true);
});

test("abolition de l'esclavage : un seul territoire par date", () => {
  expect(joursFeries(2026, "mayotte").has("2026-04-27")).toBe(true);
  expect(joursFeries(2026, "martinique").has("2026-05-22")).toBe(true);
  expect(joursFeries(2026, "guyane").has("2026-06-10")).toBe(true);
  expect(joursFeries(2026, "metropole").has("2026-05-22")).toBe(false);
  expect(joursFeries(2026, "martinique").has("2026-05-27")).toBe(false);
});
