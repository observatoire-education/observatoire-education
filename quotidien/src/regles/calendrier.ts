// Calendrier scolaire : périodes de vacances et jours de classe.
import { ajouterJours, jourLocal, jourSemaine, moisDe } from "./dates.ts";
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

/** Fériés déjà calculés, par année : évite de les recalculer pour chaque jour d'une grille. */
export type CacheFeries = Map<number, Set<string>>;

function estFerie(date: string, ctx: ContexteCalendrier, cache: CacheFeries): boolean {
  const annee = Number(date.slice(0, 4));
  let feries = cache.get(annee);
  if (!feries) {
    feries = joursFeries(annee, ctx.territoire);
    cache.set(annee, feries);
  }
  return feries.has(date);
}

/** Motif pour lequel un jour n'est pas un jour de classe (férié, vacances), sinon `undefined`. */
function motifFermeture(date: string, ctx: ContexteCalendrier, cache: CacheFeries): "ferie" | "vacances" | undefined {
  if (estFerie(date, ctx, cache)) return "ferie";
  if (ctx.vacances.some((p) => date >= p.debut && date < p.finExclue)) return "vacances";
  return undefined;
}

/** Hors semaine : dimanche, ou samedi sans l'option `samediMatin`. */
function estHorsSemaine(date: string, ctx: ContexteCalendrier): boolean {
  const js = jourSemaine(date);
  return js === 6 || (js === 5 && !ctx.samediMatin);
}

/**
 * Jour de classe ou non, sans tenir compte d'`aujourdhui`. Le samedi n'en est un qu'avec `samediMatin`.
 * `cache` (optionnel) évite de recalculer les fériés quand on teste de nombreux jours.
 */
export function estJourDeClasse(date: string, ctx: ContexteCalendrier, cache: CacheFeries = new Map()): boolean {
  return !estHorsSemaine(date, ctx) && motifFermeture(date, ctx, cache) === undefined;
}
export type Granularite = "demi" | "jour" | "nuit";
export type Hachure = "a-venir" | "vacances" | "ferie" | "hors-semaine" | "mercredi-apres-midi";

export interface CaseGrille {
  cle: string;
  cochable: boolean;
  hachure?: Hachure;
}

export interface JourGrille {
  date: string;
  cases: CaseGrille[];
}

function hachureJour(date: string, ctx: ContexteCalendrier, cache: CacheFeries): Hachure | undefined {
  if (date > ctx.aujourdhui) return "a-venir";
  return motifFermeture(date, ctx, cache) ?? (estHorsSemaine(date, ctx) ? "hors-semaine" : undefined);
}

function hachureNuit(date: string, ctx: ContexteCalendrier, cache: CacheFeries): Hachure | undefined {
  const lendemain = ajouterJours(date, 1);
  if (lendemain > ctx.aujourdhui) return "a-venir";
  const motif = motifFermeture(date, ctx, cache) ?? motifFermeture(lendemain, ctx, cache);
  if (motif) return motif;
  // Ni férié ni vacances pour J et J + 1 : du lundi au jeudi, les deux sont des jours de classe.
  return jourSemaine(date) <= 3 ? undefined : "hors-semaine";
}

const RE_DATE = /^\d{4}-\d{2}-\d{2}$/;
const RE_DEMI = /^(\d{4}-\d{2}-\d{2}):(matin|apres-midi)$/;

function dateValide(date: string): boolean {
  return RE_DATE.test(date) && ajouterJours(date, 0) === date;
}

/** `null` si la clé est mal formée ou ne correspond pas à la granularité ; sinon sa hachure éventuelle. */
function hachureCle(cle: string, granularite: Granularite, ctx: ContexteCalendrier, cache: CacheFeries): Hachure | undefined | null {
  if (granularite === "demi") {
    const m = RE_DEMI.exec(cle);
    if (!m || !dateValide(m[1]!)) return null;
    const date = m[1]!;
    const h = hachureJour(date, ctx, cache);
    if (h) return h;
    if (m[2] === "apres-midi") return jourSemaine(date) === 2 ? "mercredi-apres-midi" : jourSemaine(date) === 5 ? "hors-semaine" : undefined;
    return undefined;
  }
  if (!dateValide(cle)) return null;
  return granularite === "jour" ? hachureJour(cle, ctx, cache) : hachureNuit(cle, ctx, cache);
}

export function estCaseCochable(cle: string, granularite: Granularite, ctx: ContexteCalendrier): boolean {
  return hachureCle(cle, granularite, ctx, new Map()) === undefined;
}

/** Jours du lundi au vendredi du mois (plus le samedi avec `samediMatin`), avec leurs cases. */
export function grilleMois(mois: string, granularite: Granularite, ctx: ContexteCalendrier): JourGrille[] {
  const cache: CacheFeries = new Map();
  const jours: JourGrille[] = [];
  for (let date = `${mois}-01`; moisDe(date) === mois; date = ajouterJours(date, 1)) {
    if (estHorsSemaine(date, ctx)) continue;
    const cles = granularite === "demi"
      ? [`${date}:matin`, ...(jourSemaine(date) === 5 ? [] : [`${date}:apres-midi`])]
      : [date];
    jours.push({
      date,
      cases: cles.map((cle) => {
        const hachure = hachureCle(cle, granularite, ctx, cache) ?? undefined;
        return hachure ? { cle, cochable: false, hachure } : { cle, cochable: true };
      }),
    });
  }
  return jours;
}
