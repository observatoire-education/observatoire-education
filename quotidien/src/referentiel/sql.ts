// Script SQL idempotent du référentiel : désactive puis upsert etablissements, vide puis remplit vacances et mots_recherche.
import type { PeriodeVacances } from "../regles/calendrier.ts";
import type { LigneEtablissement } from "./etablissement.ts";

export interface VacancesAcademie {
  academie: string;
  periodes: PeriodeVacances[];
}

const LIGNES_PAR_LOT = 500;
// D1 plafonne une instruction à 100 000 octets : on ferme le lot bien avant.
const OCTETS_PAR_LOT = 60_000;
const encodeur = new TextEncoder();

const texte = (v: string): string => `'${v.replaceAll("\u0000", "").replaceAll("'", "''")}'`;
const texteOuNull = (v: string | null): string => (v === null ? "null" : texte(v));
const nombreOuNull = (v: number | null): string => (v !== null && Number.isFinite(v) ? String(v) : "null");
const booleen = (v: boolean): string => (v ? "1" : "0");

// Découpe en lots d'au plus LIGNES_PAR_LOT lignes et OCTETS_PAR_LOT octets (UTF-8).
function lots(valeurs: string[]): string[][] {
  const res: string[][] = [];
  let courant: string[] = [];
  let octets = 0;
  for (const v of valeurs) {
    const taille = encodeur.encode(v).length + 2;
    if (courant.length > 0 && (courant.length >= LIGNES_PAR_LOT || octets + taille > OCTETS_PAR_LOT)) {
      res.push(courant);
      courant = [];
      octets = 0;
    }
    courant.push(v);
    octets += taille;
  }
  if (courant.length > 0) res.push(courant);
  return res;
}

const COLONNES_ETAB =
  "uai, nom, nom_recherche, commune, code_commune, dep, academie, degre, famille, secteur, internat, nb_classes, territoire";

const MISE_A_JOUR = [...COLONNES_ETAB.split(", ").filter((c) => c !== "uai").map((c) => `${c} = excluded.${c}`), "actif = 1"].join(", ");

function valeursEtab(l: LigneEtablissement): string {
  return `(${[
    texte(l.uai),
    texte(l.nom),
    texte(l.nomRecherche),
    texte(l.commune),
    texteOuNull(l.codeCommune),
    texte(l.dep),
    texte(l.academie),
    texte(l.degre),
    texte(l.famille),
    texte(l.secteur),
    booleen(l.internat),
    nombreOuNull(l.nbClasses),
    texte(l.territoire),
  ].join(", ")})`;
}

/** Mots distincts de 2 caractères au moins d'un nom normalisé : ceux de l'index de recherche. */
export function motsDe(nomRecherche: string): string[] {
  return [...new Set(nomRecherche.split(" ").filter((m) => m.length >= 2))];
}

export function sqlReferentiel(lignes: LigneEtablissement[], vacances: VacancesAcademie[], horodatage: string): string {
  if (lignes.length === 0) throw new Error("sqlReferentiel : aucune ligne d'établissement");
  if (vacances.length === 0) throw new Error("sqlReferentiel : aucun calendrier de vacances");
  const stamp = texte(horodatage);
  const miseAJour = `${MISE_A_JOUR}, vu_le = ${stamp}`;
  // L'index de mots est reconstruit à chaque exécution : le script s'applique en entier (voir le README).
  const instructions: string[] = ["delete from mots_recherche;", "delete from vacances;"];
  for (const lot of lots(lignes.map(valeursEtab))) {
    instructions.push(
      `insert into etablissements (${COLONNES_ETAB}, actif, vu_le) values\n${lot.map((v) => `${v.slice(0, -1)}, 1, ${stamp})`).join(",\n")}\non conflict (uai) do update set ${miseAJour};`,
    );
  }
  const valeursMots = lignes.flatMap((l) => motsDe(l.nomRecherche).map((m) => `(${texte(m)}, ${texte(l.uai)})`));
  for (const lot of lots(valeursMots)) {
    instructions.push(`insert or ignore into mots_recherche (mot, uai) values\n${lot.join(",\n")};`);
  }
  const periodes = vacances.flatMap((v) => v.periodes.map((p) => ({ academie: v.academie, ...p })));
  const valeursVacances = periodes.map((p) => `(${[texte(p.academie), texte(p.debut), texte(p.finExclue), texte(p.libelle)].join(", ")})`);
  for (const lot of lots(valeursVacances)) {
    instructions.push(`insert into vacances (academie, debut, fin_exclue, libelle) values\n${lot.join(",\n")};`);
  }
  // Fin de script : une exécution interrompue avant ici ne désactive rien, mais elle laisse l'index de mots vide ou partiel
  // (la recherche est alors vide ou incomplète) : il faut relancer le script en entier.
  instructions.push(`update etablissements set actif = 0 where vu_le is not ${stamp};`);
  return instructions.join("\n") + "\n";
}
