import { expect, test } from "bun:test";
import { sqlReferentiel } from "@obs/quotidien/referentiel/sql";
import type { LigneEtablissement } from "@obs/quotidien/referentiel/etablissement";
import { baseDeTest, executerScript } from "./aide-base.ts";

const ligne = (uai: string, nom: string): LigneEtablissement => ({
  uai, nom, nomRecherche: nom.toLowerCase(), commune: "Nantes", codeCommune: "44109", dep: "44", academie: "Nantes",
  degre: "premier", famille: "elementaire", secteur: "public", internat: false, nbClasses: 5, territoire: "metropole",
});
const vacances = [{
  academie: "Nantes",
  periodes: [
    { debut: "2026-10-17", finExclue: "2026-11-02", libelle: "Vacances de la Toussaint" },
    { debut: "2026-12-19", finExclue: "2027-01-04", libelle: "Vacances de Noël" },
  ],
}];

test("référentiel appliqué, apostrophe relue à l'identique", async () => {
  const base = baseDeTest();
  executerScript(base, sqlReferentiel([ligne("0440001A", "École de l'Océan"), ligne("0440002B", "École Jean Moulin")], vacances));
  const e = await base.prepare("select count(*) as n from etablissements").first<{ n: number }>();
  const v = await base.prepare("select count(*) as n from vacances where academie = ?").bind("Nantes").first<{ n: number }>();
  expect(e?.n).toBe(2);
  expect(v?.n).toBe(2);
  const r = await base.prepare("select nom, internat, code_commune from etablissements where uai = ?").bind("0440001A").all<{ nom: string; internat: number; code_commune: string }>();
  expect(r.results).toEqual([{ nom: "École de l'Océan", internat: 0, code_commune: "44109" }]);
});

test("idempotent", async () => {
  const base = baseDeTest();
  const sql = sqlReferentiel([ligne("0440001A", "A"), ligne("0440002B", "B")], vacances);
  executerScript(base, sql);
  executerScript(base, sql);
  expect((await base.prepare("select count(*) as n from etablissements").first<{ n: number }>())?.n).toBe(2);
  expect((await base.prepare("select count(*) as n from vacances").first<{ n: number }>())?.n).toBe(2);
  expect((await base.prepare("select count(*) as n from etablissements where actif = 1").first<{ n: number }>())?.n).toBe(2);
});

test("établissement référencé par un constat : conservé et désactivé", async () => {
  const base = baseDeTest();
  executerScript(base, sqlReferentiel([ligne("0440001A", "A"), ligne("0440002B", "B")], vacances));
  await base.prepare("insert into constats (id, uai, type, degre, cree_le) values (?, ?, ?, ?, ?)").bind("c1", "0440001A", "absence", "premier", "2026-12-15").run();
  executerScript(base, sqlReferentiel([ligne("0440002B", "B")], vacances));
  const r = await base.prepare("select uai, actif from etablissements order by uai").all<{ uai: string; actif: number }>();
  expect(r.results).toEqual([{ uai: "0440001A", actif: 0 }, { uai: "0440002B", actif: 1 }]);
});

test("clés étrangères appliquées dans la base de test", async () => {
  const base = baseDeTest();
  await expect(
    base.prepare("insert into constats (id, uai, type, degre, cree_le) values (?, ?, ?, ?, ?)").bind("c1", "inconnu", "absence", "premier", "2026-12-15").run(),
  ).rejects.toThrow();
});

test("valeurs nulles et non finies", async () => {
  const base = baseDeTest();
  executerScript(base, sqlReferentiel([{ ...ligne("0440001A", "A"), codeCommune: null, nbClasses: Number.NaN }], []));
  const r = await base.prepare("select code_commune, nb_classes from etablissements").first<{ code_commune: null; nb_classes: null }>();
  expect(r).toEqual({ code_commune: null, nb_classes: null });
});

test("lots de 500 lignes au plus", () => {
  const lignes = Array.from({ length: 1200 }, (_, i) => ligne(`U${String(i).padStart(7, "0")}`, `École ${i}`));
  const sql = sqlReferentiel(lignes, []);
  expect(sql.match(/insert into etablissements/g)?.length).toBeGreaterThanOrEqual(3);
  const base = baseDeTest();
  executerScript(base, sql);
});
