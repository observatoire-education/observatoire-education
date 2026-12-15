// Calendrier scolaire : périodes de vacances et jours de classe.
import { ajouterJours, jourLocal, jourSemaine } from "./dates.ts";
import { joursFeries, type Territoire } from "./feries.ts";

/** Ligne du jeu `fr-en-calendrier-scolaire` (data.education.gouv.fr). */
export interface LigneCalendrier {
  description: string;
  population: string;
  start_date: string;
  end_date: string;
  location: string;
  zones: string;
  annee_scolaire: string;
}

/** Période de vacances : `debut` inclus, `finExclue` exclue (premier jour de reprise). */
export interface PeriodeVacances {
  debut: string;
  finExclue: string;
  libelle: string;
}

export interface ContexteCalendrier {
  vacances: PeriodeVacances[];
  territoire: Territoire;
  samediMatin: boolean;
  aujourdhui: string;
}

/** Périodes de vacances des élèves ; les lignes « Enseignants » sont écartées. */
export function periodesVacances(lignes: LigneCalendrier[]): PeriodeVacances[] {
  return lignes
    .filter((l) => l.population !== "Enseignants")
    .map((l) => {
      const debut = jourLocal(l.start_date);
      let finExclue = jourLocal(l.end_date);
      if (finExclue <= debut) finExclue = ajouterJours(debut, 1); // pont d'un seul jour
      return { debut, finExclue, libelle: l.description };
    });
}

/** Jour de classe ou non, sans tenir compte d'`aujourdhui`. Le samedi n'en est un qu'avec `samediMatin`. */
export function estJourDeClasse(date: string, ctx: ContexteCalendrier): boolean {
  const js = jourSemaine(date);
  if (js === 6 || (js === 5 && !ctx.samediMatin)) return false;
  if (joursFeries(Number(date.slice(0, 4)), ctx.territoire).has(date)) return false;
  return !ctx.vacances.some((p) => date >= p.debut && date < p.finExclue);
}
