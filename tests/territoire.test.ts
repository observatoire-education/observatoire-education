import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DonneesTerritoire } from "@obs/shared/donnees";
import { assemblerFiches } from "../pipeline/src/fiches.ts";
import { communesRetenues, exporterTerritoires } from "../pipeline/src/territoires.ts";
import { csvTerritoire, noteAnneeEnCours, nomFamille } from "../site/src/lib/territoire.ts";
import { dbTest, FIXTURES, manifestTest } from "./aide.ts";

const dep = (nom: string, commune = "Nantes"): DonneesTerritoire => ({
  ref: { niveau: "departement", code: "44", libelle: "Loire-Atlantique" },
  parents: [{ niveau: "france", code: "FR", libelle: "France" }, { niveau: "academie", code: "17", libelle: "Nantes" }],
  rentree: 2025, horsContrat: 0, enfants: [], communes: [], budget: { collectivites: [], france: [] }, carte: { genre: "points", points: [] },
  familles: {
    college: {
      compte: { public: 1, prive: 0 }, eleves: { public: 10, prive: null }, ipsMoyen: { public: 100, prive: null, calculee: false },
      ipsHistorique: [], distributionIps: { public: [], prive: [], bornes: [] }, moyennes: [],
      liste: [{ uai: "0440001A", nom, secteur: "public", commune, codeCommune: "44109", ep: null, eleves: 10, elevesParEtpEns: -1.5,
        elevesParEtpVs: null, statutVs: "non_disponible", partEnseignantes: null, ips: 100, reussite: [],
        rentreeEleves: 2025, rentreeIps: 2024, insertion: null }],
    },
  },
});

describe("CSV des territoires", () => {
  test("aucune cellule ne peut être lue comme une formule par un tableur", () => {
    for (const debut of ["=", "+", "-", "@", "\t", "\r"]) {
      const ligne = csvTerritoire(dep(`${debut}HYPERLINK("x")`)).trim().split("\n")[1]!;
      const nom = ligne.split(";")[1]!;
      expect(nom.replace(/^"/, "")).toStartWith("'");
    }
  });

  test("les nombres restent des nombres, même négatifs ; guillemets et retours échappés", () => {
    const ligne = csvTerritoire(dep('Collège "Les Pins"', "Saint-\rNazaire")).trim().split("\n")[1]!;
    expect(ligne).toContain(';"Collège ""Les Pins""";');
    expect(ligne).toContain('"Saint-\rNazaire"');
    expect(ligne).toContain(";-1.5;");
  });

  test("département : session, réussite et valeur ajoutée par source, vides si absentes (jamais 0)", () => {
    const d = dep("Lycée");
    d.familles.college!.liste[0]!.reussite = [
      { voie: "bac_gt", session: 2025, taux: 92, va: -2 },
      { voie: "bac_pro", session: 2025, taux: null, va: null },
    ];
    const [entete, ligne] = csvTerritoire(d).trim().split("\n");
    const cols = entete!.split(";");
    expect(cols.slice(-15, -6)).toEqual([
      "session_brevet", "reussite_brevet", "va_brevet", "session_bac_gt", "reussite_bac_gt", "va_bac_gt",
      "session_bac_pro", "reussite_bac_pro", "va_bac_pro",
    ]);
    expect(ligne!.split(";").slice(-15, -6)).toEqual(["", "", "", "2025", "92", "-2", "2025", "", ""]);
    const brevet = dep("Collège");
    brevet.familles.college!.liste[0]!.reussite = [{ voie: "brevet_general", session: 2025, taux: 80, va: 0 }];
    expect(csvTerritoire(brevet).trim().split("\n")[1]!.split(";").slice(-15, -6)).toEqual(["2025", "80", "0", "", "", "", "", "", ""]);
  });

  test("rentrées des élèves et de l'IPS, juste avant les colonnes d'insertion : celles de chaque ligne, vides sans valeur", () => {
    const d = dep("Collège");
    const [entete, ligne] = csvTerritoire(d).trim().split("\n");
    expect(entete!.split(";").slice(-6, -4)).toEqual(["rentree_eleves", "rentree_ips"]);
    expect(ligne!.split(";").slice(-6, -4)).toEqual(["2025", "2024"]);
    const sans = dep("Collège");
    Object.assign(sans.familles.college!.liste[0]!, { eleves: null, rentreeEleves: null, ips: null, rentreeIps: null });
    expect(csvTerritoire(sans).trim().split("\n")[1]!.split(";").slice(-6, -4)).toEqual(["", ""]);
    // écoles d'un département : rentrées de la synthèse du premier degré (celles des listes d'écoles)
    const ecole = { uai: "0440202B", nom: "École", famille: "elementaire" as const, secteur: "public" as const, commune: "Nantes", ep: null };
    const avecEcoles = { ...dep("Collège"), premierDegre: { rentrees: { eleves: 2025, ips: 2024 } } } as unknown as DonneesTerritoire;
    avecEcoles.listeEcoles = [{ ...ecole, eleves: 196, ips: 90.1 }, { ...ecole, uai: "0440201A", eleves: null, ips: null }];
    const lignes = csvTerritoire(avecEcoles).trim().split("\n");
    expect(lignes[2]!.split(";").slice(-6, -4)).toEqual(["2025", "2024"]);
    expect(lignes[3]!.split(";").slice(-6, -4)).toEqual(["", ""]);
  });

  test("académie : une ligne par département, point décimal, écart vide si absent", () => {
    const aca: DonneesTerritoire = {
      ...dep("x"),
      ref: { niveau: "academie", code: "17", libelle: "Nantes" },
      parents: [{ niveau: "france", code: "FR", libelle: "France" }],
      familles: {},
      carte: { genre: "departements", valeurs: [] },
      enfants: [
        { ref: { niveau: "departement", code: "44", libelle: "Loire-Atlantique" }, compte: { public: 4, prive: 2 },
          eleves: { public: 3090, prive: 600 }, partPrive: 16.3, ecartIpsColleges: null, partMultiniveaux: 26.7 },
        { ref: { niveau: "departement", code: "49", libelle: "=Maine-et-Loire" }, compte: { public: 1, prive: 0 },
          eleves: { public: null, prive: null }, partPrive: null, ecartIpsColleges: -2.5, partMultiniveaux: null },
      ],
    };
    const lignes = csvTerritoire(aca).trim().split("\n");
    expect(lignes[0]).toBe("code;libelle;etablissements_public;etablissements_prive;eleves_public;eleves_prive;part_prive;ecart_ips_colleges;part_multiniveaux");
    expect(lignes[1]).toBe("44;Loire-Atlantique;4;2;3090;600;16.3;;26.7");
    expect(lignes[2]).toBe("49;'=Maine-et-Loire;1;0;;;;-2.5;");
    expect(lignes).toHaveLength(3);
  });
});

describe("écoles fermées par année : année en cours", () => {
  test("dernière année du graphique = année de la collecte : année partielle, dite avec la date de collecte", () => {
    expect(noteAnneeEnCours([[2025, 3], [2026, 1]], "2026-11-22T02:17:00Z")).toBe("2026 : année en cours, fermetures connues jusqu'au 22/11/2026");
    expect(noteAnneeEnCours([[2024, 3], [2025, 0]], "2026-11-22T02:17:00Z")).toBeNull();
    expect(noteAnneeEnCours([], "2026-11-22T02:17:00Z")).toBeNull();
    expect(noteAnneeEnCours([[2026, 1]], undefined)).toBeNull();
  });
});

describe("nom des familles dans les phrases", () => {
  test("singulier et pluriel en minuscules, sauf le sigle EREA", () => {
    expect(nomFamille("college", 1)).toBe("collège");
    expect(nomFamille("college", 2)).toBe("collèges");
    expect(nomFamille("legt", 1)).toBe("lycée général et technologique");
    expect(nomFamille("lp", 3)).toBe("lycées professionnels");
    expect(nomFamille("erea", 1)).toBe("EREA");
    expect(nomFamille("erea", 2)).toBe("EREA");
  });
});

describe("insertion et maisons familiales rurales sur les territoires", () => {
  let dep: DonneesTerritoire;
  let aca: DonneesTerritoire;
  let region: DonneesTerritoire;
  let france: DonneesTerritoire;
  let commune: DonneesTerritoire;
  beforeAll(async () => {
    const db = await dbTest();
    const dossier = await mkdtemp(join(tmpdir(), "obs-territoire-mfr-"));
    const avant = process.env.OBS_CONTOURS;
    process.env.OBS_CONTOURS = join(FIXTURES, "contours");
    try {
      const fiches = await assemblerFiches(db, manifestTest(dossier), {}, new Date("2026-11-23T02:17:00Z"));
      const sortie = join(dossier, "data");
      await exporterTerritoires(fiches.filter((f) => f.disparuLe === null), db, sortie, 2025);
      const lire = (chemin: string): Promise<DonneesTerritoire> => Bun.file(join(sortie, chemin)).json();
      [dep, aca, region, france, commune] = await Promise.all([
        lire("departements/44.json"), lire("academies/17.json"), lire("regions/52.json"), lire("france.json"), lire("communes/44150.json"),
      ]);
    } finally {
      if (avant === undefined) delete process.env.OBS_CONTOURS;
      else process.env.OBS_CONTOURS = avant;
      await rm(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  test("département : compte et liste des MFR, triée par nom ; aucune synthèse de famille mfr", () => {
    expect(dep.mfr!.compte).toBe(3);
    expect(dep.mfr!.liste.map((l) => l.uai).sort()).toEqual(["0440400C", "0440401D", "0440404G"]);
    const noms = dep.mfr!.liste.map((l) => l.nom);
    expect(noms).toEqual([...noms].sort((a, b) => a.localeCompare(b, "fr")));
    expect(dep.mfr!.liste.find((l) => l.uai === "0440400C")).toMatchObject({
      nom: "Maison Familiale Rurale de Saint-Aubin", commune: "Saint-Aubin", codeCommune: "44150",
      publics: { eleves: true, apprentis: true, adultes: false },
    });
    expect("mfr" in dep.familles).toBe(false);
  });

  test("listes : résumé d'insertion de chaque ligne", () => {
    // 0440006F est rangé dans la famille lpo par les fixtures
    expect(dep.familles.lpo!.liste.find((l) => l.uai === "0440006F")!.insertion).toEqual({
      source: "inserjeunes_pro", cumul: "2023-2024", poursuite: 38, emploi6: 52, vaEmploi6: 3,
    });
    expect(dep.familles.legt!.liste.find((l) => l.uai === "0440003C")!.insertion).not.toBeNull();
  });

  test("académie, région et France : compte seulement, liste vide", () => {
    for (const t of [aca, region, france]) {
      expect(t.mfr).toEqual({ compte: 3, liste: [] });
      expect("mfr" in t.familles).toBe(false);
    }
  });

  test("commune : liste des MFR de la commune", () => {
    expect(commune.mfr!.liste.map((l) => l.uai)).toContain("0440400C");
  });

  test("CSV du département : colonnes d'insertion, lignes des MFR avec la famille mfr", () => {
    const [entete, ...lignes] = csvTerritoire(dep).trim().split("\n");
    const cols = entete!.split(";");
    for (const c of ["poursuite_etudes", "emploi_6_mois", "va_emploi_6_mois", "cumul_insertion"]) expect(cols).toContain(c);
    const cellule = (ligne: string, col: string) => ligne.split(";")[cols.indexOf(col)];
    const lp = lignes.find((l) => l.startsWith("0440006F;"))!;
    expect(["poursuite_etudes", "emploi_6_mois", "va_emploi_6_mois", "cumul_insertion"].map((c) => cellule(lp, c))).toEqual(["38", "52", "3", "2023-2024"]);
    const mfr = lignes.find((l) => l.startsWith("0440400C;"))!;
    expect(cellule(mfr, "famille")).toBe("mfr");
    expect(cellule(mfr, "secteur")).toBe("prive_sous_contrat");
  });
});

describe("centres de formation d'apprentis sur les territoires", () => {
  let dep: DonneesTerritoire;
  let aca: DonneesTerritoire;
  let region: DonneesTerritoire;
  let france: DonneesTerritoire;
  let communes: DonneesTerritoire[];
  let retenuesAvecCfa: string[];
  let retenuesSansCfa: string[];
  beforeAll(async () => {
    const db = await dbTest();
    const dossier = await mkdtemp(join(tmpdir(), "obs-territoire-cfa-"));
    const avant = process.env.OBS_CONTOURS;
    process.env.OBS_CONTOURS = join(FIXTURES, "contours");
    try {
      const fiches = await assemblerFiches(db, manifestTest(dossier), {}, new Date("2026-11-23T02:17:00Z"));
      const modele = fiches.find((f) => f.uai === "0442000A")!;
      // CFA disparu du dernier cumul : page conservée, mais absent des comptes et des listes
      const disparu = { ...modele, uai: "0442999Z", nom: "CFA disparu de Loire-Atlantique", disparuLe: "2026-11-01" };
      const sortie = join(dossier, "data");
      const toutes = [...fiches.filter((f) => f.disparuLe === null), disparu];
      await exporterTerritoires(toutes, db, sortie, 2025);
      const lire = (chemin: string): Promise<DonneesTerritoire> => Bun.file(join(sortie, chemin)).json();
      [dep, aca, region, france] = await Promise.all([
        lire("departements/44.json"), lire("academies/17.json"), lire("regions/52.json"), lire("france.json"),
      ]);
      communes = await Promise.all((await readdir(join(sortie, "communes"))).map((n) => lire(`communes/${n}`)));
      retenuesAvecCfa = [...communesRetenues(toutes).keys()].sort();
      retenuesSansCfa = [...communesRetenues(toutes.filter((f) => f.famille !== "cfa")).keys()].sort();
    } finally {
      if (avant === undefined) delete process.env.OBS_CONTOURS;
      else process.env.OBS_CONTOURS = avant;
      await rm(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  test("département : compte et liste triée par nom ; commune absente conservée à null, résumé d'insertion rempli", () => {
    expect(dep.cfa!.compte).toBe(2);
    expect(dep.cfa!.liste.map((l) => l.uai)).toEqual(["0440403F", "0442000A"]); // « CFA agricole » avant « CFA Exemple… »
    expect(dep.cfa!.liste.find((l) => l.uai === "0442000A")).toEqual({
      uai: "0442000A", nom: "CFA Exemple de Loire-Atlantique", commune: null,
      insertion: { source: "inserjeunes_cfa", cumul: "2023-2024", poursuite: 15, emploi6: 66, vaEmploi6: 3 },
    });
    expect(dep.cfa!.liste.find((l) => l.uai === "0440403F")!.commune).toBe("Nantes");
    expect("cfa" in dep.familles).toBe(false);
  });

  test("académie, région et France : compte seul, liste vide ; un CFA disparu n'est pas compté", () => {
    expect(aca.cfa).toEqual({ compte: 2, liste: [] });
    expect(region.cfa).toEqual({ compte: 2, liste: [] });
    expect(france.cfa).toEqual({ compte: 3, liste: [] }); // 0440403F, 0442000A et 6200001A (Corse)
    expect(dep.cfa!.liste.map((l) => l.uai)).not.toContain("0442999Z");
  });

  test("communes : aucune clé cfa, aucune page ni seuil ajoutés par un CFA", () => {
    expect(communes.length).toBeGreaterThan(0);
    for (const c of communes) expect("cfa" in c).toBe(false);
    expect(retenuesAvecCfa).toEqual(retenuesSansCfa);
  });

  test("CSV du département : une ligne par CFA, famille cfa, secteur vide, commune vide si null, insertion remplie", () => {
    const [entete, ...lignes] = csvTerritoire(dep).trim().split("\n");
    const cols = entete!.split(";");
    const cellule = (ligne: string, col: string) => ligne.split(";")[cols.indexOf(col)];
    expect(lignes.filter((l) => cellule(l, "famille") === "cfa").map((l) => l.split(";")[0])).toEqual(["0440403F", "0442000A"]);
    const sans = lignes.find((l) => l.startsWith("0442000A;"))!;
    expect(["famille", "secteur", "commune"].map((c) => cellule(sans, c))).toEqual(["cfa", "", ""]);
    expect(["poursuite_etudes", "emploi_6_mois", "va_emploi_6_mois", "cumul_insertion"].map((c) => cellule(sans, c))).toEqual(["15", "66", "3", "2023-2024"]);
    expect(cellule(lignes.find((l) => l.startsWith("0440403F;"))!, "commune")).toBe("Nantes");
    expect(csvTerritoire(dep)).not.toMatch(/undefined|null/);
  });
});
