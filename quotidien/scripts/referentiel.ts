// Construit .cache/quotidien/referentiel.sql à partir des fiches de l'observatoire et du calendrier scolaire.
// À lancer depuis la racine, après `bun run data`.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { academiesSansAnnee, anneesScolaires, telechargerCalendrier, vacancesParAcademie } from "../src/referentiel/calendrier-api.ts";
import { ligneEtablissement, type FicheSource, type LigneEtablissement } from "../src/referentiel/etablissement.ts";
import { sqlReferentiel } from "../src/referentiel/sql.ts";
import { aujourdhuiAParis } from "../src/serveur/presentation.ts";

const DONNEES = "site/data";
const SORTIE = ".cache/quotidien/referentiel.sql";
const MINIMUM = 40_000;
const FAMILLES_RETENUES = new Set(["maternelle", "elementaire", "primaire", "college", "legt", "lp", "lpo", "erea"]);
const SIMULTANEES = 64;

const index = JSON.parse(await readFile(`${DONNEES}/index.json`, "utf8")) as { u: string; f: string }[];
const uais = index.filter((e) => FAMILLES_RETENUES.has(e.f)).map((e) => e.u);

const lignes: LigneEtablissement[] = [];
for (let i = 0; i < uais.length; i += SIMULTANEES) {
  const fiches = await Promise.all(
    uais.slice(i, i + SIMULTANEES).map(async (uai) => JSON.parse(await readFile(`${DONNEES}/fiches/${uai}.json`, "utf8")) as FicheSource),
  );
  for (const fiche of fiches) {
    const ligne = ligneEtablissement(fiche);
    if (ligne) lignes.push(ligne);
  }
}
if (lignes.length < MINIMUM) throw new Error(`Seulement ${lignes.length} établissements retenus (minimum ${MINIMUM}) : données partielles ?`);

const annees = anneesScolaires(new Date().toISOString().slice(0, 10));
const vacances = vacancesParAcademie(await telechargerCalendrier(annees));
const connues = new Set(vacances.map((v) => v.academie));

await mkdir(".cache/quotidien", { recursive: true });
await writeFile(SORTIE, sqlReferentiel(lignes, vacances, new Date().toISOString()));

const parDegre = { premier: 0, second: 0 };
for (const l of lignes) parDegre[l.degre]++;
const manquantes = [...new Set(lignes.map((l) => l.academie))].filter((a) => !connues.has(a)).sort();
console.log(`${SORTIE} : ${lignes.length} établissements (premier degré ${parDegre.premier}, second degré ${parDegre.second})`);
console.log(`Années du calendrier : ${annees.join(", ")} ; ${vacances.length} académies`);
console.log(`Académies d'établissements absentes du calendrier : ${manquantes.length ? manquantes.join(", ") : "aucune"}`);
const aujourdhui = aujourdhuiAParis();
const sansAnnee = academiesSansAnnee(lignes, vacances, aujourdhui);
console.log(
  `Académies sans année scolaire bornée au ${aujourdhui} (aucun chiffre publié) : ${
    sansAnnee.length ? sansAnnee.map((a) => `${a.academie} (${a.etablissements} établissements)`).join(", ") : "aucune"
  }`,
);
