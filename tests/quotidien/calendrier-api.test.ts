import { expect, test } from "bun:test";
import { academiesSansAnnee, anneesScolaires, telechargerCalendrier, vacancesParAcademie } from "@obs/quotidien/referentiel/calendrier-api";
import type { LigneCalendrier } from "@obs/quotidien/regles/calendrier";
import fixture from "../fixtures/quotidien/calendrier-nantes-2026-2027.json";
import fixtureEte from "../fixtures/quotidien/calendrier-nantes-ete-2025-2026.json";

const lignes = fixture as LigneCalendrier[];

test("vacancesParAcademie regroupe par location et écarte les enseignants", () => {
  const res = vacancesParAcademie(lignes);
  expect(res.map((v) => v.academie)).toEqual(["Nantes"]);
  expect(res[0]!.periodes).toHaveLength(6);
});

test("telechargerCalendrier interroge l'API en une requête sur les années demandées", async () => {
  const urls: string[] = [];
  const faux = (async (url: string) => {
    urls.push(String(url));
    return new Response(JSON.stringify(lignes));
  }) as unknown as typeof fetch;
  const res = await telechargerCalendrier(["2025-2026", "2026-2027"], faux);
  expect(urls).toHaveLength(1);
  const decodee = decodeURIComponent(urls[0]!);
  expect(decodee).toContain("annee_scolaire");
  expect(decodee).toContain("2025-2026");
  expect(decodee).toContain("2026-2027");
  expect(res).toEqual(lignes);
});

test("telechargerCalendrier échoue si l'API répond une erreur", async () => {
  const faux = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
  await expect(telechargerCalendrier(["2026-2027"], faux)).rejects.toThrow();
});

test("anneesScolaires : précédente, courante, suivante, rentrée au 1er septembre", () => {
  expect(anneesScolaires("2026-12-15")).toEqual(["2025-2026", "2026-2027", "2027-2028"]);
  expect(anneesScolaires("2026-08-31")).toEqual(["2024-2025", "2025-2026", "2026-2027"]);
  expect(anneesScolaires("2026-09-01")).toEqual(["2025-2026", "2026-2027", "2027-2028"]);
});

test("vacancesParAcademie rattache la location « Réunion » au libellé « La Réunion » des fiches", () => {
  const reunion = lignes.map((l) => ({ ...l, location: "Réunion" }));
  expect(vacancesParAcademie(reunion).map((v) => v.academie)).toEqual(["La Réunion"]);
});

test("academiesSansAnnee : académies sans année scolaire bornée à la date donnée, avec leur nombre d'établissements", () => {
  const vacances = vacancesParAcademie(lignes); // Nantes, sans l'été 2026 : pas de rentrée connue au 15 décembre 2026
  const etabs = [{ academie: "Nantes" }, { academie: "Nantes" }, { academie: "Corse" }];
  expect(academiesSansAnnee(etabs, vacances, "2026-12-15")).toEqual([
    { academie: "Corse", etablissements: 1 },
    { academie: "Nantes", etablissements: 2 },
  ]);
  const avecEte = vacancesParAcademie([...lignes, ...(fixtureEte as LigneCalendrier[])]);
  expect(academiesSansAnnee(etabs, avecEte, "2026-12-15")).toEqual([{ academie: "Corse", etablissements: 1 }]);
});
