import { describe, expect, test } from "bun:test";
import { copyFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Db, ouvrir } from "../pipeline/src/db.ts";
import { connexion, executer, litteral } from "../pipeline/src/duck.ts";
import { cheminsFixtures, dbTest, FIGEES_TEST } from "./aide.ts";

const un = async (q: string) => (await (await dbTest()).sql(q))[0] as Record<string, unknown>;

/** Base des fixtures dont moyens_prive porte en plus une ligne de niveau `libelle`. */
async function ouvrirAvecNiveau(libelle: string): Promise<Db> {
  const dossier = await mkdtemp(join(tmpdir(), "obs-moyens-"));
  const chemins = await cheminsFixtures(dossier);
  const origine = join(dossier, "moyens_prive_origine.parquet");
  await copyFile(chemins.moyens_prive, origine);
  const duck = await connexion();
  await executer(duck, `copy (
    select * from read_parquet(${litteral(origine)})
    union all by name
    select '2025-01-01' as annee, '0440002B' as uai, ${litteral(libelle)} as niveau, '1' as h_e, '1' as e_s
  ) to ${litteral(chemins.moyens_prive)} (format parquet)`);
  duck.closeSync();
  return ouvrir(chemins, { figees: FIGEES_TEST });
}

describe("normalisation des moyens", () => {
  test("ligne d'établissement lue et codée", async () => {
    expect(await un("select * from moyens where uai = '0440001A' and niveau = 'segpa' and rentree = 2025")).toMatchObject({
      source: "moyens_public", secteur: "public", heures: 130, eleves: 60, h_e: 2.17, eleves_ponderes: 1560,
      heures_structures: 130, e_s: 12, statut_h_e: "ok", statut_e_s: "ok",
    });
  });

  test("ns : null et non significatif", async () => {
    expect(await un("select heures, h_e, e_s, statut_h_e, statut_e_s from moyens where uai = '0440006F' and niveau = 'lp'")).toEqual({
      heures: null, h_e: null, e_s: null, statut_h_e: "non_significatif", statut_e_s: "non_significatif",
    });
  });

  test("valeur vide : null et non publié, jamais 0", async () => {
    expect(await un("select h_e, statut_h_e from moyens where uai = '0350003C'")).toEqual({ h_e: null, statut_h_e: "non_publie" });
  });

  test("lignes Total exclues des mesures, gardées pour le contrôle", async () => {
    expect(await un("select count(*)::int as n from moyens_lignes where uai like 'Total%'")).toEqual({ n: 0 });
    expect(await (await dbTest()).sql("select secteur, rentree, dep_libelle, h_e, e_s from moyens_totaux_depp order by secteur")).toEqual([
      { secteur: "prive_sous_contrat", rentree: 2025, dep_libelle: "LOIRE-ATLANTIQUE", h_e: 1.2, e_s: 24.33 },
      { secteur: "public", rentree: 2025, dep_libelle: "LOIRE-ATLANTIQUE", h_e: 1.44, e_s: 21.85 },
    ]);
  });

  test("UAI sans fiche : dans moyens_lignes, pas dans moyens", async () => {
    expect(await un("select count(*)::int as n from moyens where uai = '0449999X'")).toEqual({ n: 0 });
    expect(await un("select count(*)::int as n from moyens_lignes where uai = '0449999X'")).toEqual({ n: 1 });
  });

  test("libellé de niveau inconnu : échec qui le nomme", async () => {
    await expect(ouvrirAvecNiveau("ULIS")).rejects.toThrow(/niveau de formation inconnu : ULIS/);
  }, 60_000);
});
