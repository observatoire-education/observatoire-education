// Dates ISO (AAAA-MM-JJ) : tous les calculs se font en UTC, jamais à l'heure locale de la machine.

const JOUR_MS = 86_400_000;

function enMs(date: string): number {
  const [a, m, j] = date.split("-").map(Number);
  return Date.UTC(a!, m! - 1, j!);
}

function enIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Ajoute n jours (négatif accepté) à une date ISO. */
export function ajouterJours(date: string, n: number): string {
  return enIso(enMs(date) + n * JOUR_MS);
}

/** Jour de la semaine : 0 = lundi … 6 = dimanche. */
export function jourSemaine(date: string): number {
  return (new Date(enMs(date)).getUTCDay() + 6) % 7;
}

/**
 * Date locale d'un horodatage du jeu calendrier (minuit local exprimé en UTC).
 * On ajoute 12 h puis on prend la date UTC : tous les décalages de −10 h à +11 h
 * retombent sur le bon jour local.
 */
export function jourLocal(horodatage: string): string {
  return enIso(Date.parse(horodatage) + 12 * 3_600_000);
}

/** Jours de `debut` (inclus) à `finExclue` (exclue). */
export function joursEntre(debut: string, finExclue: string): string[] {
  const jours: string[] = [];
  for (let ms = enMs(debut); ms < enMs(finExclue); ms += JOUR_MS) jours.push(enIso(ms));
  return jours;
}

/** Mois d'une date, au format AAAA-MM. */
export function moisDe(date: string): string {
  return date.slice(0, 7);
}
