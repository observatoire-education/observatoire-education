// Fiche d'un établissement : constats de la base, bornés à l'année scolaire, fusionnés puis chiffrés.
import type { LigneEtablissement } from "../referentiel/etablissement.ts";
import { estCaseCochable, type ContexteCalendrier, type PeriodeVacances } from "../regles/calendrier.ts";
import { chiffresFiche, type ChiffresFiche } from "../regles/fiche.ts";
import { fusionner, type Constat } from "../regles/fusion.ts";
import { typeConstat } from "../regles/types-constat.ts";
import type { Base } from "./base.ts";
import { constatsDeLEtablissement, etablissement, vacancesDeLAcademie } from "./depot.ts";

/**
 * Vacances qui séparent deux années scolaires : l'été en métropole et aux Antilles, l'hiver austral à La Réunion
 * (les « Vacances d'Été austral » de décembre-janvier n'en sont pas). Les lignes « Début des … » n'ont qu'un jour.
 */
const GRANDES_VACANCES = /^(Début des )?Vacances d'(Été|Hiver austral)$/;

export interface AnneeScolaire {
  debut: string;
  finExclue: string;
  libelle: string;
}

const duree = (p: PeriodeVacances): number => (Date.parse(p.finExclue) - Date.parse(p.debut)) / 86_400_000;

/** Une période de grandes vacances par année civile : la plus longue (une vraie période l'emporte sur une ligne d'un jour). */
function grandesVacances(vacances: PeriodeVacances[]): PeriodeVacances[] {
  const parAnnee = new Map<string, PeriodeVacances>();
  for (const p of vacances) {
    if (!GRANDES_VACANCES.test(p.libelle)) continue;
    const annee = p.debut.slice(0, 4);
    const actuelle = parAnnee.get(annee);
    if (!actuelle || duree(p) > duree(actuelle)) parAnnee.set(annee, p);
  }
  return [...parAnnee.values()];
}

/**
 * Fin par défaut quand les grandes vacances suivantes manquent au calendrier : le 1er juillet de l'année qui suit la
 * rentrée. Aucune rentrée connue n'a de grandes vacances plus tôt : jamais un jour d'été ne devient comptable.
 */
const premierJuilletSuivant = (rentree: string): string => `${Number(rentree.slice(0, 4)) + 1}-07-01`;

/**
 * Année scolaire bornée par les grandes vacances : elle commence à la fin des grandes vacances les plus récentes
 * terminées à `aujourdhui` (la rentrée) et finit au début des suivantes. Une ligne d'un seul jour ne donne jamais
 * la rentrée. Sans grandes vacances suivantes au calendrier, l'année finit au 1er juillet suivant (minorant : aucun
 * jour d'été n'est compté ; les cases postérieures à `aujourdhui` ne comptent de toute façon pas). `null` si la rentrée manque.
 */
export function anneeScolaire(vacances: PeriodeVacances[], aujourdhui: string): AnneeScolaire | null {
  const periodes = grandesVacances(vacances);
  const rentrees = periodes.filter((p) => duree(p) > 1).map((p) => p.finExclue).filter((f) => f <= aujourdhui);
  if (rentrees.length === 0) return null;
  const debut = rentrees.reduce((a, b) => (a > b ? a : b));
  const suivants = periodes.map((p) => p.debut).filter((d) => d > debut);
  const finExclue = suivants.length === 0 ? premierJuilletSuivant(debut) : suivants.reduce((a, b) => (a < b ? a : b));
  const annee = Number(debut.slice(0, 4));
  return { debut, finExclue, libelle: `${annee}-${annee + 1}` };
}

/**
 * Ne garde que les cases de l'année. Heures et trajets sont réduits au prorata des cases cochables gardées sur les
 * cases cochables déclarées (même base que `fusionner`, sinon une déclaration gonflerait l'année en cours) ;
 * une température n'est pas réduite. Sans case gardée, la déclaration disparaît.
 */
function bornerALAnnee(constat: Constat, annee: AnneeScolaire, ctx: ContexteCalendrier): Constat {
  const def = typeConstat(constat.type);
  const genre = def?.quantite(constat.degre) ?? null;
  const cochables = (cs: string[]) => (def ? cs.filter((c) => estCaseCochable(c, def.granularite(constat.degre), ctx)).length : 0);
  const declarations = constat.declarations.flatMap((d) => {
    const cases = d.cases.filter((c) => c.slice(0, 10) >= annee.debut && c.slice(0, 10) < annee.finExclue);
    if (cases.length === 0) return [];
    const { quantite, ...reste } = d;
    const proratiser = quantite !== undefined && (genre === "heures" || genre === "trajets");
    const avant = cochables(d.cases);
    const nouvelle = proratiser && avant > 0 ? (quantite * cochables(cases)) / avant : quantite;
    return [{ ...reste, cases, ...(nouvelle === undefined ? {} : { quantite: nouvelle }) }];
  });
  return { ...constat, declarations };
}

export async function ficheEtablissement(
  db: Base,
  uai: string,
  aujourdhui: string,
): Promise<{ etablissement: LigneEtablissement; annee: string; chiffres: ChiffresFiche } | null> {
  const etab = await etablissement(db, uai);
  if (!etab) return null;
  const vacances = await vacancesDeLAcademie(db, etab.academie);
  const annee = vacances.length === 0 ? null : anneeScolaire(vacances, aujourdhui);
  const infos = { uai: etab.uai, degre: etab.degre, nbClasses: etab.nbClasses };
  if (!annee) {
    // Sans calendrier, on ne sait pas quels jours sont des jours de classe : on ne compte rien.
    return { etablissement: etab, annee: "", chiffres: chiffresFiche([], infos) };
  }
  const ctx: ContexteCalendrier = { vacances, territoire: etab.territoire, samediMatin: false, aujourdhui };
  const constats = await constatsDeLEtablissement(db, uai);
  const retenus = constats.map((c) => fusionner(bornerALAnnee(c, annee, ctx), ctx));
  return { etablissement: etab, annee: annee.libelle, chiffres: chiffresFiche(retenus, infos) };
}
