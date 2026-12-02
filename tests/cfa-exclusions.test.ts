// Non-régression : les centres de formation d'apprentis (famille cfa) n'entrent dans aucun calcul (conception du lot CFA,
// § 6.2 « Exclusions »). On compare les fixtures avec une base identique dont Inserjeunes CFA est vide (donc sans aucun
// CFA) : tout ce qui n'est pas propre à l'insertion doit être égal.
import { beforeAll, describe, expect, test } from "bun:test";
import { copyFile, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DonneesTerritoire } from "@obs/shared/donnees";
import type { Fiche } from "@obs/shared/types";
import { calculerBudgets, type Budgets } from "../pipeline/src/budget-eleves.ts";
import { type Db, ouvrir } from "../pipeline/src/db.ts";
import { connexion, executer, litteral } from "../pipeline/src/duck.ts";
import { assemblerFiches, calculerVoisins } from "../pipeline/src/fiches.ts";
import { calculerIndicateurs, calculerRepartitions } from "../pipeline/src/indicateurs.ts";
import { calculerMoyens } from "../pipeline/src/moyens.ts";
import { exporterTerritoires } from "../pipeline/src/territoires.ts";
import { cheminsFixtures, dbTest, FIGEES_TEST, FIXTURES, manifestTest } from "./aide.ts";

/** Base des fixtures dont Inserjeunes CFA est réduit à son en-tête : aucun centre de formation d'apprentis. */
async function ouvrirSansCfa(): Promise<Db> {
  const dossier = await mkdtemp(join(tmpdir(), "obs-sans-cfa-"));
  const chemins = await cheminsFixtures(dossier);
  const origine = join(dossier, "inserjeunes_cfa_origine.parquet");
  await copyFile(chemins.inserjeunes_cfa, origine);
  const duck = await connexion();
  await executer(duck, `copy (select * from read_parquet(${litteral(origine)}) where false) to ${litteral(chemins.inserjeunes_cfa)} (format parquet)`);
  duck.closeSync();
  return ouvrir(chemins, { figees: FIGEES_TEST });
}

interface Sortie { fiches: Fiche[]; budgets: Budgets; territoires: Map<string, DonneesTerritoire> }

/** Fiches, budgets et fichiers de territoire écrits pour une base. */
async function exporter(db: Db): Promise<Sortie> {
  const dossier = await mkdtemp(join(tmpdir(), "obs-cfa-exclusions-"));
  const avant = process.env.OBS_CONTOURS;
  process.env.OBS_CONTOURS = join(FIXTURES, "contours");
  try {
    const fiches = await assemblerFiches(db, manifestTest(dossier), {}, new Date("2026-11-23T02:17:00Z"));
    const budgets = await calculerBudgets(db, fiches);
    const sortie = join(dossier, "data");
    await exporterTerritoires(fiches.filter((f) => f.disparuLe === null), db, sortie, 2025, budgets);
    const territoires = new Map<string, DonneesTerritoire>();
    for (const d of ["regions", "departements", "academies", "communes"]) {
      for (const fichier of await readdir(join(sortie, d))) territoires.set(`${d}/${fichier}`, await Bun.file(join(sortie, d, fichier)).json());
    }
    territoires.set("france.json", await Bun.file(join(sortie, "france.json")).json());
    return { fiches, budgets, territoires };
  } finally {
    if (avant === undefined) delete process.env.OBS_CONTOURS;
    else process.env.OBS_CONTOURS = avant;
    await rm(dossier, { recursive: true, force: true });
  }
}

/** Territoire sans le résumé `insertion` des listes (le lycée et la MFR de la fixture y gagnent une section apprentissage). */
function sansInsertion(t: DonneesTerritoire): unknown {
  const familles = Object.fromEntries(Object.entries(t.familles).map(([f, s]) => [
    f, { ...s, liste: s!.liste.map(({ insertion: _i, ...l }) => l) },
  ]));
  const mfr = t.mfr ? { ...t.mfr, liste: t.mfr.liste.map(({ insertion: _i, ...l }: { insertion?: unknown }) => l) } : undefined;
  const { cfa: _cfa, ...reste } = t; // le compte des CFA est propre au lot : comparé dans territoire.test.ts
  const enfants = t.enfants.map(({ cfa: _c, ...e }) => e); // idem : compte des CFA par enfant
  return { ...reste, enfants, familles, mfr };
}

let avec: { db: Db; sortie: Sortie; cfa: string[] };
let sans: { db: Db; sortie: Sortie };

beforeAll(async () => {
  const [dbAvec, dbSans] = await Promise.all([dbTest(), ouvrirSansCfa()]);
  const cfa = (await dbAvec.sql<{ uai: string }>("select uai from etablissements where famille = 'cfa' order by uai")).map((l) => l.uai);
  avec = { db: dbAvec, sortie: await exporter(dbAvec), cfa };
  sans = { db: dbSans, sortie: await exporter(dbSans) };
}, 240_000);

describe("CFA hors de tout calcul (non-régression)", () => {
  test("les fixtures ont des CFA, la base sans Inserjeunes CFA n'en a aucun", async () => {
    expect(avec.cfa).toEqual(["0440403F", "0442000A", "6200001A"]);
    expect(await sans.db.sql("select uai from etablissements where famille = 'cfa'")).toEqual([]);
  });

  test("territoires : mêmes fichiers, mêmes synthèses par famille, totaux d'élèves et part du privé", () => {
    expect([...avec.sortie.territoires.keys()].sort()).toEqual([...sans.sortie.territoires.keys()].sort());
    for (const [cle, t] of avec.sortie.territoires) {
      const s = sans.sortie.territoires.get(cle)!;
      expect({ cle, t: sansInsertion(t) }).toEqual({ cle, t: sansInsertion(s) });
      expect(Object.keys(t.familles)).not.toContain("cfa");
    }
  });

  test("budgets : mêmes montants par élève et mêmes dénominateurs", () => {
    expect(Object.fromEntries(avec.sortie.budgets.collectivites)).toEqual(Object.fromEntries(sans.sortie.budgets.collectivites));
    expect(avec.sortie.budgets.france).toEqual(sans.sortie.budgets.france);
    for (const uai of avec.cfa) expect(avec.sortie.fiches.find((f) => f.uai === uai)!.budget).toEqual({ france: [] });
  });

  test("moyens H/E et E/S : mêmes valeurs", async () => {
    expect(Object.fromEntries(await calculerMoyens(avec.db))).toEqual(Object.fromEntries(await calculerMoyens(sans.db)));
  });

  test("voisins : mêmes listes, aucun CFA", async () => {
    const [va, vs] = [await calculerVoisins(avec.db), await calculerVoisins(sans.db)];
    expect(Object.fromEntries(va)).toEqual(Object.fromEntries(vs));
    for (const [uai, liste] of va) {
      expect(avec.cfa).not.toContain(uai);
      for (const v of liste ?? []) expect(avec.cfa).not.toContain(v.uai);
    }
  });

  test("indicateurs et répartitions : identiques, aucune clé cfa", async () => {
    const [ia, is] = [await calculerIndicateurs(avec.db), await calculerIndicateurs(sans.db)];
    for (const uai of avec.cfa) expect(ia.has(uai)).toBe(false);
    expect(Object.fromEntries(ia)).toEqual(Object.fromEntries(is));
    const [ra, rs] = [await calculerRepartitions(avec.db), await calculerRepartitions(sans.db)];
    for (const uai of avec.cfa) expect(ra.has(uai)).toBe(false);
    expect(Object.fromEntries(ra)).toEqual(Object.fromEntries(rs));
  });
});
