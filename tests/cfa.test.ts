// Famille cfa : centres de formation d'apprentis du dernier cumul d'Inserjeunes CFA sans fiche Annuaire ni fiche mfr.
// Identité RefEA si l'UAI y figure, sinon Inserjeunes seul (département et académie déduits de l'UAI).
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { estCfa, estMfr, estSecondDegre, FAMILLES, FAMILLES_PLURIEL, horsCalculs, LIBELLES } from "@obs/shared/libelles";
import type { Fiche, InsertionEtab } from "@obs/shared/types";
import { assemblerFiches, sourcesUtilisees } from "../pipeline/src/fiches.ts";
import type { Registre } from "../pipeline/src/registre.ts";
import { ouvrir } from "../pipeline/src/db.ts";
import { connexion, executer, litteral } from "../pipeline/src/duck.ts";
import { cheminsFixtures, dbAvecRegistre, dbTest, FIGEES_TEST, identiteCfaTest, manifestTest } from "./aide.ts";

let fiches: Fiche[];
const fiche = (uai: string) => fiches.find((f) => f.uai === uai);
const ids = (uai: string) => fiche(uai)!.sources.map((s) => s.id);

beforeAll(async () => {
  fiches = await assemblerFiches(await dbTest(), manifestTest(await mkdtemp(join(tmpdir(), "obs-cfa-"))), {}, new Date("2026-11-23T02:17:00Z"));
}, 60_000);

describe("famille cfa", () => {
  test("libellés, helpers", () => {
    expect(FAMILLES.cfa).toBe("Centre de formation d'apprentis");
    expect(FAMILLES_PLURIEL.cfa).toBe("Centres de formation d'apprentis");
    expect(LIBELLES.cfaCompte(1)).toBe("1 centre de formation d'apprentis");
    expect(LIBELLES.cfaCompte(3)).toBe("3 centres de formation d'apprentis");
    expect(LIBELLES.disparu("2026-01-05", "cfa")).toBe("Cet établissement n'apparaît plus dans Inserjeunes depuis le 05/01/2026.");
    expect(estCfa("cfa")).toBe(true);
    expect(estCfa("mfr")).toBe(false);
    expect(estSecondDegre("cfa")).toBe(false);
    expect(estMfr("cfa")).toBe(false);
    expect(horsCalculs("cfa")).toBe(true);
    expect(horsCalculs("mfr")).toBe(true);
    expect(horsCalculs("college")).toBe(false);
    expect(horsCalculs("primaire")).toBe(false);
  });

  test("dep_de_uai : département d'après les trois premiers caractères de l'UAI", async () => {
    const cas = ["0442000A", "6200001A", "7200001A", "9740001A", "9770001A", "9780001A"];
    const r = await (await dbTest()).sql<{ d: string }>(
      `select dep_de_uai(u) as d from (values ${cas.map((u, i) => `(${i}, '${u}')`).join(", ")}) t(i, u) order by i`,
    );
    expect(r.map((x) => x.d)).toEqual(["44", "2A", "2B", "974", "971", "971"]);
  });

  test("CFA sans RefEA : nom d'Inserjeunes, département et académie de l'UAI, rien d'inventé", () => {
    expect(fiche("0442000A")).toMatchObject({
      famille: "cfa", nom: "CFA Exemple de Loire-Atlantique", secteur: null, contrat: null, tutelle: null,
      commune: null, codeCommune: null, adresse: null, codePostal: null, lat: null, lon: null,
      dep: "44", depLibelle: "Loire-Atlantique", aca: "17", acaLibelle: "Nantes", disparuLe: null,
    });
    expect("mfr" in fiche("0442000A")!).toBe(false);
    expect(ids("0442000A")).toContain("inserjeunes_cfa");
    expect(ids("0442000A")).not.toContain("annuaire");
    expect(ids("0442000A")).not.toContain("refea");
    // aucun indicateur ni répartition
    expect(fiche("0442000A")!.indicateurs).toEqual([]);
    expect(fiche("0442000A")!.repartitions).toEqual([]);
    expect(fiche("0442000A")!.budget).toEqual({ france: [] });
  });

  test("CFA de RefEA (nature « CFA ») : commune, adresse et tutelle de RefEA, source refea", () => {
    expect(fiche("0440403F")).toMatchObject({
      famille: "cfa", nom: "CFA agricole", secteur: null, tutelle: "agriculture",
      commune: "Nantes", codeCommune: "44109", adresse: "3 rue des Champs", codePostal: "44109", dep: "44", aca: "17",
    });
    // réseau et publics : propres aux MFR
    expect("mfr" in fiche("0440403F")!).toBe(false);
    expect(ids("0440403F")).toContain("refea");
    expect(ids("0440403F")).not.toContain("annuaire");
  });

  test("Corse : département 2A, bloc d'insertion aux taux non publiés (null)", () => {
    const f = fiche("6200001A")!;
    expect(f).toMatchObject({ famille: "cfa", dep: "2A", depLibelle: "Corse-du-Sud", aca: "27", acaLibelle: "Corse" });
    expect(f.insertion.map((i) => i.source)).toEqual(["inserjeunes_cfa"]);
    const taux = f.insertion[0]!.lignes[0]!.taux;
    expect([taux.poursuite, taux.emploi6, taux.vaEmploi6, taux.parts.emploi6]).toEqual([null, null, null, null]);
  });

  test("lycée et MFR présents dans Inserjeunes CFA : famille et identité inchangées, aucun doublon", async () => {
    expect(fiche("0440006F")).toMatchObject({ famille: "lpo", secteur: "public", tutelle: "education" });
    expect(fiche("0440400C")).toMatchObject({ famille: "mfr", nom: "Maison Familiale Rurale de Saint-Aubin" });
    expect(await (await dbTest()).sql("select uai, count(*) as n from etablissements group by uai having count(*) > 1")).toEqual([]);
  });

  test("Pacifique : pas de fiche ; absent du dernier cumul : pas de fiche active", async () => {
    expect(fiche("9880001A")).toBeUndefined();
    expect(fiche("9740001A")).toBeUndefined();
    expect(await (await dbTest()).sql("select uai from etablissements where famille = 'cfa' order by uai")).toEqual([
      { uai: "0440403F" }, { uai: "0442000A" }, { uai: "6200001A" },
    ]);
  });

  test("source d'identité d'un CFA : refea ou inserjeunes_cfa, jamais annuaire", async () => {
    const manifest = manifestTest(await mkdtemp(join(tmpdir(), "obs-cfa-")));
    const sans = sourcesUtilisees(manifest, [], [], null, [], null, { cfa: "inserjeunes_cfa" }).map((s) => s.id);
    expect(sans).toEqual(["inserjeunes_cfa"]);
    const avec = sourcesUtilisees(manifest, [], [], null, [], null, { cfa: "refea" }).map((s) => s.id);
    expect(avec).toEqual(["refea"]);
  });

  test("bloc d'insertion sans ligne : la source n'est pas citée avec un cumul qu'il ne montre pas", async () => {
    const manifest = manifestTest(await mkdtemp(join(tmpdir(), "obs-cfa-")));
    const vide: InsertionEtab = { source: "inserjeunes_cfa", cumul: "cumul 2023-2024", millesime: 2023, lignes: [] };
    const [s] = sourcesUtilisees(manifest, [], [], null, [], null, { cfa: "inserjeunes_cfa", insertion: [vide] });
    expect(s!.id).toBe("inserjeunes_cfa");
    expect(s!.rentree).toBeNull();
  });

  test("CFA du registre absent du dernier cumul : page conservée, identité Inserjeunes", async () => {
    const REGISTRE_CFA: Registre = { "9740001A": { premiere: "2025-01-01", identite: identiteCfaTest() } };
    const toutes = await assemblerFiches(await dbAvecRegistre(REGISTRE_CFA), manifestTest(await mkdtemp(join(tmpdir(), "obs-cfa-"))), REGISTRE_CFA, new Date("2026-11-23T02:17:00Z"));
    const f = toutes.find((x) => x.uai === "9740001A")!;
    expect(f).toMatchObject({ famille: "cfa", disparuLe: "2026-11-23", commune: null, secteur: null, tutelle: null, dep: "974" });
    expect(f.sources.map((s) => s.id)).not.toContain("annuaire");
    expect(f.sources.map((s) => s.id)).not.toContain("refea");
    expect(f.sources.map((s) => s.id)).toContain("inserjeunes_cfa");
  }, 60_000);
});

describe("garde-fous des identités CFA", () => {
  test("sans nom, sans département connu : pas de fiche ; nature RefEA nulle : le CFA reste", async () => {
    const dossier = await mkdtemp(join(tmpdir(), "obs-cfa-garde-"));
    const chemins = await cheminsFixtures(dossier);
    const duck = await connexion();
    const reecrire = async (id: "inserjeunes_cfa" | "refea", ajout: string) => {
      const f = chemins[id];
      await executer(duck, `copy (${ajout}) to ${litteral(`${f}.tmp`)} (format parquet)`);
      await rename(`${f}.tmp`, f);
    };
    const ij = litteral(chemins.inserjeunes_cfa);
    const base = `select * from read_parquet(${ij})`;
    const modele = `select * from read_parquet(${ij}) where uai = '0442000A' and annee like 'cumul 2023%'`;
    await reecrire(
      "inserjeunes_cfa",
      `${base} union all ${modele.replace("select *", "select * replace ('0442002C' as uai, '' as libelle)")}`
        + ` union all ${modele.replace("select *", "select * replace ('9990001A' as uai, 'CFA sans département' as libelle)")}`
        + ` union all ${modele.replace("select *", "select * replace ('0442003D' as uai, '' as libelle)")}`,
    );
    const rf = litteral(chemins.refea);
    await reecrire(
      "refea",
      `select * from read_parquet(${rf}) union all select * replace ('0442003D' as uai_code_educnationale, null as uai_nature, 'CFA SANS NATURE' as uai_libelle_communication, '3 rue des Champs' as adressegeographique_ligne4) from read_parquet(${rf}) where uai_code_educnationale = '0440403F'`,
    );
    duck.closeSync();
    const db = await ouvrir(chemins, { figees: FIGEES_TEST });
    const cfa = await db.sql<{ uai: string; nom: string }>("select uai, nom from etablissements where famille = 'cfa' order by uai");
    expect(cfa.map((c) => c.uai)).toEqual(["0440403F", "0442000A", "0442003D", "6200001A"]);
    expect(cfa.find((c) => c.uai === "0442003D")!.nom).toBe("CFA SANS NATURE");
    expect(cfa.every((c) => c.nom)).toBe(true);
  }, 60_000);
});
