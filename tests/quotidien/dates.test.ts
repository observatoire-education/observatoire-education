import { expect, test } from "bun:test";
import { ajouterJours, jourLocal, joursEntre, jourSemaine, moisDe } from "@obs/quotidien/regles/dates";

test("arithmétique de dates en UTC", () => {
  expect(ajouterJours("2026-12-31", 1)).toBe("2027-01-01");
  expect(ajouterJours("2027-03-28", 1)).toBe("2027-03-29"); // passage à l'heure d'été sans effet
  expect(jourSemaine("2026-12-15")).toBe(1); // mardi
  expect(jourSemaine("2026-12-20")).toBe(6); // dimanche
  expect(joursEntre("2026-12-18", "2026-12-21")).toEqual(["2026-12-18", "2026-12-19", "2026-12-20"]);
  expect(moisDe("2026-12-15")).toBe("2026-12");
});

test("jourLocal ramène un horodatage du jeu calendrier à la date locale", () => {
  expect(jourLocal("2026-12-18T23:00:00+00:00")).toBe("2026-12-19"); // Paris (UTC+1)
  expect(jourLocal("2026-10-16T22:00:00+00:00")).toBe("2026-10-17"); // Paris (UTC+2)
  expect(jourLocal("2026-12-18T20:00:00+00:00")).toBe("2026-12-19"); // Réunion (UTC+4)
  expect(jourLocal("2026-12-19T04:00:00+00:00")).toBe("2026-12-19"); // Guadeloupe (UTC−4)
  expect(jourLocal("2026-12-19T10:00:00+00:00")).toBe("2026-12-19"); // Polynésie (UTC−10)
  expect(jourLocal("2026-12-18T13:00:00+00:00")).toBe("2026-12-19"); // Nouvelle-Calédonie (UTC+11)
});
