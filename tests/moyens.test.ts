import { describe, expect, test } from "bun:test";
import { copyFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Db, ouvrir } from "../pipeline/src/db.ts";
import { calculerMoyens, controlerTotaux, ecartsTotaux, moyensTerritoire } from "../pipeline/src/moyens.ts";
import { connexion, executer, litteral } from "../pipeline/src/duck.ts";
import { cheminsFixtures, dbTest, FIGEES_TEST } from "./aide.ts";

const un = async (q: string) => (await (await dbTest()).sql(q))[0] as Record<string, unknown>;

/** Base des fixtures dont le jeu moyens_prive est réécrit par `requete` (qui lit la table `origine`). */
async function ouvrirAvecPrive(requete: string): Promise<Db> {
  const dossier = await mkdtemp(join(tmpdir(), "obs-moyens-"));
  const chemins = await cheminsFixtures(dossier);
  const origine = join(dossier, "moyens_prive_origine.parquet");
  await copyFile(chemins.moyens_prive, origine);
  const duck = await connexion();
  await executer(duck, `create view origine as select * from read_parquet(${litteral(origine)});
    copy (${requete}) to ${litteral(chemins.moyens_prive)} (format parquet)`);
  duck.closeSync();
  return ouvrir(chemins, { figees: FIGEES_TEST });
}

/** Base des fixtures dont moyens_prive porte en plus une ligne de niveau `libelle`. */
const ouvrirAvecNiveau = (libelle: string): Promise<Db> =>
  ouvrirAvecPrive(`select * from origine union all by name
    select '2025-01-01' as annee, '0440002B' as uai, ${litteral(libelle)} as niveau, '1' as h_e, '1' as e_s`);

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

describe("moyennes Σ / Σ", () => {
  const somme = (niveau: string, secteur: string, nv: string, territoire: string | null) =>
    un(`select heures, eleves, n_h_e from sommes_moyens where niveau_formation = '${niveau}' and secteur = '${secteur}' and niveau = '${nv}'
      ${territoire ? `and territoire = '${territoire}'` : ""} and rentree = 2025`);

  test("département, collège public : Σ heures / Σ élèves, sans l'UAI sans fiche ni la ligne vide", async () => {
    expect(await somme("college", "public", "departement", "44")).toEqual({ heures: 990, eleves: 760, n_h_e: 3 });
  });

  test("France, collège public", async () => {
    expect(await somme("college", "public", "france", "FR")).toEqual({ heures: 1390, eleves: 1160, n_h_e: 4 });
  });

  test("ns exclu : lycée pro du département = le seul 0440103C", async () => {
    expect(await somme("lp", "public", "departement", "44")).toEqual({ heures: 500, eleves: 250, n_h_e: 1 });
  });
});

describe("bloc de la fiche", () => {
  const moyens = async () => calculerMoyens(await dbTest());

  test("collège avec SEGPA : deux niveaux, dans l'ordre", async () => {
    const m = (await moyens()).get("0440001A")!;
    expect(m.source).toBe("moyens_public");
    expect(m.rentree).toBe(2025);
    expect(m.niveaux.map((n) => n.niveau)).toEqual(["college", "segpa"]);
    const he = m.niveaux[0]!.valeurs[0]!;
    expect(he).toMatchObject({ code: "h_e", valeur: 1.2, statut: "ok" });
    expect(he.comparaisons.map((c) => c.niveau)).toEqual(["departement", "academie", "france"]);
    const dep = he.comparaisons.find((c) => c.niveau === "departement")!;
    expect(dep.public).toBeCloseTo(990 / 760, 10);
    expect(dep.n).toEqual({ public: 3, prive: 2 });
    expect(dep.prive).toBeCloseTo(600 / 500, 10);
  });

  test("E/S : Σ élèves pondérés / Σ heures de structure", async () => {
    const es = (await moyens()).get("0440001A")!.niveaux[0]!.valeurs[1]!;
    expect(es.code).toBe("e_s");
    expect(es.comparaisons.find((c) => c.niveau === "departement")!.public).toBeCloseTo((12000 + 7200 + 1800) / (600 + 300 + 90), 10);
  });

  test("LPO : lgt, lp, sts", async () => {
    expect((await moyens()).get("0440103C")!.niveaux.map((n) => n.niveau)).toEqual(["lgt", "lp", "sts"]);
  });

  test("privé : source moyens_prive", async () => {
    expect((await moyens()).get("0440002B")!.source).toBe("moyens_prive");
  });

  test("absent de la dernière rentrée : null, même avec une rentrée plus ancienne", async () => {
    expect((await moyens()).get("0350002B")).toBeNull();
  });

  test("dénominateur nul : valeur non publiée", async () => {
    expect((await moyens()).get("0350003C")!.niveaux[0]!.valeurs[0]).toMatchObject({ valeur: null, statut: "non_publie" });
  });

  test("école : pas d'entrée", async () => {
    expect((await moyens()).has("0440104D")).toBe(false);
  });
});

describe("contrôle des totaux", () => {
  const t = (h_e: number, e_s: number) => ({ secteur: "public" as const, rentree: 2025, dep_libelle: "LOIRE-ATLANTIQUE", h_e, e_s });

  test("fixtures : aucun écart", async () => {
    expect(await controlerTotaux(await dbTest())).toEqual([]);
  });

  test("écart au-delà du seuil H/E signalé", () => {
    expect(ecartsTotaux([t(1.5, 21.85)], [t(1.44, 21.85)])).toEqual([
      { secteur: "public", rentree: 2025, departement: "LOIRE-ATLANTIQUE", code: "h_e", publie: 1.5, calcule: 1.44 },
    ]);
  });

  test("écart sous le seuil : rien", () => {
    expect(ecartsTotaux([t(1.47, 22.3)], [t(1.44, 21.85)])).toEqual([]);
  });

  test("total publié sans calcul correspondant : ignoré", () => {
    expect(ecartsTotaux([t(1.5, 20)], [{ ...t(1.0, 20), dep_libelle: "AIN" }])).toEqual([]);
  });
});

describe("moyennes de territoire", () => {
  const ligne = async (niveau: "departement" | "academie" | "region" | "france", code: string) =>
    (await moyensTerritoire(await dbTest()))(niveau, code)!.lignes.find((x) => x.niveau === "college" && x.code === "h_e")!;

  test("département 44, collège public et privé, référence France", async () => {
    const l = await ligne("departement", "44");
    expect(l.public).toBeCloseTo(990 / 760, 10);
    expect(l.prive).toBeCloseTo(600 / 500, 10);
    expect(l.n).toEqual({ public: 3, prive: 2 });
    expect(l.france!.public).toBeCloseTo(1390 / 1160, 10);
  });

  test("région Bretagne : sommes de ses départements, pas moyenne de moyennes", async () => {
    expect((await ligne("region", "53")).public).toBeCloseTo(400 / 400, 10);
  });

  test("région Pays de la Loire : Σ / Σ du seul département 44", async () => {
    expect((await ligne("region", "52")).public).toBeCloseTo(990 / 760, 10);
  });

  test("France : pas de référence France ; ordre des niveaux puis h_e avant e_s", async () => {
    const m = (await moyensTerritoire(await dbTest()))("france", "FR")!;
    expect(m.rentree).toBe(2025);
    expect(m.lignes.every((l) => l.france === undefined)).toBe(true);
    expect(m.lignes.slice(0, 4).map((l) => `${l.niveau}.${l.code}`)).toEqual(["college.h_e", "college.e_s", "segpa.h_e", "segpa.e_s"]);
  });

  test("territoire sans ligne : null", async () => {
    expect((await moyensTerritoire(await dbTest()))("departement", "75")).toBeNull();
  });
});

describe("rentrée par secteur sur les territoires", () => {
  test("privé publié une rentrée plus tôt que le public : moyennes privées de sa dernière rentrée, rentrée dite", async () => {
    const db = await ouvrirAvecPrive("select * replace ('2024-01-01' as annee) from origine");
    const m = (await moyensTerritoire(db))("departement", "44")!;
    expect(m.rentree).toBe(2025);
    expect(m.rentreePrive).toBe(2024);
    const l = m.lignes.find((x) => x.niveau === "college" && x.code === "h_e")!;
    expect(l.public).toBeCloseTo(990 / 760, 10);
    expect(l.prive).toBeCloseTo(600 / 500, 10);
    expect(l.france!.prive).toBeCloseTo(600 / 500, 10);
    db.fermer();
  }, 60_000);

  test("même rentrée : pas de rentrée privée distincte", async () => {
    expect((await moyensTerritoire(await dbTest()))("departement", "44")!.rentreePrive).toBeUndefined();
  });

  test("nombre d'établissements de la référence France", async () => {
    const l = (await moyensTerritoire(await dbTest()))("departement", "44")!.lignes.find((x) => x.niveau === "college" && x.code === "h_e")!;
    expect(l.france!.n).toEqual({ public: 4, prive: 2 });
  });
});
