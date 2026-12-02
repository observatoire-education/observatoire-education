import { beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { doc, page, siteTest, texte } from "./site.ts";

const RACINE = join(import.meta.dir, "..");

beforeAll(async () => {
  await siteTest();
}, 180_000);

const description = (chemin: string) => doc(chemin).querySelector("meta[name=description]")?.getAttribute("content") ?? "";
const sources = (chemin: string) => [...doc(chemin).querySelectorAll("#sources li")].map((li) => li.textContent ?? "");

describe("fiche d'un centre de formation d'apprentis", () => {
  test("Inserjeunes seul (0442000A) : titre, pastilles, ni adresse ni valeur inventée", () => {
    const c = "etablissement/0442000A";
    const d = doc(c);
    expect(d.querySelector("h1")!.textContent).toBe("CFA Exemple de Loire-Atlantique");
    const pastilles = [...d.querySelectorAll(".badges .badge")].map((b) => (b.textContent ?? "").trim());
    expect(pastilles).toContain("Centre de formation d'apprentis");
    expect(pastilles).toContain("Secteur non renseigné");
    expect(pastilles).toContain("UAI 0442000A");
    expect(pastilles).toHaveLength(3); // ni adresse, ni contrat, ni tutelle
    expect(texte(c)).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
  });

  test("fil d'Ariane sans commune ; ni onglets, ni fiche A4, ni carte", () => {
    const c = "etablissement/0442000A";
    const liens = [...doc(c).querySelectorAll(".crumb a")].map((a) => a.getAttribute("href"));
    expect(liens).toEqual(["/france/", "/region/52/", "/academie/17/", "/departement/44/"]);
    expect(doc(c).querySelector(".crumb")!.textContent).not.toContain("commune");
    const h = page(c);
    expect(doc(c).querySelector("#imprimer, #imprimer-tout, #afficher-carte, #carte .leaflet")).toBeNull();
    expect(h).not.toContain("onglets.js");
    expect(doc(c).querySelector('[role="tablist"], .onglets')).toBeNull();
  });

  test("bloc Inserjeunes (apprentissage) et section Sources datée", () => {
    const c = "etablissement/0442000A";
    expect(texte(c)).toContain("Inserjeunes (apprentissage), cumul 2023-2024");
    const s = sources(c);
    expect(s).toHaveLength(1);
    expect(s[0]).toContain("Insertion des apprentis par centre de formation d'apprentis (Inserjeunes)");
    expect(s[0]).toContain("MEN-DEPP");
    expect(s[0]).toContain("cumul 2023-2024");
    expect(s[0]).toMatch(/collecté le \d\d\/\d\d\/\d{4}/);
  });

  test("meta description : ni secteur ni commune inventés", () => {
    const m = description("etablissement/0442000A");
    expect(m).toContain("Centre de formation d'apprentis, Loire-Atlantique (UAI 0442000A)");
    expect(m).not.toMatch(/\bnull\b|\bundefined\b| à |\bpublic\b|\bprivé\b/);
  });

  test("pastille de secteur : majuscule, sans espace superflu dans class", () => {
    const b = [...doc("etablissement/0442000A").querySelectorAll(".badges .badge")].find((x) => (x.textContent ?? "").includes("Secteur"))!;
    expect(b.getAttribute("class")).toBe("badge");
  });

  test("filtre de la liste : « ou commune » seulement avec la colonne Commune", () => {
    const src = readFileSync(join(RACINE, "site/src/components/ListeCfa.astro"), "utf8");
    expect(src).toMatch(/aCommune \? "Filtrer par nom ou commune" : "Filtrer par nom"/);
    expect(src).not.toMatch(/>Filtrer par nom ou commune</);
  });

  test("avec identité RefEA (0440403F) : adresse, commune et tutelle Agriculture", () => {
    const c = "etablissement/0440403F";
    const pastilles = [...doc(c).querySelectorAll(".badges .badge")].map((b) => (b.textContent ?? "").trim());
    expect(pastilles.some((p) => p.includes("Nantes"))).toBe(true); // adresse avec la commune
    expect(pastilles).toContain("Tutelle : Agriculture");
    expect(pastilles).toContain("Secteur non renseigné"); // RefEA ne publie pas le secteur
    expect(description(c)).toContain("Nantes");
    expect(texte(c)).not.toMatch(/\bnull\b|\bundefined\b/);
  });

  test("CFA sans RefEA : ni adresse ni commune, pastille de secteur non renseigné", () => {
    for (const uai of ["0442000A", "6200001A"]) {
      const c = `etablissement/${uai}`;
      expect(texte(c)).toContain("Centre de formation d'apprentis");
      expect(texte(c)).toContain("Secteur non renseigné");
      expect(texte(c)).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
      expect(doc(c).querySelectorAll(".badges .badge")).toHaveLength(3);
    }
  });

  test("taux vides (6200001A) : ligne « apprentis » présente, cellules « non disponible », jamais 0", () => {
    const c = "etablissement/6200001A";
    const bloc = doc(c).querySelector("#insertion")!;
    const ligne = [...bloc.querySelectorAll("tbody tr")].find((tr) => (tr.querySelector("td")?.textContent ?? "").trim() === "Apprentis");
    expect(ligne).toBeDefined();
    const cellules = [...ligne!.querySelectorAll("td.n")].map((td) => (td.textContent ?? "").trim());
    expect(cellules.length).toBeGreaterThanOrEqual(3);
    for (const t of cellules) expect(t).toBe("non disponible");
    expect(bloc.textContent).not.toMatch(/\b0\s?%/);
    expect(bloc.textContent).not.toContain("non publiée pour ce cumul");
    expect(texte(c)).toContain("Inserjeunes (apprentissage), cumul 2023-2024");
  });

  test("bloc sans ligne (9740001A) : « non publiée pour ce cumul », source sans cumul", () => {
    const bloc = doc("etablissement/9740001A").querySelector("#insertion")!;
    expect(bloc.textContent).toContain("non publiée pour ce cumul");
    expect(bloc.querySelector("table")).toBeNull();
    const src = (bloc.querySelector(".src")?.textContent ?? "");
    expect(src).toContain("Inserjeunes");
    expect(src).not.toMatch(/cumul \d{4}/);
  });

  test("page conservée (9740001A) : aucun cumul cité pour des données qu'elle ne montre pas", () => {
    const c = "etablissement/9740001A";
    const s = sources(c);
    expect(s).toHaveLength(1);
    expect(s[0]).toContain("Inserjeunes");
    expect(s[0]).not.toContain("cumul 2023-2024");
    expect(s[0]).not.toMatch(/cumul \d{4}/);
    expect(s[0]).toMatch(/collecté le \d\d\/\d\d\/\d{4}/);
  });
});
