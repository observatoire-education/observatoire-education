import { describe, expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { estMfr, estSecondDegre } from "@obs/shared/libelles";
import { assemblerFiches, sourcesUtilisees } from "../pipeline/src/fiches.ts";
import { dbTest, manifestTest } from "./aide.ts";

const un = async (q: string) => (await (await dbTest()).sql(q))[0] as Record<string, unknown>;

describe("famille mfr et tutelle", () => {
  test("MFR : fiche, nom d'Inserjeunes, commune du COG, publics", async () => {
    expect(await un("select famille, secteur, contrat, tutelle, nom, commune, code_postal, dep, aca, lat, lon from etablissements where uai = '0440400C'")).toEqual({
      famille: "mfr", secteur: "prive_sous_contrat", contrat: "SOUS CONTRAT ETABLISSEMENT AGRICOLE", tutelle: "agriculture",
      nom: "Maison Familiale Rurale de Saint-Aubin", commune: "Saint-Aubin", code_postal: "44150", dep: "44", aca: "17", lat: 47.25, lon: -1.6,
    });
    expect(await un("select * from mfr_details where uai = '0440400C'")).toEqual({ uai: "0440400C", reseau: "UNMFREO", eleves: true, apprentis: true, adultes: false });
  });

  test("IREO dans la famille mfr", async () => {
    expect(await un("select famille, nom from etablissements where uai = '0440401D'")).toEqual({ famille: "mfr", nom: "IREO des Marais" });
  });

  test("fermée ou hors nature : pas de fiche mfr", async () => {
    // 0440403F (nature CFA de RefEA) a une fiche cfa, car il figure dans Inserjeunes CFA (voir cfa.test.ts)
    expect(await (await dbTest()).sql("select uai, famille from etablissements where uai in ('0440402E', '0440403F')")).toEqual([{ uai: "0440403F", famille: "cfa" }]);
  });

  test("commune hors COG, sans coordonnées : nom de RefEA, pas de carte", async () => {
    expect(await un("select commune, lat, lon, nom from etablissements where uai = '0440404G'")).toEqual({ commune: "LA COMMUNE INCONNUE", lat: null, lon: null, nom: "MFR LA COMMUNE INCONNUE" });
  });

  test("UAI dans l'Annuaire et dans RefEA : une ligne, celle de l'Annuaire, tutelle agriculture", async () => {
    expect(await (await dbTest()).sql("select famille, tutelle from etablissements where uai = '0440300A'")).toEqual([{ famille: "lpo", tutelle: "agriculture" }]);
  });

  test("lycée privé sous contrat agricole : tutelle agriculture ; collège : education", async () => {
    expect(await (await dbTest()).sql("select uai, tutelle from fiches_etab where uai in ('0440301B', '0440001A') order by uai")).toEqual([
      { uai: "0440001A", tutelle: "education" },
      { uai: "0440301B", tutelle: "agriculture" },
    ]);
  });

  test("MFR fermée (fiche historique) : source d'identité des fermés, ni Annuaire ni RefEA", async () => {
    const manifest = manifestTest(await mkdtemp(join(tmpdir(), "obs-mfr-")));
    const ids = sourcesUtilisees(manifest, [], [], null, [], null, { historique: true, mfr: true }).map((s) => s.id);
    expect(ids).toContain("fermes");
    expect(ids).not.toContain("annuaire");
    expect(ids).not.toContain("refea");
  });

  test("identité de fiche : tutelle et mfr", async () => {
    // mfr n'est pas une famille du second degré : les calculs du second degré l'ignorent
    expect(estMfr("mfr")).toBe(true);
    expect(estSecondDegre("mfr")).toBe(false);
    const manifest = manifestTest(await mkdtemp(join(tmpdir(), "obs-mfr-")));
    const fiches = await assemblerFiches(await dbTest(), manifest, {}, new Date("2026-11-23T02:17:00Z"));
    const fiche = (uai: string) => fiches.find((f) => f.uai === uai)!;
    expect(fiche("0440400C")).toMatchObject({
      famille: "mfr", tutelle: "agriculture",
      mfr: { reseau: "UNMFREO", publics: { eleves: true, apprentis: true, adultes: false } },
    });
    // aucun indicateur ni répartition pour une MFR
    expect(fiche("0440400C").indicateurs).toEqual([]);
    expect(fiche("0440400C").repartitions).toEqual([]);
    // l'identité d'une MFR vient de RefEA, pas de l'Annuaire
    const ids = fiche("0440400C").sources.map((x) => x.id);
    expect(ids).toContain("refea");
    expect(ids).not.toContain("annuaire");
    expect(fiche("0440006F").sources.map((x) => x.id)).toContain("annuaire");
    expect(fiche("0440006F").sources.map((x) => x.id)).not.toContain("refea");
    expect(fiche("0440006F").tutelle).toBe("education");
    expect("mfr" in fiche("0440006F")).toBe(false);
  }, 60_000);
});
