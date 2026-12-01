import { beforeAll, describe, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { doc, siteTest, texte } from "./site.ts";

beforeAll(async () => {
  await siteTest();
}, 180_000);

/** Texte d'une section d'une page, espaces normalisés. */
const bloc = (chemin: string, id: string): string => {
  const s = doc(chemin).querySelector(`#${id}`);
  if (!s) throw new Error(`section #${id} absente : ${chemin}`);
  const espace = parseHTML(`<!doctype html><html><body>${s.innerHTML.replace(/</g, " <")}</body></html>`).document;
  return (espace.body?.textContent ?? "").replace(/\s+/g, " ").trim();
};

describe("fiche d'une école publique de Marseille (données de test)", () => {
  test("onglet « Bâtiment et travaux » : travaux par année, montant ou « Non communiqué », date du relevé", () => {
    expect(doc("etablissement/0440108H").querySelector("#o-batiment")).not.toBeNull();
    const t = bloc("etablissement/0440108H", "ecole-ville");
    expect(t).toContain("Travaux réalisés en 2023");
    expect(t).toMatch(/Travaux sur sanitaires.*2\s211\s€/);
    expect(t).toMatch(/Travaux réalisés en 2025.*Non communiqué/);
    expect(t).toContain("relevé le 01/12/2026");
    expect(t).toContain("tels que publiés par la Ville");
  });

  test("Plan Écoles : vague, nature, maîtrise d'ouvrage, montant indiqué par la Ville", () => {
    const t = bloc("etablissement/0440108H", "ecole-ville");
    expect(t).toContain("Vague 2 du Plan Écoles");
    expect(t).toContain("Rénovation / extension");
    expect(t).toContain("SPEM");
    expect(t).toMatch(/montant indiqué par la Ville.*9,0\sM€/);
  });

  test("audit 2019 : daté, avec l'avertissement, moyennes et postes notés 1 ou 2", () => {
    const t = bloc("etablissement/0440108H", "ecole-ville");
    expect(t).toContain("audit de la Ville");
    expect(t).toContain("des travaux ont pu être faits depuis");
    expect(t).toMatch(/Évacuation en cas d'urgence.*1/);
    expect(t).toContain("Qualité de l'air");
    expect(t).toContain("1 à 5");
  });

  test("audit indisponible : dit, sans notes", () => {
    expect(bloc("etablissement/0440201A", "ecole-ville")).toContain("rapport indisponible sur le serveur de la Ville");
  });

  test("amiante : année du diagnostic et lien vers la fiche", () => {
    const s = doc("etablissement/0440108H").querySelector("#ecole-ville")!;
    expect(s.textContent).toContain("2024");
    expect([...s.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toContain("https://documents.e-mrs.fr/dddddddd-0000-0000-0000-000000000004");
  });

  test("école sans données de la Ville : ni onglet ni section", () => {
    expect(doc("etablissement/0440104D").querySelector("#o-batiment")).toBeNull();
    expect(doc("etablissement/0440104D").querySelector("#ecole-ville")).toBeNull();
  });

  test("sources de la fiche : carte de la Ville citée, sans licence affichée", () => {
    const t = bloc("etablissement/0440108H", "sources");
    expect(t).toContain("Ville de Marseille");
    expect(t).toContain("aucune licence affichée");
  });
});

describe("page de la commune", () => {
  test("onglet « Travaux des écoles » : total d'une année, écoles sans montant, Plan Écoles par vague", () => {
    expect(doc("commune/44109").querySelector("#o-ecoles-ville")).not.toBeNull();
    const t = bloc("commune/44109", "ecoles-ville");
    expect(t).toMatch(/2024.*2 écoles.*15\s000\s€/);
    expect(t).toMatch(/2025.*1 école sans montant publié/);
    expect(t).toContain("projets chiffrés");
    expect(t).toContain("Vague 2");
    expect(t).toContain("relevé le 01/12/2026");
  });

  test("couverture de l'audit, sans agrégat des notes", () => {
    const t = bloc("commune/44109", "ecoles-ville");
    expect(t).toMatch(/13008.*1 indisponible/);
    expect(t).not.toContain("postes notés 1 ou 2");
  });

  test("autre commune : pas d'onglet", () => {
    expect(doc("commune/44150").querySelector("#o-ecoles-ville")).toBeNull();
  });
});

describe("pages Sources et Méthode", () => {
  test("Sources : les deux jeux figés, leur producteur, leur relevé et leurs archives", () => {
    const t = texte("sources");
    expect(t).toContain("Écoles de Marseille : travaux du quotidien et Plan Écoles");
    expect(t).toContain("Audit technique des écoles de Marseille (2019)");
    expect(t).toContain("relevé à la main");
  });

  test("Méthode : section Marseille (échelle des notes, relevés, liens indisponibles)", () => {
    const t = bloc("methode", "marseille-contenu");
    expect(t).toContain("1 à 5");
    expect(t).toContain("relevés");
    expect(t).toContain("arrondissements 6 à 16");
  });
});
