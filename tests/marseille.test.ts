import { describe, expect, test } from "bun:test";
import { calculerEcolesVille, refsFigees, syntheseEcolesVille } from "../pipeline/src/marseille.ts";
import { dbTest } from "./aide.ts";

describe("bloc école (travaux, Plan Écoles, audit, amiante)", () => {
  test("école relue : travaux par année du dernier relevé, Plan Écoles, lien vers la Ville", async () => {
    const e = (await calculerEcolesVille(await dbTest())).get("0440108H")!;
    expect(e.releveLe).toBe("2026-12-01");
    expect(e.lienVille).toBe("https://www.marseille.fr/ecoles/ecole?elementaire_JULES-FERRY");
    expect(e.travaux).toEqual([
      { annee: 2023, categories: ["Travaux sur sanitaires"], montant: 2211 },
      { annee: 2025, categories: ["Installation d'équipements numériques dans les salles de classe"], montant: null },
    ]);
    expect(e.plan).toEqual({ vague: 2, spem: true, typeGrosTravaux: "Rénovation / extension", livraison: null, montant: 9000000 });
  });

  test("audit du second prestataire : moyennes par famille et postes notés 1 ou 2, avec leur libellé", async () => {
    const a = (await calculerEcolesVille(await dbTest())).get("0440108H")!.audit!;
    expect(a).toMatchObject({ prestataire: "second", dateVisite: null, indisponible: false });
    expect(a.familles).toEqual([
      { famille: "upep", moyenne: 3.5 }, { famille: "locaux", moyenne: 2.5 }, { famille: "equipement", moyenne: 2.5 },
    ]);
    expect(a.critiques).toEqual([
      { code: "09A", libelle: "Évacuation en cas d'urgence", note: 1 },
      { code: "08B", libelle: "Qualité de l'air", note: 2 },
    ]);
    expect(a.archive).toContain("figee-marseille-audit-2019");
    expect(a.origine).toBe("https://documents.e-mrs.fr/aaaaaaaa-0000-0000-0000-000000000001");
  });

  test("amiante : diagnostics du plus récent au plus ancien", async () => {
    const e = (await calculerEcolesVille(await dbTest())).get("0440108H")!;
    expect(e.amiante.map((x) => [x.batiment, x.annee])).toEqual([[null, 2024], ["Préfabriqué", 2021]]);
  });

  test("synthèse Qualiconsult indisponible : dite, sans notes", async () => {
    const a = (await calculerEcolesVille(await dbTest())).get("0440201A")!.audit!;
    expect(a).toMatchObject({ prestataire: "qualiconsult", indisponible: true, familles: [], critiques: [], archive: null });
  });

  test("rattachement non relu : rien n'est attaché à l'école", async () => {
    expect((await calculerEcolesVille(await dbTest())).has("0440104D")).toBe(false);
  });
});

describe("synthèse de la commune", () => {
  test("rattachée à la commune de la provenance, date du relevé", async () => {
    const s = (await syntheseEcolesVille(await dbTest()))!;
    expect(s.commune).toBe("44109");
    expect(s.synthese.releveLe).toBe("2026-12-01");
  });

  test("travaux de toute la ville, rattachés ou non ; intervention sans montant comptée à part", async () => {
    const t = (await syntheseEcolesVille(await dbTest()))!.synthese.travaux;
    expect(t.find((x) => x.annee === 2024)).toMatchObject({ ecoles: 2, montant: 15000, sansMontant: 0 });
    // aucune école n'a de montant publié en 2025 : total non communiqué, jamais 0
    expect(t.find((x) => x.annee === 2025)).toMatchObject({ ecoles: 1, montant: null, sansMontant: 1 });
    expect(t.find((x) => x.annee === 2025)!.parArrondissement).toEqual([{ cp: "13015", ecoles: 1, montant: null }]);
    expect(t.find((x) => x.annee === 2024)!.parArrondissement).toEqual([{ cp: "13002", ecoles: 1, montant: 10000 }, { cp: "13015", ecoles: 1, montant: 5000 }]);
    expect(t.find((x) => x.annee === 2026)!.categories).toEqual([
      { categorie: "Travaux de SSI", ecoles: 2 }, { categorie: "Travaux de clôture", ecoles: 1 }, { categorie: "Travaux de réaménagement de la cour", ecoles: 1 },
    ]);
  });

  test("Plan Écoles : un groupe scolaire au même montant sur deux lignes compte pour un projet, même sous deux noms (Solidarité I et II)", async () => {
    const p = (await syntheseEcolesVille(await dbTest()))!.synthese.plan;
    expect(p.find((x) => x.vague === 2)).toMatchObject({ ecoles: 3, projets: 1, projetsChiffres: 1, montant: 9000000 });
    expect(p.find((x) => x.vague === 1)).toMatchObject({ ecoles: 1, projets: 1, projetsChiffres: 1, montant: 16000000 });
  });

  test("couverture de l'audit par arrondissement", async () => {
    const a = (await syntheseEcolesVille(await dbTest()))!.synthese.audit;
    expect(a).toMatchObject({ sites: 3, extraits: 2, indisponibles: 1 });
    expect(a.parArrondissement).toEqual([
      { arrondissement: "13003", extraits: 2, indisponibles: 0 }, { arrondissement: "13008", extraits: 0, indisponibles: 1 },
    ]);
  });
});

describe("sources figées citées", () => {
  test("titre, producteur, date du relevé et page de la release", async () => {
    const r = await refsFigees(await dbTest());
    expect(r.figee_marseille_carte_ecoles).toMatchObject({
      id: "figee_marseille_carte_ecoles", producteur: "Ville de Marseille", rentree: null, collecteLe: "2026-12-01",
      brutUrl: "https://github.com/org/depot/releases/tag/figee-marseille-carte-ecoles",
    });
    expect(r.figee_marseille_audit_2019!.brutUrl).toBe("https://www.data.gouv.fr/datasets/marseille-audit-des-ecoles-et-suivi-traitement-des-criticites");
  });
});

describe("école primaire décrite par deux lignes de la Ville", () => {
  test("travaux d'une même année réunis : catégories sans doublon, montants additionnés", async () => {
    const e = (await calculerEcolesVille(await dbTest())).get("0440201A")!;
    expect(e.travaux).toEqual([
      { annee: 2026, categories: ["Travaux de SSI", "Travaux de réaménagement de la cour", "Travaux de clôture"], montant: 42700 },
    ]);
  });
});

describe("liens tirés des données de la Ville", () => {
  test("seuls les liens http(s) sont gardés", async () => {
    const m = await calculerEcolesVille(await dbTest());
    expect(m.get("0440201A")!.lienVille).toBeNull();
    expect(m.get("0440108H")!.amiante.every((a) => /^https?:\/\//.test(a.ficheUrl))).toBe(true);
  });
});
