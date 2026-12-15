import { expect, test } from "bun:test";
import { motsDe, sqlReferentiel } from "@obs/quotidien/referentiel/sql";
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
  executerScript(base, sqlReferentiel([ligne("0440001A", "École de l'Océan"), ligne("0440002B", "École Jean Moulin")], vacances, "t1"));
  const e = await base.prepare("select count(*) as n from etablissements").first<{ n: number }>();
  const v = await base.prepare("select count(*) as n from vacances where academie = ?").bind("Nantes").first<{ n: number }>();
  expect(e?.n).toBe(2);
  expect(v?.n).toBe(2);
  const r = await base.prepare("select nom, internat, code_commune from etablissements where uai = ?").bind("0440001A").all<{ nom: string; internat: number; code_commune: string }>();
  expect(r.results).toEqual([{ nom: "École de l'Océan", internat: 0, code_commune: "44109" }]);
});

test("idempotent", async () => {
  const base = baseDeTest();
  const sql = sqlReferentiel([ligne("0440001A", "A"), ligne("0440002B", "B")], vacances, "t1");
  executerScript(base, sql);
  executerScript(base, sql);
  expect((await base.prepare("select count(*) as n from etablissements").first<{ n: number }>())?.n).toBe(2);
  expect((await base.prepare("select count(*) as n from vacances").first<{ n: number }>())?.n).toBe(2);
  expect((await base.prepare("select count(*) as n from etablissements where actif = 1").first<{ n: number }>())?.n).toBe(2);
});

test("établissement référencé par un constat : conservé et désactivé", async () => {
  const base = baseDeTest();
  executerScript(base, sqlReferentiel([ligne("0440001A", "A"), ligne("0440002B", "B")], vacances, "t1"));
  await base.prepare("insert into constats (id, uai, type, degre, cree_le) values (?, ?, ?, ?, ?)").bind("c1", "0440001A", "absence", "premier", "2026-12-15").run();
  executerScript(base, sqlReferentiel([ligne("0440002B", "B")], vacances, "t2"));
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
  executerScript(base, sqlReferentiel([{ ...ligne("0440001A", "A"), codeCommune: null, nbClasses: Number.NaN }], vacances, "t1"));
  const r = await base.prepare("select code_commune, nb_classes from etablissements").first<{ code_commune: null; nb_classes: null }>();
  expect(r).toEqual({ code_commune: null, nb_classes: null });
});

test("lots de 500 lignes au plus", () => {
  const lignes = Array.from({ length: 1200 }, (_, i) => ligne(`U${String(i).padStart(7, "0")}`, `École ${i}`));
  const sql = sqlReferentiel(lignes, vacances, "t1");
  expect(sql.match(/insert into etablissements/g)?.length).toBeGreaterThanOrEqual(3);
  const base = baseDeTest();
  executerScript(base, sql);
});

test("lots bornés en octets : 500 noms accentués longs", () => {
  const nom = "É".repeat(400);
  const lignes = Array.from({ length: 500 }, (_, i) => ligne(`U${String(i).padStart(7, "0")}`, nom));
  const sql = sqlReferentiel(lignes, vacances, "t1");
  const instructions = sql.split(/;\n/).filter((x) => x.trim() !== "");
  for (const i of instructions) expect(new TextEncoder().encode(i).length).toBeLessThan(100_000);
  expect(instructions.filter((i) => i.startsWith("insert into etablissements")).length).toBeGreaterThan(1);
  const base = baseDeTest();
  executerScript(base, sql);
});

test("listes vides refusées", () => {
  expect(() => sqlReferentiel([], vacances, "t1")).toThrow();
  expect(() => sqlReferentiel([ligne("0440001A", "A")], [], "t1")).toThrow();
});

test("noms adversaires relus à l'identique", async () => {
  const noms = ["x'); drop table etablissements; --", "a\\b", "ligne1\nligne2", "L".repeat(2000), "nul\u0000ici"];
  const base = baseDeTest();
  executerScript(base, sqlReferentiel(noms.map((n, i) => ligne(`U${i}`, n)), vacances, "t1"));
  const r = await base.prepare("select nom from etablissements order by uai").all<{ nom: string }>();
  expect(r.results.map((x) => x.nom)).toEqual(noms.map((n) => n.replaceAll("\u0000", "")));
});

test("motsDe : mots distincts de 2 caractères au moins", () => {
  expect(motsDe("ecole jules ferry l isle d abeau")).toEqual(["ecole", "jules", "ferry", "isle", "abeau"]);
  expect(motsDe("ecole ecole jules")).toEqual(["ecole", "jules"]);
});

test("index de mots : vidé puis une ligne par mot et par établissement, instructions sous 60 000 octets", async () => {
  const base = baseDeTest();
  const lignes = [{ ...ligne("0440001A", "x"), nomRecherche: "ecole jules ferry nantes" }, { ...ligne("0440002B", "x"), nomRecherche: "college jean moulin nantes" }];
  const sql = sqlReferentiel(lignes, vacances, "t1");
  expect(sql.startsWith("delete from mots_recherche;")).toBe(true);
  executerScript(base, sql);
  executerScript(base, sql);
  expect((await base.prepare("select count(*) as n from mots_recherche").first<{ n: number }>())?.n).toBe(8);
  const r = await base.prepare("select uai from mots_recherche where mot = ? order by uai").bind("nantes").all<{ uai: string }>();
  expect(r.results.map((x) => x.uai)).toEqual(["0440001A", "0440002B"]);
  // Beaucoup de mots : lots fermés avant 60 000 octets, 500 lignes.
  const gros = Array.from({ length: 3000 }, (_, i) => ({ ...ligne(`044${String(i).padStart(4, "0")}A`, "x"), nomRecherche: `ecole mot${i} autre${i} nantes` }));
  const instructions = sqlReferentiel(gros, vacances, "t2").split(";\n").filter((i) => i.startsWith("insert or ignore into mots_recherche"));
  expect(instructions.length).toBeGreaterThan(1);
  for (const i of instructions) expect(new TextEncoder().encode(i).length).toBeLessThanOrEqual(60_000);
  executerScript(base, sqlReferentiel(gros, vacances, "t2"));
  expect((await base.prepare("select count(*) as n from mots_recherche").first<{ n: number }>())?.n).toBe(3000 * 4);
});

test("établissement désactivé : ses mots sont retirés de l'index", async () => {
  const base = baseDeTest();
  executerScript(base, sqlReferentiel([ligne("0440001A", "Alpha"), ligne("0440002B", "Beta")], vacances, "t1"));
  executerScript(base, sqlReferentiel([ligne("0440002B", "Beta")], vacances, "t2"));
  const r = await base.prepare("select distinct uai from mots_recherche").all<{ uai: string }>();
  expect(r.results).toEqual([{ uai: "0440002B" }]);
});
