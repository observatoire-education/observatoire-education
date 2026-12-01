import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dernierReleve, ecrireProvenance, lireProvenance, type Provenance } from "../pipeline/src/figees/provenance.ts";

const exemple = (): Provenance => ({
  id: "marseille_carte_ecoles",
  titre: "Écoles de Marseille : travaux et Plan Écoles",
  producteur: "Ville de Marseille",
  licence: null,
  pageUrl: "https://www.marseille.fr/ecoles#plan-ecoles",
  commune: "13055",
  dateDonnees: "2026-12-01",
  script: "scripts/figees/releve-marseille-carte.ts",
  release: "figee-marseille-carte-ecoles",
  releves: [
    {
      date: "2026-09-01",
      fichiers: [
        { url: "https://exemple/b.csv", nom: "b.csv", statut: "archive", sha256: "b".repeat(64), archive: "https://depot/b.csv", essaiLe: "2026-09-01" },
        { url: "https://exemple/a.csv", nom: "a.csv", statut: "extrait", sha256: "a".repeat(64), archive: "https://depot/a.csv", essaiLe: "2026-09-01" },
      ],
    },
    { date: "2026-12-01", fichiers: [] },
  ],
});

describe("provenance des données figées", () => {
  test("écrite puis relue, elle redonne le même objet (fichiers triés par nom)", () => {
    const d = mkdtempSync(join(tmpdir(), "figee-"));
    ecrireProvenance(d, exemple());
    const lue = lireProvenance(d);
    expect(lue.releves[0]!.fichiers.map((f) => f.nom)).toEqual(["a.csv", "b.csv"]);
    expect({ ...lue, releves: [] }).toEqual({ ...exemple(), releves: [] });
    expect(lue.releves).toHaveLength(2);
  });

  test("deux écritures du même objet donnent les mêmes octets, avec une fin de ligne finale", () => {
    const d1 = mkdtempSync(join(tmpdir(), "figee-"));
    const d2 = mkdtempSync(join(tmpdir(), "figee-"));
    ecrireProvenance(d1, exemple());
    ecrireProvenance(d2, lireProvenance(d1));
    const a = readFileSync(join(d1, "provenance.json"), "utf8");
    expect(readFileSync(join(d2, "provenance.json"), "utf8")).toBe(a);
    expect(a.endsWith("}\n")).toBe(true);
  });

  test("le dernier relevé est le plus récent, quel que soit l'ordre", () => {
    expect(dernierReleve(exemple()).date).toBe("2026-12-01");
    expect(dernierReleve({ ...exemple(), releves: [...exemple().releves].reverse() }).date).toBe("2026-12-01");
  });

  test("dossier sans provenance : erreur qui nomme le chemin", () => {
    const d = mkdtempSync(join(tmpdir(), "figee-"));
    expect(() => lireProvenance(d)).toThrow(join(d, "provenance.json"));
  });
});
