import { describe, expect, test } from "bun:test";
import { copyFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Db, ouvrir } from "../pipeline/src/db.ts";
import { connexion, executer, litteral } from "../pipeline/src/duck.ts";
import { cheminsFixtures, dbTest, FIGEES_TEST } from "./aide.ts";

const un = async (q: string) => (await (await dbTest()).sql(q))[0] as Record<string, unknown>;

/** Base des fixtures dont inserjeunes_agri porte en plus une ligne de public `libelle`. */
async function ouvrirAvecPublic(libelle: string): Promise<Db> {
  const dossier = await mkdtemp(join(tmpdir(), "obs-insertion-"));
  const chemins = await cheminsFixtures(dossier);
  const origine = join(dossier, "inserjeunes_agri_origine.parquet");
  await copyFile(chemins.inserjeunes_agri, origine);
  const duck = await connexion();
  await executer(duck, `create view origine as select * from read_parquet(${litteral(origine)});
    copy (select * from origine union all by name
      select 'cumul 2023-2024' as annee, '0440300A' as uai, ${litteral(libelle)} as dont_apprentis_eple, '10' as taux_poursuite_etudes)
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
});
