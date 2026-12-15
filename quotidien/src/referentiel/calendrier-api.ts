// Calendrier scolaire : téléchargement du jeu `fr-en-calendrier-scolaire` et regroupement par académie.
import { periodesVacances, type LigneCalendrier } from "../regles/calendrier.ts";
import type { VacancesAcademie } from "./sql.ts";

const URL_CALENDRIER =
  "https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/exports/json";

/** Années scolaires précédente, courante et suivante (l'année change au 1er septembre) ; `jour` au format AAAA-MM-JJ. */
export function anneesScolaires(jour: string): string[] {
  const annee = Number(jour.slice(0, 4));
  const debut = Number(jour.slice(5, 7)) >= 9 ? annee : annee - 1;
  return [debut - 1, debut, debut + 1].map((a) => `${a}-${a + 1}`);
}

// `location` du calendrier -> libellé d'académie des fiches, quand ils diffèrent.
const LOCATION_VERS_ACALIBELLE: Record<string, string> = { "Réunion": "La Réunion" };

/** Regroupe les lignes élèves par `location` (nom de l'académie) et en tire les périodes de vacances. */
export function vacancesParAcademie(lignes: LigneCalendrier[]): VacancesAcademie[] {
  const parAcademie = new Map<string, LigneCalendrier[]>();
  for (const l of lignes) {
    if (l.population !== "-" && l.population !== "Élèves") continue;
    const groupe = parAcademie.get(l.location);
    if (groupe) groupe.push(l);
    else parAcademie.set(l.location, [l]);
  }
  return [...parAcademie].map(([location, ls]) => ({
    academie: LOCATION_VERS_ACALIBELLE[location] ?? location,
    periodes: periodesVacances(ls),
  }));
}

/** Une seule requête pour toutes les années demandées. */
export async function telechargerCalendrier(annees: string[], f: typeof fetch = fetch): Promise<LigneCalendrier[]> {
  const liste = annees.map((a) => `"${a}"`).join(", ");
  const url = `${URL_CALENDRIER}?where=${encodeURIComponent(`annee_scolaire in (${liste})`)}`;
  const reponse = await f(url);
  if (!reponse.ok) throw new Error(`Calendrier scolaire : réponse ${reponse.status}`);
  return (await reponse.json()) as LigneCalendrier[];
}
