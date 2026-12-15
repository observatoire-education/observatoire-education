// Fiche d'un établissement : constats de la base, bornés à l'année scolaire, fusionnés puis chiffrés.
import type { LigneEtablissement } from "../referentiel/etablissement.ts";
import { estCaseCochable, type ContexteCalendrier, type PeriodeVacances } from "../regles/calendrier.ts";
import { chiffresFiche, type ChiffresFiche } from "../regles/fiche.ts";
import { fusionner, type Constat } from "../regles/fusion.ts";
import { typeConstat } from "../regles/types-constat.ts";
import type { Base } from "./base.ts";
import { constatsDeLEtablissement, etablissement, vacancesDeLAcademie } from "./depot.ts";

const ETE = "Vacances d'Été";

export interface AnneeScolaire {
  debut: string;
  finExclue: string;
  libelle: string;
}

/**
 * Année scolaire bornée par les « Vacances d'Été » : elle commence à la fin de l'été le plus récent
 * terminé à `aujourdhui` (la rentrée) et finit au début de l'été suivant. `null` si une borne manque.
 */
export function anneeScolaire(vacances: PeriodeVacances[], aujourdhui: string): AnneeScolaire | null {
  const etes = vacances.filter((p) => p.libelle === ETE);
  const rentrees = etes.map((p) => p.finExclue).filter((f) => f <= aujourdhui);
  if (rentrees.length === 0) return null;
  const debut = rentrees.reduce((a, b) => (a > b ? a : b));
  const suivants = etes.map((p) => p.debut).filter((d) => d > debut);
  if (suivants.length === 0) return null;
  const finExclue = suivants.reduce((a, b) => (a < b ? a : b));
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
