// Non-régression : les maisons familiales rurales (famille mfr) n'entrent dans aucun calcul du second degré
// (conception du lot insertion, « La famille mfr n'entre dans aucun de ces calculs »). On compare les fixtures avec
// une base identique dont RefEA est vide (donc sans aucune MFR) : tout ce qui n'est pas propre aux MFR doit être égal.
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
import { calculerIndicateurs } from "../pipeline/src/indicateurs.ts";
import { calculerMoyens } from "../pipeline/src/moyens.ts";
import { exporterTerritoires } from "../pipeline/src/territoires.ts";
import { cheminsFixtures, dbTest, FIGEES_TEST, FIXTURES, manifestTest } from "./aide.ts";

/** Base des fixtures dont RefEA est réduit à son en-tête : aucune maison familiale rurale. */
async function ouvrirSansRefea(): Promise<Db> {
  const dossier = await mkdtemp(join(tmpdir(), "obs-sans-refea-"));
  const chemins = await cheminsFixtures(dossier);
  const origine = join(dossier, "refea_origine.parquet");
  await copyFile(chemins.refea, origine);
  const duck = await connexion();
  await executer(duck, `copy (select * from read_parquet(${litteral(origine)}) where false) to ${litteral(chemins.refea)} (format parquet)`);
  duck.closeSync();
  return ouvrir(chemins, { figees: FIGEES_TEST });
}

interface Sortie { fiches: Fiche[]; budgets: Budgets; territoires: Map<string, DonneesTerritoire> }

/** Fiches, budgets et fichiers de territoire écrits pour une base. */
async function exporter(db: Db): Promise<Sortie> {
  const dossier = await mkdtemp(join(tmpdir(), "obs-mfr-exclusions-"));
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

/** Territoire sans ce qui est propre au lot insertion : les blocs `mfr` et `cfa` et le résumé `insertion` des listes. */
function sansInsertion(t: DonneesTerritoire): unknown {
  const { mfr: _mfr, cfa: _cfa, ...reste } = t;
  const familles = Object.fromEntries(Object.entries(reste.familles).map(([f, s]) => [
    f, { ...s, liste: s!.liste.map(({ insertion: _i, ...l }) => l) },
  ]));
  const enfants = reste.enfants.map(({ cfa: _c, ...e }) => e); // compte des CFA par enfant, propre au lot
  return { ...reste, enfants, familles };
}

let avec: { db: Db; sortie: Sortie; mfr: string[] };
let sans: { db: Db; sortie: Sortie };

beforeAll(async () => {
  const [dbAvec, dbSans] = await Promise.all([dbTest(), ouvrirSansRefea()]);
  const mfr = (await dbAvec.sql<{ uai: string }>("select uai from etablissements where famille = 'mfr' order by uai")).map((l) => l.uai);
  avec = { db: dbAvec, sortie: await exporter(dbAvec), mfr };
  sans = { db: dbSans, sortie: await exporter(dbSans) };
}, 240_000);

describe("MFR hors des calculs du second degré (non-régression)", () => {
  test("les fixtures ont des MFR, la base sans RefEA n'en a aucune", async () => {
    expect(avec.mfr).toEqual(["0440400C", "0440401D", "0440404G"]);
    expect(await sans.db.sql("select uai from etablissements where famille = 'mfr'")).toEqual([]);
  });

  test("territoires : mêmes fichiers, mêmes synthèses par famille, mêmes totaux (hors bloc mfr et résumé d'insertion)", () => {
    expect([...avec.sortie.territoires.keys()].sort()).toEqual([...sans.sortie.territoires.keys()].sort());
    for (const [cle, t] of avec.sortie.territoires) {
      const s = sans.sortie.territoires.get(cle)!;
      expect({ cle, familles: sansInsertion(t) }).toEqual({ cle, familles: sansInsertion(s) });
      expect(s.mfr).toBeUndefined();
    }
  });

  test("budgets : mêmes montants par élève et mêmes dénominateurs", () => {
    expect(Object.fromEntries(avec.sortie.budgets.collectivites)).toEqual(Object.fromEntries(sans.sortie.budgets.collectivites));
    expect(avec.sortie.budgets.france).toEqual(sans.sortie.budgets.france);
  });

  test("moyens H/E et E/S : mêmes valeurs", async () => {
    expect(Object.fromEntries(await calculerMoyens(avec.db))).toEqual(Object.fromEntries(await calculerMoyens(sans.db)));
  });

  test("voisins : aucune MFR, ni comme établissement ni comme voisin", async () => {
    const voisins = await calculerVoisins(avec.db);
    for (const [uai, liste] of voisins) {
      expect(avec.mfr).not.toContain(uai);
      for (const v of liste ?? []) expect(avec.mfr).not.toContain(v.uai);
    }
  });

  test("indicateurs : aucune MFR parmi les clés (choix : absentes, plutôt que « non disponible »)", async () => {
    const indicateurs = await calculerIndicateurs(avec.db);
    for (const uai of avec.mfr) expect(indicateurs.has(uai)).toBe(false);
  });
});
