import { describe, expect, test } from "bun:test";
import { copyFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Db, ouvrir } from "../pipeline/src/db.ts";
import { connexion, executer, litteral } from "../pipeline/src/duck.ts";
import { assemblerFiches } from "../pipeline/src/fiches.ts";
import { calculerInsertion, type InsertionEtab, resumeInsertion } from "../pipeline/src/insertion.ts";
import { cheminsFixtures, dbTest, FIGEES_TEST, manifestTest } from "./aide.ts";

const un = async (q: string) => (await (await dbTest()).sql(q))[0] as Record<string, unknown>;

/** Base des fixtures dont inserjeunes_agri porte en plus une ligne de public `libelle`. */
async function ouvrirAvecPublic(libelle: string | null): Promise<Db> {
  const dossier = await mkdtemp(join(tmpdir(), "obs-insertion-"));
  const chemins = await cheminsFixtures(dossier);
  const origine = join(dossier, "inserjeunes_agri_origine.parquet");
  await copyFile(chemins.inserjeunes_agri, origine);
  const duck = await connexion();
  await executer(duck, `create view origine as select * from read_parquet(${litteral(origine)});
    copy (select * from origine union all by name
      select 'cumul 2023-2024' as annee, '0440300A' as uai, ${libelle === null ? "null::varchar" : litteral(libelle)} as dont_apprentis_eple, '10' as taux_poursuite_etudes)
    to ${litteral(chemins.inserjeunes_agri)} (format parquet)`);
  duck.closeSync();
  return ouvrir(chemins, { figees: FIGEES_TEST });
}

describe("normalisation de l'insertion", () => {
  test("ligne lue, cumul et public codés", async () => {
    expect(await un("select * from insertion_lignes where uai = '0440006F' and public = 'apprentis'")).toMatchObject({
      source: "inserjeunes_pro", millesime: 2023, cumul: "2023-2024", poursuite: 20, emploi_6: 71, va_emploi_6: 6, emploi_24: null,
    });
  });

  test("variante agricole du libellé scolaire", async () => {
    const db = await ouvrirAvecPublic("dont élèves en voie pro sco agri");
    expect((await db.sql("select public, poursuite from insertion_lignes where uai = '0440300A' and poursuite = 10"))[0]).toEqual({
      public: "scolaires", poursuite: 10,
    });
  }, 60_000);

  test("valeur vide : null, jamais 0", async () => {
    expect(await un("select emploi_6, va_emploi_6, poursuite from insertion_lignes where uai = '0440103C'")).toEqual({
      emploi_6: null, va_emploi_6: null, poursuite: 45,
    });
  });

  test("libellé de public inconnu : échec qui le nomme", async () => {
    await expect(ouvrirAvecPublic("dont stagiaires")).rejects.toThrow(/public Inserjeunes inconnu : dont stagiaires/);
  }, 60_000);

  test("libellé de public vide : échec, jamais ignoré en silence", async () => {
    await expect(ouvrirAvecPublic(null)).rejects.toThrow(/public Inserjeunes inconnu : \(vide\)/);
  }, 60_000);
});

let insertions: ReturnType<typeof calculerInsertion> | undefined;
const insertionDe = async (uai: string) => ((await (insertions ??= dbTest().then(calculerInsertion))).get(uai) ?? []);

describe("bloc insertion", () => {
  test("lycée pro : trois publics, dernier cumul", async () => {
    const [i] = (await insertionDe("0440006F"))!;
    expect(i).toMatchObject({ source: "inserjeunes_pro", cumul: "2023-2024", millesime: 2023 });
    expect(i!.lignes.map((l) => l.public)).toEqual(["ensemble", "scolaires", "apprentis"]);
    expect(i!.lignes[2]!.taux).toMatchObject({ emploi6: 71, vaEmploi6: 6, emploi24: null });
    expect(i!.lignes[0]!.taux.parts).toEqual({ poursuite: 38, emploi6: 32, autres: 30 });
  });

  test("valeur secrète : null", async () => {
    expect((await insertionDe("0440103C"))![0]!.lignes[0]!.taux).toMatchObject({ poursuite: 45, emploi6: null, vaEmploi6: null });
  });

  test("absente du dernier cumul : bloc vide, pas l'ancienne valeur", async () => {
    expect(await insertionDe("0440401D")).toEqual([{ source: "inserjeunes_agri", cumul: "2023-2024", millesime: 2023, lignes: [] }]);
  });

  test("MFR et lycée agricole : source agricole", async () => {
    for (const [uai, emploi6] of [["0440400C", 58], ["0440300A", 62]] as const) {
      const [i] = (await insertionDe(uai))!;
      expect(i).toMatchObject({ source: "inserjeunes_agri", cumul: "2023-2024" });
      expect(i!.lignes[0]!.taux.emploi6).toBe(emploi6);
    }
  });

  test("CFA : ligne apprentis dans insertion_lignes, jeu sans colonne dont_apprentis_eple", async () => {
    expect(await un("select source, public, millesime, poursuite, emploi_6 from insertion_lignes where uai = '0440006F' and source = 'inserjeunes_cfa' and millesime = 2023")).toEqual({
      source: "inserjeunes_cfa", public: "apprentis", millesime: 2023, poursuite: 12, emploi_6: 72,
    });
  });

  test("lycée et CFA : deux blocs, pro puis apprentissage", async () => {
    const i = (await insertionDe("0440006F"))!;
    expect(i.map((b) => b.source)).toEqual(["inserjeunes_pro", "inserjeunes_cfa"]);
    expect(i[1]!.lignes.map((l) => l.public)).toEqual(["apprentis"]);
    expect(i[1]!.lignes[0]!.taux).toMatchObject({ emploi6: 72, vaEmploi6: 4 });
  });

  test("résumé d'un CFA seul : ligne apprentis ; avec pro : ligne ensemble de pro", () => {
    const taux = { poursuite: 12, emploi6: 72, vaEmploi6: 4, emploi12: null, emploi18: null, emploi24: null, parts: { poursuite: null, emploi6: null, autres: null } };
    const cfa: InsertionEtab = { source: "inserjeunes_cfa", cumul: "cumul 2023-2024", millesime: 2023, lignes: [{ public: "apprentis", taux }] };
    expect(resumeInsertion([cfa])).toEqual({ source: "inserjeunes_cfa", cumul: "cumul 2023-2024", poursuite: 12, emploi6: 72, vaEmploi6: 4 });
    const pro: InsertionEtab = { source: "inserjeunes_pro", cumul: "cumul 2023-2024", millesime: 2023, lignes: [{ public: "ensemble", taux: { ...taux, poursuite: 38 } }] };
    expect(resumeInsertion([pro, cfa])).toMatchObject({ source: "inserjeunes_pro", poursuite: 38 });
    expect(resumeInsertion([{ ...cfa, lignes: [] }])).toBeNull();
  });

  test("sans donnée : tableau vide", async () => {
    expect(await insertionDe("0440001A")).toEqual([]);
  });

  test("UAI sans fiche : comptée comme ignorée", async () => {
    expect(await (await dbTest()).sql("select source, n from insertion_ignores order by source")).toEqual([
      { source: "inserjeunes_agri", n: 1 }, { source: "inserjeunes_cfa", n: 1 }, { source: "inserjeunes_pro", n: 1 },
    ]);
    expect(await insertionDe("0449999Z")).toEqual([]);
  });

  test("résumé : ligne ensemble", async () => {
    expect(resumeInsertion((await insertionDe("0440006F"))!)).toEqual({
      source: "inserjeunes_pro", cumul: "2023-2024", poursuite: 38, emploi6: 52, vaEmploi6: 3,
    });
    expect(resumeInsertion([])).toBeNull();
    expect(resumeInsertion((await insertionDe("0440401D"))!)).toBeNull();
  });

  test("sources citées par la fiche", async () => {
    const dossier = await mkdtemp(join(tmpdir(), "obs-insertion-src-"));
    const fiches = await assemblerFiches(await dbTest(), manifestTest(dossier), {}, new Date("2026-11-23T02:17:00Z"));
    const f = fiches.find((x) => x.uai === "0440006F")!;
    expect(f.insertion.map((i) => i.source)).toEqual(["inserjeunes_pro", "inserjeunes_cfa"]);
    expect(f.sources.find((s) => s.id === "inserjeunes_pro")).toMatchObject({ id: "inserjeunes_pro", rentree: 2023 });
    expect(f.sources.some((s) => s.id === "inserjeunes_agri")).toBe(false);
    expect(fiches.find((x) => x.uai === "0440001A")!.insertion).toEqual([]);
  });
});
