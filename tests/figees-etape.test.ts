import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrir } from "../pipeline/src/db.ts";
import { etapeFigees } from "../pipeline/src/figees/etape.ts";
import { SOURCES } from "../pipeline/src/sources.ts";
import { cheminsFixtures, dbTest } from "./aide.ts";

describe("source amiante de la Ville de Marseille", () => {
  test("fichier CSV servi par data.gouv.fr, référentiel, colonnes lues par l'étape", () => {
    const s = SOURCES.marseille_dta;
    expect(s.api).toBe("fichier");
    // Copie servie par data.gouv.fr : datasud.fr refuse les serveurs de GitHub Actions (publication du 2026-12-01)
    expect(s.url).toBe("https://tabular-api.data.gouv.fr/api/resources/e9c9863e-2e3e-4c92-93ef-e45cc8316e1d/data/csv/");
    expect(s.producteur).toBe("Ville de Marseille");
    expect(s.referentiel).toBe(true);
    expect(s.colonnesRequises).toEqual(["ETAB_CODE_UAI", "ETAB_BATIMENT", "DTA_ANNEE", "DTA_URL"]);
  });
});

describe("étape des données figées", () => {
  test("travaux du dernier relevé seulement", async () => {
    const db = await dbTest();
    const t = await db.sql<{ id_ville: string; annee: number; montant: number | null }>(
      "select id_ville, annee, montant from fg_carte_travaux where id_ville = 'ELEM_JULES_FERRY' order by annee");
    expect(t).toEqual([{ id_ville: "ELEM_JULES_FERRY", annee: 2023, montant: 2211 }, { id_ville: "ELEM_JULES_FERRY", annee: 2025, montant: null }]);
  });

  test("rattachements, plan et audit typés", async () => {
    const db = await dbTest();
    const [e] = await db.sql<{ uai: string; verifie: boolean }>("select uai, verifie from fg_carte_ecoles where id_ville = 'MAT_JULES_FERRY'");
    expect(e).toEqual({ uai: "0440201A", verifie: true });
    const [p] = await db.sql<{ vague: number; spem: boolean; montant_spem: number }>("select vague, spem, montant_spem from fg_carte_plan where id_ville = 'ELEM_JULES_FERRY'");
    expect(p).toEqual({ vague: 2, spem: true, montant_spem: 9000000 });
    const [n] = await db.sql<{ note: number }>("select note from fg_audit_postes where equipement = '9001' and code = '05B'");
    expect(n!.note).toBeCloseTo(2.9);
    const [s] = await db.sql<{ statut: string; verifie: boolean }>("select statut, verifie from fg_audit_sites where equipement = '9002'");
    expect(s).toEqual({ statut: "indisponible", verifie: true });
  });

  test("amiante : UAI en majuscules, année en entier", async () => {
    const db = await dbTest();
    const a = await db.sql<{ uai: string; batiment: string | null; annee: number }>("select uai, batiment, annee from amiante where uai = '0440108H' order by annee desc");
    expect(a).toEqual([{ uai: "0440108H", batiment: null, annee: 2024 }, { uai: "0440108H", batiment: "Préfabriqué", annee: 2021 }]);
  });

  test("dossier figé absent : tables vides, pas d'erreur", async () => {
    const chemins = await cheminsFixtures(mkdtempSync(join(tmpdir(), "sources-")));
    const db = await ouvrir(chemins, { etapes: [etapeFigees(mkdtempSync(join(tmpdir(), "vide-")))] });
    for (const t of ["fg_carte_ecoles", "fg_carte_plan", "fg_carte_travaux", "fg_audit_sites", "fg_audit_postes"]) {
      expect(await db.sql(`select * from ${t}`)).toEqual([]);
    }
    db.fermer();
  });
});
