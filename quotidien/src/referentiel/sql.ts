// Script SQL idempotent du référentiel : vide puis remplit etablissements et vacances.
import type { PeriodeVacances } from "../regles/calendrier.ts";
import type { LigneEtablissement } from "./etablissement.ts";

export interface VacancesAcademie {
  academie: string;
  periodes: PeriodeVacances[];
}

const TAILLE_LOT = 500;

const texte = (v: string): string => `'${v.replaceAll("'", "''")}'`;
const texteOuNull = (v: string | null): string => (v === null ? "null" : texte(v));
const nombreOuNull = (v: number | null): string => (v !== null && Number.isFinite(v) ? String(v) : "null");
const booleen = (v: boolean): string => (v ? "1" : "0");

function lots<T>(items: T[]): T[][] {
  const res: T[][] = [];
  for (let i = 0; i < items.length; i += TAILLE_LOT) res.push(items.slice(i, i + TAILLE_LOT));
  return res;
}

const COLONNES_ETAB =
  "uai, nom, nom_recherche, commune, code_commune, dep, academie, degre, famille, secteur, internat, nb_classes, territoire";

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

export function sqlReferentiel(lignes: LigneEtablissement[], vacances: VacancesAcademie[]): string {
  const instructions: string[] = ["delete from etablissements;", "delete from vacances;"];
  for (const lot of lots(lignes)) {
    instructions.push(`insert into etablissements (${COLONNES_ETAB}) values\n${lot.map(valeursEtab).join(",\n")};`);
  }
  const periodes = vacances.flatMap((v) => v.periodes.map((p) => ({ academie: v.academie, ...p })));
  for (const lot of lots(periodes)) {
    const valeurs = lot.map((p) => `(${[texte(p.academie), texte(p.debut), texte(p.finExclue), texte(p.libelle)].join(", ")})`);
    instructions.push(`insert into vacances (academie, debut, fin_exclue, libelle) values\n${valeurs.join(",\n")};`);
  }
  return instructions.join("\n") + "\n";
}
