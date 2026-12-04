import { describe, expect, test } from "bun:test";
import { lignesResumeMoyensCommune, resumeMoyensCommune } from "../site/src/lib/moyens-commune.ts";
import { montantContribution } from "../site/src/lib/contributions.ts";
import { euros } from "../shared/src/format.ts";
import { LIBELLES_MOYENS_COMMUNE } from "../shared/src/libelles.ts";
import type { BudgetTerritoire, ExerciceBudget, MontantBudget, StatutBudget } from "../shared/src/donnees.ts";

const m = (total: number | null, statut: StatutBudget = "ok"): MontantBudget => ({ total, parEleve: total === null ? null : total / 1000, statut });

function exercice(n: number, avec: MontantBudget, hors: MontantBudget): ExerciceBudget {
  return {
    exercice: n, rentree: n - 1, source: "budget_" + n as never, eleves: { public: 1, prive: 1 } as never,
    public: { avecPersonnel: avec, horsPersonnel: hors, investissement: m(1) },
    prive: { fonctionnement: m(null, "non_disponible"), investissement: m(null, "non_disponible") },
    citesScolaires: null,
  };
}

function budget(o: {
  avec?: MontantBudget; hors?: MontantBudget; verse?: number | null; sansEcolePrivee?: boolean;
  eleves?: { public: number | null; prive: number | null } | null; ecoles?: boolean;
  recu?: number | null; statut?: "publie" | "non_publie" | "fusionnee";
}): BudgetTerritoire {
  const ex = [exercice(2023, m(1), m(1)), exercice(2024, o.avec ?? m(61_000_000), o.hors ?? m(10_000_000))];
  return {
    collectivites: o.ecoles === false ? [] : [{ id: "commune-x" as never, libelle: "X", niveau: "ecoles", exercices: ex, mentions: [] }],
    france: [],
    contributions: {
      exercices: [{ exercice: 2023, statut: "publie", verse: 1, recu: 1 }, { exercice: 2024, statut: o.statut ?? "publie", verse: o.verse ?? null, recu: o.recu === undefined ? 500 : o.recu }],
      sansEcolePrivee: o.sansEcolePrivee ?? false,
    },
    elevesEcoles: o.eleves === null ? [] : [{ rentree: 2023, ...(o.eleves ?? { public: 19_800, prive: 8_300 }) }],
  };
}

describe("resumeMoyensCommune", () => {
  test("public avec personnel, versé au privé, élèves", () => {
    const r = resumeMoyensCommune(budget({ verse: 6_800_000 }))!;
    expect(r.exercice).toBe(2024);
    expect(r.rentree).toBe(2023);
    expect(r.public).toEqual({ montant: 61_000_000, horsPersonnel: false });
    expect(r.verse).toEqual({ montant: 6_800_000, vers: "prive" });
    expect(r.total).toBe(67_800_000);
    expect(r.recu).toBe(500);
    expect(r.eleves).toEqual({ public: 19_800, prive: 8_300, total: 28_100 });
    expect(r.priveNonRattache).toBe(false);
    expect(r.absencePublic).toBeNull();
  });
  test("personnel non rattaché : hors personnel", () => {
    const r = resumeMoyensCommune(budget({ avec: m(null, "personnel_non_rattache"), hors: m(4_000_000), verse: 1_000_000 }))!;
    expect(r.public).toEqual({ montant: 4_000_000, horsPersonnel: true });
    expect(r.total).toBe(5_000_000);
  });
  test("sans école privée : autres communes", () => {
    expect(resumeMoyensCommune(budget({ verse: 300_000, sansEcolePrivee: true }))!.verse?.vers).toBe("autres_communes");
  });
  test("pas de versé, élèves du privé : non rattaché", () => {
    const r = resumeMoyensCommune(budget({ eleves: { public: 100, prive: 273 } }))!;
    expect(r.verse).toBeNull();
    expect(r.priveNonRattache).toBe(true);
    expect(r.total).toBe(61_000_000);
  });
  test("pas de versé, pas d'élèves du privé", () => {
    const r = resumeMoyensCommune(budget({ eleves: { public: 100, prive: null } }))!;
    expect(r.priveNonRattache).toBe(false);
    expect(r.eleves?.total).toBe(100);
  });
  test("élèves absents : null", () => {
    expect(resumeMoyensCommune(budget({ eleves: null }))!.eleves).toBeNull();
  });
  test("public absent : pas de total", () => {
    const r = resumeMoyensCommune(budget({ avec: m(null, "commune_fusionnee_apres_exercice"), hors: m(null, "commune_fusionnee_apres_exercice"), verse: 1 }))!;
    expect(r.public).toBeNull();
    expect(r.total).toBeNull();
    expect(r.absencePublic).toBeTruthy();
  });
  test("pas de budget écoles : null", () => {
    expect(resumeMoyensCommune(budget({ ecoles: false }))).toBeNull();
  });
});

describe("lignesResumeMoyensCommune", () => {
  const lignes = (o: Parameters<typeof budget>[0]) => lignesResumeMoyensCommune(resumeMoyensCommune(budget(o))!);
  const L = LIBELLES_MOYENS_COMMUNE.lignes;
  const versee = (o: Parameters<typeof budget>[0]) => lignes(o)[5]!;

  test("versé au privé : huit lignes, total « public et privé »", () => {
    const l = lignes({ verse: 6_800_000 });
    expect(l).toHaveLength(8);
    expect(l[5]!.libelle).toBe(L.versePrive);
    expect(l[5]!.total).toEqual({ texte: euros(6_800_000), absent: false });
    expect(l[5]!.parEleve).toEqual({ texte: "—", absent: false });
    expect(l[7]!.libelle).toBe(L.total);
    expect(l[7]!.total).toEqual({ texte: euros(67_800_000), absent: false });
  });
  test("pas de versé avec élèves du privé : versé non rattaché, total public", () => {
    const l = lignes({ eleves: { public: 100, prive: 273 } });
    expect(l[5]!.total).toEqual({ texte: LIBELLES_MOYENS_COMMUNE.priveNonRattache, absent: true });
    expect(l[7]!.libelle).toBe(L.totalPublic);
  });
  test("pas de versé, pas d'élèves du privé : tiret", () => {
    expect(versee({ eleves: { public: 100, prive: null } }).total).toEqual({ texte: "—", absent: false });
  });
  test("versé ≤ 0 : pas de versé", () => {
    const l = lignes({ verse: -100, eleves: { public: 100, prive: null } });
    expect(l[5]!.total).toEqual({ texte: "—", absent: false });
    expect(l[7]!.libelle).toBe(L.totalPublic);
  });
  test("sansEcolePrivee : libellés autres communes", () => {
    const l = lignes({ verse: 300_000, sansEcolePrivee: true });
    expect(l[5]!.libelle).toBe(L.verseAutresCommunes);
    expect(l[7]!.libelle).toBe(L.totalAutresCommunes);
    const sans = lignes({ sansEcolePrivee: true });
    expect(sans[5]!.libelle).toBe(L.verseAutresCommunes);
    expect(sans[7]!.libelle).toBe(L.totalPublic);
  });
  test("reçu null : ligne présente, tiret", () => {
    const l = lignes({ recu: null });
    expect(l[6]!.libelle).toBe(L.recu);
    expect(l[6]!.total).toEqual({ texte: "—", absent: false });
  });
  test("public hors personnel : suffixe au libellé du total", () => {
    const l = lignes({ avec: m(null, "personnel_non_rattache"), hors: m(4_000_000), verse: 1_000_000 });
    expect(l[7]!.libelle).toBe(L.total + L.horsPersonnelSuffixe);
  });
  test("contributions non publiées : absence dans versé et reçu", () => {
    const l = lignes({ statut: "non_publie", recu: null, eleves: { public: 100, prive: 273 } });
    const texte = montantContribution(null, "non_publie");
    expect(l[5]!.total).toEqual({ texte, absent: true });
    expect(l[6]!.total).toEqual({ texte, absent: true });
  });
  test("commune fusionnée : mention de fusion", () => {
    expect(versee({ statut: "fusionnee" }).total).toEqual({ texte: montantContribution(null, "fusionnee"), absent: true });
  });
  test("public absent : total absent avec son texte", () => {
    const l = lignes({ avec: m(null, "commune_fusionnee_apres_exercice"), hors: m(null, "commune_fusionnee_apres_exercice"), verse: 1 });
    expect(l[7]!.total.absent).toBe(true);
    expect(l[7]!.total.texte).not.toBe("");
  });
  test("élèves des deux secteurs null : tirets, total null", () => {
    const r = resumeMoyensCommune(budget({ eleves: { public: null, prive: null } }))!;
    expect(r.eleves?.total).toBeNull();
    const l = lignesResumeMoyensCommune(r);
    expect(l[0]!.total.texte).toBe("—");
    expect(l[1]!.total.texte).toBe("—");
  });
  test("statut des contributions et sansEcolePrivee exposés", () => {
    const r = resumeMoyensCommune(budget({ statut: "fusionnee", sansEcolePrivee: true }))!;
    expect(r.statutContributions).toBe("fusionnee");
    expect(r.sansEcolePrivee).toBe(true);
  });
});
