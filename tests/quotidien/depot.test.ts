import { expect, test } from "bun:test";
import type { ChiffresFiche } from "@obs/quotidien/regles/fiche";
import { chercherEtablissements, etablissement } from "@obs/quotidien/serveur/depot";
import { anneeScolaire, ficheEtablissement } from "@obs/quotidien/serveur/fiche-etablissement";
import { vacancesParAcademie } from "@obs/quotidien/referentiel/calendrier-api";
import { sqlReferentiel } from "@obs/quotidien/referentiel/sql";
import type { LigneEtablissement } from "@obs/quotidien/referentiel/etablissement";
import { normaliserRecherche } from "@obs/quotidien/referentiel/etablissement";
import type { LigneCalendrier } from "@obs/quotidien/regles/calendrier";
import fixture from "../fixtures/quotidien/calendrier-nantes-2026-2027.json";
import fixtureEte from "../fixtures/quotidien/calendrier-nantes-ete-2025-2026.json";
import { baseDeTest, executerScript, type BaseDeTest } from "./aide-base.ts";

const ligne = (uai: string, nom: string, extra: Partial<LigneEtablissement> = {}): LigneEtablissement => ({
  uai, nom, nomRecherche: normaliserRecherche(`${nom} Nantes`), commune: "Nantes", codeCommune: "44109", dep: "44",
  academie: "Nantes", degre: "second", famille: "college", secteur: "public", internat: false, nbClasses: 4,
  territoire: "metropole", ...extra,
});
const vacancesNantes = vacancesParAcademie([...(fixtureEte as LigneCalendrier[]), ...(fixture as LigneCalendrier[])]);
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

test("anneeScolaire : sans l'été suivant, null", () => {
  const sansSuivant = vacancesNantes[0]!.periodes.filter((p) => p.debut < "2027-01-01");
  expect(anneeScolaire(sansSuivant, "2026-12-15")).toBeNull();
  expect(anneeScolaire([], "2026-12-15")).toBeNull();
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

test("fiche : académie avec vacances mais sans été suivant, annee vide et chiffres à null", async () => {
  const sansSuivant = [{ academie: "Nantes", periodes: vacancesNantes[0]!.periodes.filter((p) => p.debut < "2027-01-01") }];
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")], sansSuivant);
  await declarer(b, "c1", COLLEGE, "prof-absent", [{ compte: "a", personnel: true, cases: ["2026-12-14"], quantite: 4 }]);
  const fiche = await ficheEtablissement(b, COLLEGE, "2026-12-15");
  expect(fiche?.annee).toBe("");
  expect(fiche?.chiffres).toEqual(TOUT_NULL);
});

test("cases illisibles : erreur nommant le constat", async () => {
  const b = base([ligne(COLLEGE, "Collège Saint-Exupéry")]);
  await declarer(b, "c1", COLLEGE, "prof-absent", [{ compte: "a", cases: [] }]);
  await b.prepare("update declarations set cases = ?").bind('{"x":1}').run();
  await expect(ficheEtablissement(b, COLLEGE, "2026-12-15")).rejects.toThrow("c1");
});
