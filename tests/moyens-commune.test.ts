import { describe, expect, test } from "bun:test";
import { lignesResumeMoyensCommune, resumeMoyensCommune, tableauMoyensCommune } from "../site/src/lib/moyens-commune.ts";
import { montantContribution } from "../site/src/lib/contributions.ts";
import { entier, euros, FINE } from "../shared/src/format.ts";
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
    expect("total" in r).toBe(false);
    expect(r.recu).toBe(500);
    expect(r.eleves).toEqual({ public: 19_800, prive: 8_300 });
    expect(r.priveNonRattache).toBe(false);
    expect(r.absencePublic).toBeNull();
  });
  test("personnel non rattaché : hors personnel", () => {
    const r = resumeMoyensCommune(budget({ avec: m(null, "personnel_non_rattache"), hors: m(4_000_000), verse: 1_000_000 }))!;
    expect(r.public).toEqual({ montant: 4_000_000, horsPersonnel: true });
  });
  test("sans école privée : autres communes", () => {
    expect(resumeMoyensCommune(budget({ verse: 300_000, sansEcolePrivee: true }))!.verse?.vers).toBe("autres_communes");
  });
  test("pas de versé, élèves du privé : non rattaché", () => {
    const r = resumeMoyensCommune(budget({ eleves: { public: 100, prive: 273 } }))!;
    expect(r.verse).toBeNull();
    expect(r.priveNonRattache).toBe(true);
  });
  test("pas de versé, pas d'élèves du privé", () => {
    const r = resumeMoyensCommune(budget({ eleves: { public: 100, prive: null } }))!;
    expect(r.priveNonRattache).toBe(false);
    expect(r.eleves).toEqual({ public: 100, prive: null });
  });
  test("élèves absents : null", () => {
    expect(resumeMoyensCommune(budget({ eleves: null }))!.eleves).toBeNull();
  });
  test("public absent", () => {
    const r = resumeMoyensCommune(budget({ avec: m(null, "commune_fusionnee_apres_exercice"), hors: m(null, "commune_fusionnee_apres_exercice"), verse: 1 }))!;
    expect(r.public).toBeNull();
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

  test("versé au privé : sept lignes, aucune ligne de total", () => {
    const l = lignes({ verse: 6_800_000 });
    expect(l).toHaveLength(7);
    expect(l.some((x) => x.libelle.includes("Dépenses de fonctionnement pour les écoles"))).toBe(false);
    expect(l[5]!.libelle).toBe(L.versePrive);
    expect(l[5]!.total).toEqual({ texte: euros(6_800_000), absent: false });
    expect(l[5]!.parEleve).toEqual({ texte: "—", absent: false });
  });
  test("pas de versé avec élèves du privé : versé non rattaché", () => {
    const l = lignes({ eleves: { public: 100, prive: 273 } });
    expect(l[5]!.total).toEqual({ texte: LIBELLES_MOYENS_COMMUNE.priveNonRattache, absent: true });
  });
  test("pas de versé, pas d'élèves du privé : tiret", () => {
    expect(versee({ eleves: { public: 100, prive: null } }).total).toEqual({ texte: "—", absent: false });
  });
  test("versé ≤ 0 : pas de versé", () => {
    const l = lignes({ verse: -100, eleves: { public: 100, prive: null } });
    expect(l[5]!.total).toEqual({ texte: "—", absent: false });
  });
  test("sansEcolePrivee : libellés autres communes", () => {
    const l = lignes({ verse: 300_000, sansEcolePrivee: true });
    expect(l[5]!.libelle).toBe(L.verseAutresCommunes);
    const sans = lignes({ sansEcolePrivee: true });
    expect(sans[5]!.libelle).toBe(L.verseAutresCommunes);
  });
  test("reçu null : ligne présente, tiret", () => {
    const l = lignes({ recu: null });
    expect(l[6]!.libelle).toBe(L.recu);
    expect(l[6]!.total).toEqual({ texte: "—", absent: false });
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
  test("élèves des deux secteurs null : tirets", () => {
    const r = resumeMoyensCommune(budget({ eleves: { public: null, prive: null } }))!;
    expect(r.eleves).toEqual({ public: null, prive: null });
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

describe("tableauMoyensCommune", () => {
  const L = LIBELLES_MOYENS_COMMUNE;
  test("une colonne par exercice, du plus ancien au plus récent, rentrée N − 1", () => {
    const t = tableauMoyensCommune(budget({ verse: 6_800_000 }))!;
    expect(t.exercices).toEqual([{ exercice: 2023, rentree: 2022 }, { exercice: 2024, rentree: 2023 }]);
    expect(t.lignes.map((l) => l.libelle)).toEqual([
      L.lignes.elevesPublic, L.lignes.elevesPrive, L.lignes.avecPersonnel, L.lignes.horsPersonnel,
      L.lignes.investissement, L.lignes.versePrive, L.lignes.recu,
    ]);
    for (const l of t.lignes) expect(l.cellules).toHaveLength(2);
  });
  test("montants : total et montant par élève dans la même cellule", () => {
    const t = tableauMoyensCommune(budget({ verse: 6_800_000 }))!;
    expect(t.lignes[2]!.cellules[1]).toEqual({ texte: euros(61_000_000), absent: false, parEleve: L.parEleve(`${entier(61_000)}${FINE}€`) });
    expect(t.lignes[2]!.cellules[0]).toEqual({ texte: euros(1), absent: false, parEleve: L.parEleve(`${entier(0.001)}${FINE}€`) });
  });
  test("élèves, versé et reçu : sans montant par élève ; élèves d'une rentrée absente : tiret", () => {
    const t = tableauMoyensCommune(budget({ verse: 6_800_000 }))!;
    expect(t.lignes[0]!.cellules).toEqual([{ texte: "—", absent: false, parEleve: null }, { texte: entier(19_800), absent: false, parEleve: null }]);
    expect(t.lignes[5]!.cellules.map((c) => c.texte)).toEqual([euros(1), euros(6_800_000)]);
    expect(t.lignes[5]!.cellules.every((c) => c.parEleve === null)).toBe(true);
    expect(t.lignes[6]!.cellules.map((c) => c.texte)).toEqual([euros(1), euros(500)]);
  });
  test("montant absent : l'absence une seule fois, pas de montant par élève répété", () => {
    const t = tableauMoyensCommune(budget({ avec: m(null, "personnel_non_rattache"), verse: 1 }))!;
    const c = t.lignes[2]!.cellules[1]!;
    expect(c.absent).toBe(true);
    expect(c.parEleve).toBeNull();
  });
  test("sans école privée : libellé des autres communes", () => {
    expect(tableauMoyensCommune(budget({ verse: 300_000, sansEcolePrivee: true }))!.lignes[5]!.libelle).toBe(L.lignes.verseAutresCommunes);
  });
  test("pas de budget écoles : null", () => {
    expect(tableauMoyensCommune(budget({ ecoles: false }))).toBeNull();
  });
});
