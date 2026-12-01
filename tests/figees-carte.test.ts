import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lireCarte, ReleveInvalide } from "../pipeline/src/figees/carte-marseille.ts";
import { lireMontant } from "../pipeline/src/figees/montants.ts";

const EXTRAIT = join(import.meta.dir, "fixtures", "figees-bruts", "base_extrait.csv");

describe("lireMontant", () => {
  test("montants publiés par la Ville : espaces fines, décimales, millions abrégés", () => {
    expect(lireMontant("14 154 €")).toBe(14154);
    expect(lireMontant("11 000 000 €")).toBe(11000000);
    expect(lireMontant("62 000,00 €")).toBe(62000);
    expect(lireMontant("9M €")).toBe(9000000);
    expect(lireMontant("0 €")).toBe(0);
  });

  test("absent ou sans chiffre : null, jamais 0", () => {
    expect(lireMontant("")).toBeNull();
    expect(lireMontant(null)).toBeNull();
    expect(lireMontant(undefined)).toBeNull();
    expect(lireMontant("€")).toBeNull();
  });
});

describe("lireCarte", () => {
  test("travaux par année, comme la fiche école de la Ville (Saint-Antoine Centre)", async () => {
    const { ecoles, travaux } = await lireCarte(EXTRAIT);
    expect(travaux.filter((t) => t.idVille === "MAT_SAINT_ANTOINE_CENTRE")).toEqual([
      { idVille: "MAT_SAINT_ANTOINE_CENTRE", annee: 2023, categories: ["Création de jeux de cour"], montant: 14154 },
      { idVille: "MAT_SAINT_ANTOINE_CENTRE", annee: 2026, categories: ["Travaux de SSI", "Travaux de réaménagement de la cour"], montant: 41700 },
    ]);
    const e = ecoles.find((x) => x.idVille === "MAT_SAINT_ANTOINE_CENTRE")!;
    expect(e).toMatchObject({ type: "maternelle", nom: "SAINT-ANTOINE CENTRE", cp: "13015", vague: null, spem: false, montantSpem: null });
  });

  test("seules les colonnes annuelles comptent ; catégorie répétée dite une fois (Solidarité)", async () => {
    const { travaux } = await lireCarte(EXTRAIT);
    expect(travaux.filter((t) => t.idVille === "ELEM_SOLIDARITE")).toEqual([
      { idVille: "ELEM_SOLIDARITE", annee: 2023, categories: ["Travaux sur sanitaires"], montant: 2211 },
      { idVille: "ELEM_SOLIDARITE", annee: 2025, categories: ["Travaux de clôture"], montant: 100000 },
    ]);
  });

  test("Plan Écoles : vague, SPEM, type de gros travaux, livraison, montant", async () => {
    const { ecoles } = await lireCarte(EXTRAIT);
    expect(ecoles.find((x) => x.idVille === "MAT_SOLIDARITE_I")).toMatchObject({
      type: "maternelle", vague: 2, spem: true, typeGrosTravaux: "Rénovation / extension", montantSpem: 9000000, livraison: null,
    });
    expect(ecoles.find((x) => x.idVille === "ELEM_AYGALADES_OASIS")).toMatchObject({
      type: "elementaire", vague: 1, livraison: 2024, montantSpem: 16000000,
    });
    expect(ecoles).toHaveLength(7);
  });

  test("intervention sans montant : l'année est gardée, montant null (Chanterelle 2025)", async () => {
    const { travaux } = await lireCarte(EXTRAIT);
    expect(travaux.find((t) => t.idVille === "ELEM_CHANTERELLE" && t.annee === 2025)).toEqual({
      idVille: "ELEM_CHANTERELLE", annee: 2025, categories: ["Installation d'équipements numériques dans les salles de classe"], montant: null,
    });
  });

  test("identifiant de la Ville repris pour deux écoles : chacune garde la sienne, rendue unique", async () => {
    const d = mkdtempSync(join(tmpdir(), "carte-"));
    const f = join(d, "base.csv");
    writeFileSync(f, [
      "Type école,Nom école,cp,SPEM ou autre,Vague,ID ECOLE,intervention2024,Montant2024",
      "École maternelle,CHÂTEAU SEC,13009,FALSE,,MAT_CHATEAU_SEC,Travaux de clôture,1 000 €",
      "École maternelle,CHÂTEAU SAINT-CYR,13010,FALSE,,MAT_CHATEAU_SEC,Travaux sur sanitaires,2 000 €",
      "École maternelle,ABEILLES,13001,FALSE,,MAT_ABEILLES,Travaux de SSI,3 000 €",
    ].join("\n"));
    const { ecoles, travaux } = await lireCarte(f);
    expect(ecoles.map((e) => e.idVille)).toEqual(["MAT_CHATEAU_SEC~maternelle~13009~CHATEAU SEC", "MAT_CHATEAU_SEC~maternelle~13010~CHATEAU SAINT CYR", "MAT_ABEILLES"]);
    expect(travaux.map((t) => [t.idVille, t.montant])).toEqual([
      ["MAT_CHATEAU_SEC~maternelle~13009~CHATEAU SEC", 1000], ["MAT_CHATEAU_SEC~maternelle~13010~CHATEAU SAINT CYR", 2000], ["MAT_ABEILLES", 3000],
    ]);
  });

  test("page de vérification anti-robot déposée à la place du CSV : refusée", async () => {
    const d = mkdtempSync(join(tmpdir(), "carte-"));
    const f = join(d, "base_10_09_26.csv");
    writeFileSync(f, `<html lang="en"><head></head><body><script>window.location.href='/redirect_X/base.csv';</script></body></html>`);
    await expect(lireCarte(f)).rejects.toThrow(ReleveInvalide);
    await expect(lireCarte(f)).rejects.toThrow("page de vérification");
  });

  test("en-tête sans identifiant d'école : refusé en nommant la colonne", async () => {
    const d = mkdtempSync(join(tmpdir(), "carte-"));
    const f = join(d, "base.csv");
    writeFileSync(f, "Type école,Nom école\nÉcole maternelle,X\n");
    await expect(lireCarte(f)).rejects.toThrow("ID ECOLE");
  });
});
