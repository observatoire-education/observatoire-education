import { expect, test } from "bun:test";
import type { ChiffresFiche } from "@obs/quotidien/regles/fiche";
import { chercherEtablissements, constatsDeLEtablissement, etablissement } from "@obs/quotidien/serveur/depot";
import { anneeScolaire, ficheEtablissement } from "@obs/quotidien/serveur/fiche-etablissement";
import { vacancesParAcademie } from "@obs/quotidien/referentiel/calendrier-api";
import { sqlReferentiel } from "@obs/quotidien/referentiel/sql";
import type { LigneEtablissement } from "@obs/quotidien/referentiel/etablissement";
import { normaliserRecherche } from "@obs/quotidien/referentiel/etablissement";
import type { LigneCalendrier } from "@obs/quotidien/regles/calendrier";
import fixture from "../fixtures/quotidien/calendrier-nantes-2026-2027.json";
import fixtureEte from "../fixtures/quotidien/calendrier-nantes-ete-2025-2026.json";
import fixtureReunion from "../fixtures/quotidien/calendrier-reunion-2025-2027.json";
import fixtureCorse from "../fixtures/quotidien/calendrier-corse-2025-2027.json";
import { baseDeTest, executerScript, type BaseDeTest } from "./aide-base.ts";

const ligne = (uai: string, nom: string, extra: Partial<LigneEtablissement> = {}): LigneEtablissement => ({
  uai, nom, nomRecherche: normaliserRecherche(`${nom} Nantes`), commune: "Nantes", codeCommune: "44109", dep: "44",
  academie: "Nantes", degre: "second", famille: "college", secteur: "public", internat: false, nbClasses: 4,
  territoire: "metropole", ...extra,
});
const vacancesNantes = vacancesParAcademie([...(fixtureEte as LigneCalendrier[]), ...(fixture as LigneCalendrier[])]);
const vacancesReunion = vacancesParAcademie(fixtureReunion as LigneCalendrier[]);
const vacancesCorse = vacancesParAcademie(fixtureCorse as LigneCalendrier[]);
const TOUT_NULL: ChiffresFiche = {
  heuresPerdues: null, uniteHeures: "heures", fermeturesTotales: null, uniteFermetures: "journees", autresPersonnelsJours: null,
  batimentJours: null, froidPlusHaute: null, chaudPlusBasse: null, transportTrajets: null, internatNuits: null, accueilJours: null,
};
const COLLEGE = "0440001A";

function base(lignes: LigneEtablissement[], vacances = vacancesNantes): BaseDeTest {
  const b = baseDeTest();
  executerScript(b, sqlReferentiel(lignes, vacances, "t1"));
  return b;
}

async function declarer(b: BaseDeTest, id: string, uai: string, type: string, decls: { compte: string; personnel?: boolean; cases: string[]; quantite?: number }[], degre = "second") {
  await b.prepare("insert into constats (id, uai, type, degre, classe, cree_le) values (?, ?, ?, ?, ?, ?)").bind(id, uai, type, degre, "4e B", "t").run();
  for (const d of decls) {
    await b.prepare("insert into declarations (constat_id, compte, personnel, cases, quantite, cree_le, modifie_le) values (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, d.compte, d.personnel ? 1 : 0, JSON.stringify(d.cases), d.quantite ?? null, "t", "t").run();
  }
}

test("recherche : accents, majuscules et tirets sont normalisés", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry"), ligne("0440002B", "Collège Jean Moulin")]);
  for (const q of ["saint exupery", "SAINT-EXUPÉRY", "exupery saint"]) {
    expect(await chercherEtablissements(b, q)).toEqual([{ uai: COLLEGE, nom: "Collège Saint-Exupéry", commune: "Nantes" }]);
  }
});

test("recherche : moins de 3 caractères, aucune requête", async () => {
  let appels = 0;
  const espion = { prepare: () => { appels++; throw new Error("ne doit pas être appelée"); } };
  expect(await chercherEtablissements(espion, "sa")).toEqual([]);
  expect(await chercherEtablissements(espion, "  é- ")).toEqual([]);
  expect(appels).toBe(0);
});

test("recherche : aucun mot de 2 caractères, aucune requête", async () => {
  let appels = 0;
  const espion = { prepare: () => { appels++; throw new Error("ne doit pas être appelée"); } };
  expect(await chercherEtablissements(espion, "a b c")).toEqual([]);
  expect(appels).toBe(0);
});

test("recherche : 10 résultats au plus, triés par nom", async () => {
  const lignes = Array.from({ length: 15 }, (_, i) => ligne(`044${String(i).padStart(4, "0")}A`, `Collège Victor ${String.fromCharCode(79 - i)}`));
  const res = await chercherEtablissements(base(lignes), "victor");
  expect(res).toHaveLength(10);
  expect(res.map((r) => r.nom)).toEqual(res.map((r) => r.nom).sort());
});

test("recherche : apostrophe, % et _ sont des caractères littéraux", async () => {
  const b = base([ligne(COLLEGE, "Collège de l'Océan"), ligne("0440002B", "Collège Jean Moulin")]);
  expect(await chercherEtablissements(b, "l'océan")).toHaveLength(1);
  expect(await chercherEtablissements(b, "'; drop table etablissements; --")).toEqual([]);
  expect(await chercherEtablissements(b, "%%%")).toEqual([]);
  expect(await chercherEtablissements(b, "jea_ moulin")).toEqual([]);
});

test("recherche : au plus 8 mots pris en compte, une requête de 120 mots ne lève pas d'erreur", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  const valeursLiees: number[] = [];
  const espion = {
    prepare: (sql: string) => {
      const r = b.prepare(sql);
      return { ...r, bind: (...v: unknown[]) => { valeursLiees.push(v.length); return r.bind(...v); } };
    },
  };
  // Les mots au-delà du huitième sont ignorés, même s'ils ne correspondent à rien.
  const neufMots = "college saint exupery nantes college saint exupery nantes inconnu";
  expect(await chercherEtablissements(espion, neufMots)).toHaveLength(1);
  const longue = Array.from({ length: 120 }, (_, i) => `mot${i}`).join(" ");
  expect(await chercherEtablissements(espion, longue)).toEqual([]);
  expect(Math.max(...valeursLiees)).toBeLessThanOrEqual(8);
});

test("recherche : préfixes de mots, mots combinés, mot qui ne commence aucun mot", async () => {
  const b = base([
    ligne(COLLEGE, "École Jules Ferry"),
    ligne("0440002B", "École Jules Ferry", { commune: "Rezé", nomRecherche: normaliserRecherche("École Jules Ferry Rezé") }),
  ]);
  expect(await chercherEtablissements(b, "jul fer")).toHaveLength(2);
  expect(await chercherEtablissements(b, "ferry nantes")).toEqual([{ uai: COLLEGE, nom: "École Jules Ferry", commune: "Nantes" }]);
  expect(await chercherEtablissements(b, "erry")).toEqual([]);
});

test("recherche : le plan de requête passe par l'index de mots, sans balayer les établissements", async () => {
  const b = base([ligne(COLLEGE, "École Jules Ferry")]);
  let sqlVu = "";
  const espion = { prepare: (sql: string) => { sqlVu = sql; return b.prepare(sql); } };
  await chercherEtablissements(espion, "jules ferry");
  const plan = b.brut.query(`explain query plan ${sqlVu}`).all("jules", "%ferry%" as never) as { detail: string }[];
  const texte = plan.map((p) => p.detail).join("\n");
  expect(texte).toContain("mots_recherche");
  expect(texte).toContain("PRIMARY KEY");
  expect(texte).not.toContain("SCAN etablissements");
});

test("recherche et lecture : un établissement inactif est inconnu", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await b.prepare("update etablissements set actif = 0").run();
  expect(await chercherEtablissements(b, "exupery")).toEqual([]);
  expect(await etablissement(b, COLLEGE)).toBeNull();
  expect(await ficheEtablissement(b, COLLEGE, "2026-12-15")).toBeNull();
});

test("etablissement : relit la ligne ; UAI inconnu donne null", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry", { internat: true })]);
  expect(await etablissement(b, COLLEGE)).toEqual(ligne(COLLEGE, "Collège Saint-Exupéry", { internat: true }));
  expect(await etablissement(b, "9999999Z")).toBeNull();
  expect(await ficheEtablissement(b, "9999999Z", "2026-12-15")).toBeNull();
});

test("anneeScolaire : bornée par les étés du calendrier", () => {
  const periodes = vacancesNantes[0]!.periodes;
  expect(anneeScolaire(periodes, "2026-12-15")).toEqual({ debut: "2026-09-01", finExclue: "2027-07-03", libelle: "2026-2027" });
  expect(anneeScolaire(periodes, "2027-07-20")).toEqual({ debut: "2026-09-01", finExclue: "2027-07-03", libelle: "2026-2027" });
  expect(anneeScolaire(periodes, "2026-09-01")?.debut).toBe("2026-09-01");
  expect(anneeScolaire(periodes, "2026-08-31")).toBeNull(); // pas d'été précédent en base
});

test("anneeScolaire : sans l'été suivant, fin au 1er juillet suivant ; sans rentrée, null", () => {
  const sansSuivant = vacancesNantes[0]!.periodes.filter((p) => p.debut < "2027-01-01");
  expect(anneeScolaire(sansSuivant, "2026-12-15")).toEqual({ debut: "2026-09-01", finExclue: "2027-07-01", libelle: "2026-2027" });
  expect(anneeScolaire([], "2026-12-15")).toBeNull();
});

test("anneeScolaire : La Réunion, bornée par les « Vacances d'Hiver austral »", () => {
  expect(vacancesReunion.map((v) => v.academie)).toEqual(["La Réunion"]);
  const periodes = vacancesReunion[0]!.periodes;
  // Rentrée le 18 août 2026 ; fin au début des vacances d'hiver austral 2027 (ligne « Début des… »).
  expect(anneeScolaire(periodes, "2026-12-15")).toEqual({ debut: "2026-08-18", finExclue: "2027-07-03", libelle: "2026-2027" });
  // Les « Vacances d'Été austral » (décembre-janvier) ne bornent pas l'année.
  expect(anneeScolaire(periodes, "2027-02-10")?.debut).toBe("2026-08-18");
});

test("anneeScolaire : une ligne d'un seul jour (« Début des Vacances d'Hiver austral ») ne sert pas de rentrée", () => {
  const periodes = vacancesReunion[0]!.periodes;
  // Le 10 juillet 2027, la seule trace de l'hiver austral 2027 est sa ligne d'un jour : la rentrée reste celle de 2026.
  expect(anneeScolaire(periodes, "2027-07-10")).toEqual({ debut: "2026-08-18", finExclue: "2027-07-03", libelle: "2026-2027" });
  // Une vraie période du même libellé, la même année, l'emporte sur la ligne d'un jour.
  const avecPeriode = [...periodes, { debut: "2027-07-03", finExclue: "2027-08-17", libelle: "Vacances d'Hiver austral" }];
  expect(anneeScolaire(avecPeriode, "2027-08-20")).toEqual({ debut: "2027-08-17", finExclue: "2028-07-01", libelle: "2027-2028" });
});

test("anneeScolaire : Corse sans été 2027, fin au 1er juillet 2027", () => {
  expect(anneeScolaire(vacancesCorse[0]!.periodes, "2026-12-15")).toEqual({ debut: "2026-09-03", finExclue: "2027-07-01", libelle: "2026-2027" });
  expect(anneeScolaire(vacancesCorse[0]!.periodes, "2027-07-20")).toEqual({ debut: "2026-09-03", finExclue: "2027-07-01", libelle: "2026-2027" });
});

test("fiche : absence confirmée par deux comptes, quantité minorée", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "prof-absent", [
    { compte: "a", cases: ["2026-12-14"], quantite: 4 },
    { compte: "b", cases: ["2026-12-14"], quantite: 6 },
  ]);
  const fiche = await ficheEtablissement(b, COLLEGE, "2026-12-15");
  expect(fiche?.annee).toBe("2026-2027");
  expect(fiche?.etablissement.uai).toBe(COLLEGE);
  expect(fiche?.chiffres.heuresPerdues).toEqual({ valeur: 4 });
  expect(fiche?.chiffres).toEqual({ ...TOUT_NULL, heuresPerdues: { valeur: 4 } });
});

test("fiche : une case de l'année précédente n'est pas comptée", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "prof-absent", [
    { compte: "a", cases: ["2026-06-10"], quantite: 4 },
    { compte: "b", cases: ["2026-06-10"], quantite: 4 },
  ]);
  expect((await ficheEtablissement(b, COLLEGE, "2026-12-15"))?.chiffres.heuresPerdues).toBeNull();
});

test("fiche : la quantité est réduite au prorata des cases de l'année (pas d'inflation)", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "prof-absent", [
    { compte: "a", personnel: true, cases: ["2026-06-11", "2026-06-12", "2026-12-09", "2026-12-10", "2026-12-11"], quantite: 10 },
  ]);
  expect((await ficheEtablissement(b, COLLEGE, "2026-12-15"))?.chiffres.heuresPerdues).toEqual({ valeur: 6 });
});

test("fiche : la température n'est pas réduite au prorata", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "froid", [
    { compte: "a", personnel: true, cases: ["2026-06-11", "2026-12-09"], quantite: 15 },
  ]);
  expect((await ficheEtablissement(b, COLLEGE, "2026-12-15"))?.chiffres).toMatchObject({ batimentJours: 1, froidPlusHaute: 15 });
});

test("fiche : académie sans vacances en base, tous les chiffres à null", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry"), ligne("0990001A", "Collège Sans Calendrier", { academie: "Corse", dep: "20" })]);
  await declarer(b, "c1", "0990001A", "prof-absent", [
    { compte: "a", personnel: true, cases: ["2026-12-15"], quantite: 4 },
  ]);
  const fiche = await ficheEtablissement(b, "0990001A", "2026-12-15");
  expect(fiche).not.toBeNull();
  expect(fiche?.chiffres).toEqual(TOUT_NULL);
});

test("fiche : le prorata ne compte que les cases cochables (samedi non cochable)", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "prof-absent", [
    { compte: "a", personnel: true, cases: ["2026-06-10", "2026-12-12", "2026-12-14"], quantite: 6 },
  ]);
  expect((await ficheEtablissement(b, COLLEGE, "2026-12-15"))?.chiffres.heuresPerdues).toEqual({ valeur: 3 });
});

test("fiche : les trajets sont réduits au prorata des cases de l'année", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "car-absent", [
    { compte: "a", personnel: true, cases: ["2026-06-10", "2026-06-11", "2026-12-09", "2026-12-10"], quantite: 4 },
  ]);
  expect((await ficheEtablissement(b, COLLEGE, "2026-12-15"))?.chiffres.transportTrajets).toBe(2);
});

test("fiche : académie avec vacances mais sans été suivant, année bornée au 1er juillet, rien après aujourd'hui", async () => {
  const b = base([ligne(COLLEGE, "Collège de Corse", { academie: "Corse", dep: "2A" })], vacancesCorse);
  await declarer(b, "c1", COLLEGE, "prof-absent", [
    { compte: "a", personnel: true, cases: ["2026-12-14"], quantite: 4 },
  ]);
  // Case postérieure à aujourd'hui : jamais comptée, même dans l'année.
  await declarer(b, "c2", COLLEGE, "prof-absent", [
    { compte: "a", personnel: true, cases: ["2027-03-10"], quantite: 4 },
    { compte: "b", cases: ["2027-03-10"], quantite: 4 },
  ]);
  const fiche = await ficheEtablissement(b, COLLEGE, "2026-12-15");
  expect(fiche?.annee).toBe("2026-2027");
  expect(fiche?.chiffres).toEqual({ ...TOUT_NULL, heuresPerdues: { valeur: 4 } });
});

test("fiche : sans été suivant, un jour de juillet passé n'est jamais compté", async () => {
  const b = base([ligne(COLLEGE, "Collège de Corse", { academie: "Corse", dep: "2A" })], vacancesCorse);
  await declarer(b, "c1", COLLEGE, "prof-absent", [
    { compte: "a", personnel: true, cases: ["2027-07-05"], quantite: 4 },
    { compte: "b", cases: ["2027-07-05"], quantite: 4 },
  ]);
  const fiche = await ficheEtablissement(b, COLLEGE, "2027-07-20");
  expect(fiche?.annee).toBe("2026-2027");
  expect(fiche?.chiffres).toEqual(TOUT_NULL);
});

test("fiche : La Réunion, une absence confirmée est comptée", async () => {
  const b = base([ligne("9740001A", "Collège de Saint-Denis", { academie: "La Réunion", dep: "974", territoire: "reunion" })], vacancesReunion);
  await declarer(b, "c1", "9740001A", "prof-absent", [{ compte: "a", personnel: true, cases: ["2026-12-14"], quantite: 4 }]);
  const fiche = await ficheEtablissement(b, "9740001A", "2026-12-15");
  expect(fiche?.annee).toBe("2026-2027");
  expect(fiche?.chiffres.heuresPerdues).toEqual({ valeur: 4 });
});

test("cases dupliquées : relues une seule fois", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "prof-absent", [
    { compte: "a", personnel: true, cases: ["2026-09-10", "2026-09-10", "2026-06-15"], quantite: 12 },
  ]);
  expect((await constatsDeLEtablissement(b, COLLEGE))[0]!.declarations[0]!.cases).toEqual(["2026-09-10", "2026-06-15"]);
  expect((await ficheEtablissement(b, COLLEGE, "2026-12-15"))?.chiffres.heuresPerdues).toEqual({ valeur: 6 });
});

test("cases dupliquées : le prorata ne compte pas deux fois la même case", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "prof-absent", [
    { compte: "a", personnel: true, cases: ["2026-09-10", "2026-09-10", "2026-06-15"], quantite: 6 },
  ]);
  // 6 h sur deux jours distincts, dont un seul dans l'année : 3 h, pas 4 h.
  expect((await ficheEtablissement(b, COLLEGE, "2026-12-15"))?.chiffres.heuresPerdues).toEqual({ valeur: 3 });
});

test("cases illisibles : erreur nommant le constat", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "prof-absent", [{ compte: "a", cases: [] }]);
  await b.prepare("update declarations set cases = ?").bind('{"x":1}').run();
  await expect(ficheEtablissement(b, COLLEGE, "2026-12-15")).rejects.toThrow("c1");
});
