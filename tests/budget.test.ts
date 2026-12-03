import { describe, expect, test } from "bun:test";
import { collectiviteDuBudget, fonctionNormalisee } from "../pipeline/src/budget.ts";
import { dbTest } from "./aide.ts";

describe("collectiviteDuBudget", () => {
  const l = (categ: string, ndept: string | null, cregi: string | null, lbudg: string) => ({ categ, ndept, cregi, lbudg });

  test("un cas par catégorie", () => {
    expect(collectiviteDuBudget(l("DEPT", "044", "052", "DEP LOIRE-ATLANTIQUE"))).toBe("dep-44");
    expect(collectiviteDuBudget(l("DEPT", "001", "084", "DEP AIN"))).toBe("dep-01");
    expect(collectiviteDuBudget(l("DEPT", "067", "044", "COLLECTIVITE EUROPEENNE D'ALSACE"))).toBe("cea");
    expect(collectiviteDuBudget(l("DEPT", "106", "106", "DEP MAYOTTE"))).toBe("dep-976");
    expect(collectiviteDuBudget(l("DEPT", "101", "101", "DEP GUADELOUPE"))).toBe("dep-971");
    expect(collectiviteDuBudget(l("REG", "044", "052", "REG PAYS-DE-LA-LOIRE"))).toBe("reg-52");
    expect(collectiviteDuBudget(l("REG", "101", "101", "REG GUADELOUPE"))).toBe("reg-01");
    expect(collectiviteDuBudget(l("REG", "104", "104", "REG REUNION"))).toBe("reg-04");
    expect(collectiviteDuBudget(l("ML", "069", "084", "MET DE LYON"))).toBe("ml-lyon");
    expect(collectiviteDuBudget(l("PARIS", "075", "011", "VILLE DE PARIS"))).toBe("paris");
    expect(collectiviteDuBudget(l("CTU", "02A", "094", "COLLECTIVITE DE CORSE"))).toBe("ctu-corse");
    expect(collectiviteDuBudget(l("CTU", "103", "103", "CTU COLL TERRITORIALE MARTINIQUE"))).toBe("ctu-martinique");
    expect(collectiviteDuBudget(l("CTU", "102", "102", "CTU Guyane"))).toBe("ctu-guyane");
  });

  test("codes DGFiP de l'outre-mer : 102 Guyane, 103 Martinique (pas dans l'ordre INSEE)", () => {
    expect(collectiviteDuBudget(l("DEPT", "102", "102", "DEP X"))).toBe("dep-973");
    expect(collectiviteDuBudget(l("DEPT", "103", "103", "DEP X"))).toBe("dep-972");
    expect(collectiviteDuBudget(l("REG", "102", "102", "REG X"))).toBe("reg-03");
    expect(collectiviteDuBudget(l("REG", "103", "103", "REG X"))).toBe("reg-02");
    expect(collectiviteDuBudget(l("REG", "106", "106", "REG X"))).toBe("reg-06");
  });

  test("communes : code INSEE = département DGFiP sans son 0 + insee ; outre-mer 97 + insee ; Paris pour ses écoles", () => {
    const c = (ndept: string, insee: string | null, lbudg: string) => ({ categ: "Commune", ndept, cregi: null, lbudg, insee });
    expect(collectiviteDuBudget(c("044", "109", "NANTES"))).toBe("com-44109");
    expect(collectiviteDuBudget(c("02A", "004", "AJACCIO"))).toBe("com-2A004");
    expect(collectiviteDuBudget(c("101", "101", "ABYMES"))).toBe("com-97101");
    expect(collectiviteDuBudget(c("102", "302", "CAYENNE"))).toBe("com-97302");
    expect(collectiviteDuBudget(c("106", "611", "MAMOUDZOU"))).toBe("com-97611");
    expect(collectiviteDuBudget(c("044", null, "SANS CODE"))).toBeNull();
    expect(collectiviteDuBudget(c("044", "1", "CODE COURT"))).toBeNull();
    // Syndicats (SIVOS…) : regroupés, jamais attribués à une commune.
    expect(collectiviteDuBudget({ categ: "SYND", ndept: "044", cregi: "052", lbudg: "SIVOS X" })).toBe("syndicats");
  });

  test("collectivité inconnue : null", () => {
    expect(collectiviteDuBudget(l("CTU", "199", "199", "CTU ILE INCONNUE"))).toBeNull();
    expect(collectiviteDuBudget(l("REG", null, "999", "REG X"))).toBeNull();
    expect(collectiviteDuBudget(l("COM", "044", "052", "COMMUNE"))).toBeNull();
  });
});

describe("fonctionNormalisee", () => {
  test("221, 222, 223 et 22", () => {
    expect(fonctionNormalisee("93221")).toBe("221");
    expect(fonctionNormalisee("90222")).toBe("222");
    expect(fonctionNormalisee("223")).toBe("223");
    expect(fonctionNormalisee("9322")).toBe("22");
    expect(fonctionNormalisee("22")).toBe("22");
    expect(fonctionNormalisee("24")).toBe("24");
    expect(fonctionNormalisee("9324")).toBe("24");
    expect(fonctionNormalisee("9024")).toBe("24");
    expect(fonctionNormalisee("924")).toBeNull();
    expect(fonctionNormalisee("922")).toBeNull();
    expect(fonctionNormalisee("932")).toBeNull();
    expect(fonctionNormalisee("2210")).toBeNull();
    expect(fonctionNormalisee("81")).toBeNull();
  });

  test("écoles : 21 et ses sous-fonctions (211, 212, 213, détails locaux), seules ou préfixées, deviennent « 21 »", () => {
    for (const f of ["21", "211", "212", "213", "2121", "21101", "90211", "93212", "93213", "9021"]) expect(fonctionNormalisee(f)).toBe("21");
    // Services communs de l'enseignement (20, 201), seuls ou préfixés : « 20 ». Administration générale (020) : rien.
    for (const f of ["20", "201", "9020", "93201"]) expect(fonctionNormalisee(f)).toBe("20");
    for (const f of ["2", "020", "920", "251", "252", "281", "93281", "2210"]) expect(fonctionNormalisee(f)).toBeNull();
    expect(fonctionNormalisee("221")).toBe("221");
    expect(fonctionNormalisee("93221")).toBe("221");
  });
});

describe("balances normalisées", () => {
  const postes = async (collectivite: string, exercice: number, niveau?: string) => {
    const db = await dbTest();
    const r = await db.sql<{ niveau: string; secteur: string; poste: string; montant: number }>(
      `select niveau, secteur, poste, montant from budget_postes where collectivite = ? and exercice = ?
       ${niveau ? `and niveau = '${niveau}'` : ""} order by niveau, secteur, poste`,
      [collectivite, exercice],
    );
    return Object.fromEntries(r.map((x) => [`${x.niveau}/${x.secteur}/${x.poste}`, x.montant]));
  };

  test("M52 puis M57 : même total public et privé", async () => {
    const attendu = {
      "colleges/public/fonctionnement_hors_personnel": 9_500_000,
      "colleges/public/personnel": 2_000_000,
      "colleges/public/investissement": 1_000_000,
      "colleges/prive/fonctionnement": 16_000_000,
      "colleges/prive/investissement": 700_000,
    };
    expect(await postes("dep-44", 2023)).toEqual(attendu);
    expect(await postes("dep-44", 2024)).toEqual(attendu);
  });

  test("M57 655122 (dotations aux lycées privés) en fonction 221 : contribution aux collèges privés", async () => {
    // Corrèze et Nièvre 2024 imputent leur forfait des collèges privés au compte des lycées privés.
    expect(await postes("dep-19", 2024)).toEqual({
      "colleges/prive/fonctionnement": 900_000,
      "colleges/public/fonctionnement_hors_personnel": 3_000_000,
    });
  });

  test("opérations d'ordre, amortissements et emprunts exclus", async () => {
    const db = await dbTest();
    const [ordre] = await db.sql<{ montant: number }>(
      "select montant from budget_lignes where collectivite = 'dep-44' and exercice = 2023 and compte = '6068'",
    );
    expect(ordre!.montant).toBe(500_000); // 600 000 − 100 000 d'ordre
    // 675, 676 (cessions) et 166 (emprunt) sont présents dans la fixture et exclus
    const [bruts] = await db.sql<{ n: number }>(
      "select count(*)::int as n from budget_lignes where collectivite = 'dep-44' and exercice = 2023 and compte in ('675', '676', '166')",
    );
    expect(bruts!.n).toBe(3);
    const [total] = await db.sql<{ t: number }>("select sum(montant) as t from budget_postes where collectivite = 'dep-44' and exercice = 2023");
    expect(total!.t).toBe(29_200_000); // sans 6811 (300 000) ni 1641 (400 000)
  });

  test("région : 222 public, 223 privé, codes préfixés et nus additionnés de la même façon", async () => {
    expect(await postes("reg-52", 2023)).toEqual({
      "lycees/public/fonctionnement_hors_personnel": 1_000_000,
      "lycees/public/personnel": 400_000,
      "lycees/public/investissement": 500_000,
      "lycees/prive/fonctionnement": 300_000,
    });
    expect(await postes("reg-93", 2023)).toEqual({
      "lycees/public/fonctionnement_hors_personnel": 750_000,
      "lycees/prive/fonctionnement": 100_000,
    });
  });

  test("Corse : collèges et lycées dans la même collectivité, niveaux séparés", async () => {
    expect(await postes("ctu-corse", 2023)).toEqual({
      "colleges/public/fonctionnement_hors_personnel": 700_000,
      "lycees/public/fonctionnement_hors_personnel": 400_000,
    });
  });

  test("personnel en 0201 : aucune ligne de personnel, jamais 0", async () => {
    expect(await postes("dep-35", 2023)).toEqual({ "colleges/public/fonctionnement_hors_personnel": 1_000_000 });
  });

  test("fonction non détaillée : présente dans budget_non_detaille, absente de budget_postes", async () => {
    const db = await dbTest();
    const nd = await db.sql("select exercice::int as exercice, niveau from budget_non_detaille where collectivite = 'dep-56' order by 1");
    expect(nd).toEqual([{ exercice: 2023, niveau: "colleges" }, { exercice: 2024, niveau: "colleges" }]);
    expect(await db.sql("select 1 from budget_postes where collectivite = 'dep-56'")).toEqual([]);
    expect(await db.sql("select 1 from budget_non_detaille where collectivite = 'dep-44'")).toEqual([]);
  });

  test("cités scolaires (fonction 24) : budget_cites additionne le retenu, budget_postes inchangé", async () => {
    const db = await dbTest();
    const c = await db.sql<{ exercice: number; collectivite: string; montant: number }>(
      "select exercice::int as exercice, collectivite, montant from budget_cites order by 1, 2",
    );
    expect(c).toEqual([{ exercice: 2024, collectivite: "dep-44", montant: 500_000 }]); // 9324 fonctionnement + 9024 investissement, sans 6811
    // budget_postes ne contient jamais la fonction 24 : les totaux de dep-44 2024 restent ceux du test M52 puis M57
    const [t] = await db.sql<{ t: number }>("select sum(montant) as t from budget_postes where collectivite = 'dep-44' and exercice = 2024");
    expect(t!.t).toBe(29_200_000);
  });

  test("budget sans libellé (lbudg nul) : ni perdu ni inconnu", async () => {
    const db = await dbTest();
    expect(await postes("dep-49", 2024)).toEqual({ "colleges/public/fonctionnement_hors_personnel": 5 });
    expect(await db.sql("select 1 from budget_inconnus where ident = '49000000100'")).toEqual([]);
  });

  test("commune : écoles publiques, sans les contributions obligatoires (6558) ni les subventions 2042, M14 puis M57", async () => {
    expect(await postes("com-44109", 2023)).toEqual({
      "ecoles/public/fonctionnement_hors_personnel": 202_000,
      "ecoles/public/personnel": 1_010_000,
      "ecoles/public/investissement": 50_500,
    });
    // 2024 : 6068 (152 400) + 60612 (50 800) ; 6558, 2042, 6811 et la restauration (281) exclus.
    expect(await postes("com-44109", 2024)).toEqual({
      "ecoles/public/fonctionnement_hors_personnel": 203_200,
      "ecoles/public/personnel": 1_016_000,
      "ecoles/public/investissement": 254_000,
    });
  });

  test("Ville de Paris : ses écoles sont celles de la commune 75056 ; ses collèges restent à « paris »", async () => {
    expect(await postes("com-75056", 2024)).toEqual({ "ecoles/public/fonctionnement_hors_personnel": 700_000 });
    expect(Object.keys(await postes("paris", 2024)).every((k) => k.startsWith("colleges/"))).toBe(true);
  });

  test("syndicats : dans les lignes, jamais dans les postes ni dans les budgets non identifiés", async () => {
    const db = await dbTest();
    const [s] = await db.sql<{ t: number }>("select sum(montant) as t from budget_lignes where collectivite = 'syndicats' and exercice = 2024");
    expect(s!.t).toBe(80_000);
    expect(await db.sql("select 1 from budget_postes where collectivite = 'syndicats'")).toEqual([]);
    expect(await db.sql("select 1 from budget_inconnus where lbudg like 'SIVOS%'")).toEqual([]);
  });

  test("départements et régions inchangés par les lignes des communes", async () => {
    const db = await dbTest();
    const r = await db.sql<{ niveau: string; n: number }>(
      "select niveau, count(distinct collectivite)::int as n from budget_postes where collectivite not like 'com-%' group by 1 order by 1",
    );
    expect(r.map((x) => x.niveau)).toEqual(["colleges", "lycees"]);
    expect(await db.sql("select 1 from budget_postes where niveau = 'ecoles' and collectivite not like 'com-%'")).toEqual([]);
  });

  test("budgets non identifiés listés à part", async () => {
    const db = await dbTest();
    const r = await db.sql<{ exercice: number; lbudg: string }>("select exercice::int as exercice, lbudg from budget_inconnus");
    expect(r).toEqual([{ exercice: 2024, lbudg: "CTU ILE INCONNUE" }]);
    expect(await db.sql("select 1 from budget_lignes where collectivite is null")).toEqual([]);
  });
});

describe("budget_contributions", () => {
  const ligne = async (collectivite: string, exercice: number) => {
    const db = await dbTest();
    return (await db.sql<{ verse: number | null; recu: number | null }>(
      "select verse, recu from budget_contributions where collectivite = ? and exercice = ?", [collectivite, exercice]))[0];
  };
  test("Nantes 2024 : 6558 en 212 et 201, 74748 reçu ; 6558 en 020 ignoré", async () => {
    expect(await ligne("com-44109", 2024)).toEqual({ verse: 320_000, recu: 40_000 });
  });
  test("Nantes 2023 : présente, sans ces comptes", async () => {
    expect(await ligne("com-44109", 2023)).toEqual({ verse: null, recu: null });
  });
  test("Paris : 93213 rattaché à la commune 75056, collèges (93221) exclus", async () => {
    expect(await ligne("com-75056", 2024)).toEqual({ verse: 500_000, recu: null });
    expect(await ligne("paris", 2024)).toBeUndefined();
  });
  test("syndicats et départements : aucune ligne", async () => {
    const db = await dbTest();
    expect(await db.sql("select 1 from budget_contributions where collectivite not like 'com-%'")).toEqual([]);
  });
});
