import { beforeAll, describe, expect, test } from "bun:test";
import { ecart } from "@obs/shared/format";
import type { StatutMoyens } from "@obs/shared/types";
import { celluleMoyens, valeurMoyens } from "../site/src/lib/moyens.ts";
import { doc, siteTest } from "./site.ts";

beforeAll(async () => {
  await siteTest();
}, 180_000);

const norm = (s: string) => s.replace(/[   ]/g, " ");
const heures = (uai: string) => norm(doc(`etablissement/${uai}/index.html`).querySelector("#heures")?.textContent?.replace(/\s+/g, " ") ?? "");

describe("fiche : heures d'enseignement", () => {
  test("format", () => {
    const v = (valeur: number | null, statut: StatutMoyens = "ok") => ({ code: "h_e" as const, valeur, statut, comparaisons: [] });
    expect(celluleMoyens(v(1.2), 990 / 760)).toBe(ecart(1.2, 990 / 760, 2));
    expect(norm(celluleMoyens(v(1.2), 990 / 760))).toContain("(1,30)");
    expect(norm(celluleMoyens(v(null, "non_significatif"), 1.3))).toBe("(1,30)");
    expect(celluleMoyens(v(1.2), null)).toBe("non disponible");
    expect(valeurMoyens(v(null, "non_significatif"))).toBe("non significatif");
    expect(valeurMoyens(v(null, "non_publie"))).toBe("non publié");
    expect(norm(valeurMoyens(v(1.2)))).toBe("1,20");
    expect(norm(valeurMoyens({ ...v(20), code: "e_s" }))).toBe("20,0");
  });

  test("collège avec SEGPA : deux groupes, dans l'onglet Moyens, avant le budget", () => {
    const t = heures("0440001A");
    expect(t).toContain("Heures d'enseignement financées par l'État");
    expect(t).toContain("Heures de cours par élève et par semaine");
    expect(t).toContain("Élèves par classe ou groupe, en moyenne");
    expect(t.indexOf("Collège")).toBeLessThan(t.indexOf("SEGPA"));
    expect(t).toContain("1,20");
    const panneau = doc("etablissement/0440001A/index.html").querySelector("#o-moyens")!;
    expect(panneau.querySelector("#heures")).not.toBeNull();
    expect(panneau.innerHTML.indexOf('id="heures"')).toBeLessThan(panneau.innerHTML.indexOf('id="moyens"'));
  });

  test("LPO : trois niveaux", () => {
    const t = heures("0440103C");
    for (const n of ["Lycée général et technologique", "Lycée professionnel", "BTS (STS)"]) expect(t).toContain(n);
  });

  test("lycée pro avec une ligne Collège : le groupe s'affiche, la voie pro dit non significatif", () => {
    const t = heures("0440006F");
    expect(t).toContain("Collège");
    expect(t).toContain("non significatif");
  });

  test("privé : source du privé", () => {
    expect(heures("0440002B")).toContain("secteur privé sous contrat");
  });

  test("absent de la dernière rentrée : non publié", () => {
    expect(heures("0350002B")).toContain("non publié");
  });

  test("poids : la section d'un LPO à trois niveaux pèse moins de 4 Ko", () => {
    expect(doc("etablissement/0440103C/index.html").querySelector("#heures")!.outerHTML.length).toBeLessThan(4096);
  });

  test("pas de mot de jugement", () => {
    for (const uai of ["0440001A", "0440103C"]) expect(heures(uai)).not.toMatch(/sous-doté|sur-doté|favoris/i);
  });
});

describe("territoires : heures d'enseignement", () => {
  test("département 44 : section dans l'onglet Collèges, H/E public des collèges, SEGPA", () => {
    const d = doc("departement/44");
    const s = d.querySelector("#o-colleges #heures-colleges");
    expect(s).not.toBeNull();
    const t = norm(s!.textContent!.replace(/\s+/g, " "));
    expect(t).toContain("Heures d'enseignement financées par l'État");
    expect(t).toContain("1,30");
    expect(t).toContain("SEGPA");
    expect(t).toContain("France public");
  });

  test("département 44 : section dans l'onglet Lycées, une seule fois", () => {
    const d = doc("departement/44");
    expect(d.querySelectorAll("#heures-lycees")).toHaveLength(1);
    expect(d.querySelector("#o-lycees #heures-lycees")!.textContent).toContain("Lycée professionnel");
  });

  test("France : pas de colonne de référence France", () => {
    const s = doc("france").querySelector("#heures-colleges");
    expect(s).not.toBeNull();
    expect(s!.textContent).not.toContain("France public");
  });

  test("commune : rien", () => {
    expect(doc("commune/44109").querySelector("#heures-colleges")).toBeNull();
  });
});

test("méthode : H/E et E/S expliqués", () => {
  const t = norm(doc("methode").body.textContent!.replace(/\s+/g, " "));
  expect(t).toContain("Heures de cours par élève et par semaine");
  expect(t).toContain("par niveau de formation");
  expect(t).toContain("non significatif");
});

describe("moyennes absentes et nombre d'établissements", () => {
  test("territoire : une moyenne sans établissement est « non disponible », jamais « non publié »", () => {
    const t = norm(doc("departement/44").querySelector("#heures-lycees")!.textContent!.replace(/\s+/g, " "));
    expect(t).toContain("EREA");
    expect(t).toContain("non disponible");
    expect(t).not.toContain("non publié");
  });

  test("fiche : la moyenne dit sur combien d'établissements elle porte", () => {
    const titres = [...doc("etablissement/0440001A/index.html").querySelectorAll("#heures td[title]")].map((c) => c.getAttribute("title"));
    expect(titres).toContain("moyenne sur 3 établissements");
    expect(titres).toContain("moyenne sur 1 établissement"); // SEGPA : la seule du département
  });

  test("territoire : idem, colonnes France comprises", () => {
    const titres = [...doc("departement/44").querySelectorAll("#heures-colleges td[title]")].map((c) => c.getAttribute("title"));
    expect(titres).toContain("moyenne sur 3 établissements");
    expect(titres).toContain("moyenne sur 4 établissements");
  });
});
