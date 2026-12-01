import { describe, expect, test } from "bun:test";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DepotLocal } from "../pipeline/src/depot.ts";
import { lireReferencesVille } from "../pipeline/src/figees/rattachement.ts";
import { FICHIERS_CARTE, releverCarte } from "../scripts/figees/releve-marseille-carte.ts";
import { lireProvenance } from "../pipeline/src/figees/provenance.ts";

const F = join(import.meta.dir, "fixtures", "figees-bruts");

/** Dossier déposé : le vrai extrait pour le fichier principal, des CSV factices pour les quatre autres. */
function depot(): string {
  const d = mkdtempSync(join(tmpdir(), "depose-"));
  for (const nom of FICHIERS_CARTE) {
    if (nom === "base_10_09_26.csv") copyFileSync(join(F, "base_extrait.csv"), join(d, nom));
    else writeFileSync(join(d, nom), `Nom école,Type école\n${nom},École maternelle\n`);
  }
  return d;
}

async function lancer(depose: string, sortie: string, archives: string, date = "2026-12-01") {
  const refs = await lireReferencesVille(join(F, "ecoles_elementaires_2024.csv"), join(F, "ecoles_maternelles_2024.csv"));
  return releverCarte({ depose, date, sortie, depot: new DepotLocal(archives), referencesVille: refs });
}

const lire = (d: string, ...p: string[]) => readFileSync(join(d, ...p), "utf8");

describe("relevé de la carte des écoles", () => {
  test("tables pivot écrites, fichiers bruts archivés sous le préfixe de la date, empreintes notées", async () => {
    const sortie = mkdtempSync(join(tmpdir(), "sortie-"));
    const archives = mkdtempSync(join(tmpdir(), "archives-"));
    expect(await lancer(depot(), sortie, archives)).toEqual({ ecrit: true });
    expect(readdirSync(join(archives, "figee-marseille-carte-ecoles")).sort()).toEqual(FICHIERS_CARTE.map((n) => `2026-12-01_${n}`).sort());
    const p = lireProvenance(sortie);
    expect(p.releves).toHaveLength(1);
    expect(p.releves[0]!.fichiers.every((f) => f.sha256?.length === 64 && f.archive !== null)).toBe(true);
    expect(p.commune).toBe("13055");
    const travaux = lire(sortie, "releves", "2026-12-01", "travaux.csv");
    expect(travaux.split("\n")[0]).toBe("id_ville,annee,categories,montant");
    expect(travaux).toContain("MAT_SAINT_ANTOINE_CENTRE,2026,Travaux de SSI | Travaux de réaménagement de la cour,41700");
    expect(travaux).toContain("ELEM_CHANTERELLE,2025,Installation d'équipements numériques dans les salles de classe,\n");
    expect(lire(sortie, "releves", "2026-12-01", "plan.csv")).toContain("MAT_SOLIDARITE_I,maternelle,SOLIDARITÉ I,13015");
    const ecoles = lire(sortie, "ecoles.csv");
    expect(ecoles.split("\n")[0]).toBe("id_ville,type,nom,cp,uai,methode,verifie");
    expect(ecoles).toContain("MAT_SOLIDARITE_I,maternelle,SOLIDARITÉ I,13015,0132611T,auto-nom,false");
    expect(lire(sortie, "a-relire.csv").split("\n")[0]).toBe("id_ville,nom,type,cp,uai_propose,nom_reference,methode,distance_m");
  });

  test("relancé à l'identique : rien n'est réécrit", async () => {
    const sortie = mkdtempSync(join(tmpdir(), "sortie-"));
    const archives = mkdtempSync(join(tmpdir(), "archives-"));
    const d = depot();
    await lancer(d, sortie, archives);
    const avant = ["provenance.json", "ecoles.csv", "a-relire.csv"].map((f) => lire(sortie, f));
    expect(await lancer(d, sortie, archives)).toEqual({ ecrit: false });
    expect(["provenance.json", "ecoles.csv", "a-relire.csv"].map((f) => lire(sortie, f))).toEqual(avant);
  });

  test("une relecture déjà faite est gardée ; les lignes relues sortent de la liste à relire", async () => {
    const sortie = mkdtempSync(join(tmpdir(), "sortie-"));
    const archives = mkdtempSync(join(tmpdir(), "archives-"));
    writeFileSync(join(sortie, "ecoles.csv"), "id_ville,type,nom,cp,uai,methode,verifie\nMAT_SOLIDARITE_I,maternelle,SOLIDARITÉ I,13015,0132611T,auto-nom,true\n");
    await lancer(depot(), sortie, archives);
    expect(lire(sortie, "ecoles.csv")).toContain("MAT_SOLIDARITE_I,maternelle,SOLIDARITÉ I,13015,0132611T,auto-nom,true");
    expect(lire(sortie, "a-relire.csv")).not.toContain("MAT_SOLIDARITE_I");
    expect(lire(sortie, "a-relire.csv")).toContain("MAT_SAINT_ANTOINE_CENTRE");
  });

  test("après relecture, relancer le même relevé met à jour la liste à relire sans nouveau relevé", async () => {
    const sortie = mkdtempSync(join(tmpdir(), "sortie-"));
    const archives = mkdtempSync(join(tmpdir(), "archives-"));
    const d = depot();
    await lancer(d, sortie, archives);
    const provenance = lire(sortie, "provenance.json");
    writeFileSync(join(sortie, "ecoles.csv"), lire(sortie, "ecoles.csv").replace(
      "MAT_SOLIDARITE_I,maternelle,SOLIDARITÉ I,13015,0132611T,auto-nom,false", "MAT_SOLIDARITE_I,maternelle,SOLIDARITÉ I,13015,0132611T,auto-nom,true"));
    expect(await lancer(d, sortie, archives)).toEqual({ ecrit: false });
    expect(lire(sortie, "a-relire.csv")).not.toContain("MAT_SOLIDARITE_I");
    expect(lire(sortie, "ecoles.csv")).toContain("0132611T,auto-nom,true");
    expect(lire(sortie, "provenance.json")).toBe(provenance);
  });

  test("un fichier déposé est la page de vérification : erreur, rien n'est écrit", async () => {
    const sortie = mkdtempSync(join(tmpdir(), "sortie-"));
    const d = depot();
    writeFileSync(join(d, "base_vague6.csv"), "<html><script>window.location.href='/x'</script></html>");
    await expect(lancer(d, sortie, mkdtempSync(join(tmpdir(), "archives-")))).rejects.toThrow("base_vague6.csv");
    expect(readdirSync(sortie)).toEqual([]);
  });

  test("un des cinq fichiers manque : erreur qui le nomme", async () => {
    const d = depot();
    const sans = mkdtempSync(join(tmpdir(), "depose-"));
    for (const n of FICHIERS_CARTE.filter((x) => x !== "base_securite4.csv")) copyFileSync(join(d, n), join(sans, n));
    await expect(lancer(sans, mkdtempSync(join(tmpdir(), "sortie-")), mkdtempSync(join(tmpdir(), "archives-")))).rejects.toThrow("base_securite4.csv");
  });

  test("dossier de sortie absent : créé", async () => {
    const sortie = join(mkdtempSync(join(tmpdir(), "sortie-")), "marseille-carte-ecoles");
    await lancer(depot(), sortie, mkdtempSync(join(tmpdir(), "archives-")));
    expect(existsSync(join(sortie, "provenance.json"))).toBe(true);
  });
});
