// Chiffres d'une fiche établissement, à partir des seules cases confirmées.
import type { ConstatRetenu } from "./fusion.ts";
import { typeConstat, type Degre, type Famille, type SensTemperature } from "./types-constat.ts";

export interface Etablissement {
  uai: string;
  degre: Degre;
  nbClasses: number | null;
}

export type Volume = { valeur: number } | { masque: "petite-ecole" } | null;

export interface ChiffresFiche {
  heuresPerdues: Volume;
  uniteHeures: "heures" | "demi-journees";
  fermeturesTotales: number | null;
  uniteFermetures: "journees" | "demi-journees";
  autresPersonnelsJours: number | null;
  batimentJours: number | null;
  froidPlusHaute: number | null;
  chaudPlusBasse: number | null;
  transportTrajets: number | null;
  internatNuits: number | null;
  accueilJours: number | null;
}

const SEUIL_PETITE_ECOLE = 3;
const TRAJETS_PAR_JOUR = 2;
const CLASSE_INCONNUE = "";

const union = (constats: ConstatRetenu[]): Set<string> => new Set(constats.flatMap((c) => c.cases));
const nullSiVide = (n: number): number | null => (n > 0 ? n : null);

function parClasse(constats: ConstatRetenu[]): Map<string, ConstatRetenu[]> {
  const classes = new Map<string, ConstatRetenu[]>();
  for (const c of constats) {
    const cle = c.classe ?? CLASSE_INCONNUE;
    const liste = classes.get(cle) ?? [];
    liste.push(c);
    classes.set(cle, liste);
  }
  return classes;
}

/**
 * Premier degré : union des demi-journées par classe ; la fermeture compte pour chacune des nbClasses classes.
 * Le total ne dépasse jamais nbClasses × les demi-journées couvertes (libellés de classe divergents).
 */
function heuresPremierDegre(absences: ConstatRetenu[], fermetures: ConstatRetenu[], nbClasses: number | null): number {
  const fermeture = union(fermetures);
  const classes = [...parClasse(absences).values()].map(union);
  if (nbClasses === null) return classes.reduce((somme, jours) => somme + jours.size, 0);
  const propres = classes.reduce((somme, jours) => somme + [...jours].filter((j) => !fermeture.has(j)).length, 0);
  const couvertes = new Set([...fermeture, ...classes.flatMap((jours) => [...jours])]);
  return Math.min(propres + nbClasses * fermeture.size, nbClasses * couvertes.size);
}

/**
 * Composantes connexes : les constats reliés (même de proche en proche) par une case commune forment un groupe,
 * qui compte pour sa plus grande quantité. Renvoie la somme de ces maxima.
 */
function sommeDesMaxParGroupe(constats: ConstatRetenu[]): number {
  const groupes: { jours: Set<string>; max: number }[] = [];
  for (const c of constats.filter((x) => x.quantite !== null)) {
    const lies = groupes.filter((g) => c.cases.some((j) => g.jours.has(j)));
    const fusion = { jours: new Set(c.cases), max: c.quantite ?? 0 };
    for (const g of lies) {
      g.jours.forEach((j) => fusion.jours.add(j));
      fusion.max = Math.max(fusion.max, g.max);
      groupes.splice(groupes.indexOf(g), 1);
    }
    groupes.push(fusion);
  }
  return groupes.reduce((somme, g) => somme + g.max, 0);
}

/** Second degré : à l'intérieur d'une classe, les constats reliés par une journée commune comptent pour le plus grand. */
function heuresSecondDegre(absences: ConstatRetenu[]): number {
  return [...parClasse(absences).values()].reduce((somme, cs) => somme + sommeDesMaxParGroupe(cs), 0);
}

const FORMAT_DEMI = /^\d{4}-\d{2}-\d{2}:(matin|apres-midi)$/;
const FORMAT_JOUR = /^\d{4}-\d{2}-\d{2}$/;

/** Retire les cases dont le format ne correspond pas à la granularité attendue du type pour ce degré ; écarte les constats vidés. */
function auBonFormat(constats: ConstatRetenu[], degre: Degre): ConstatRetenu[] {
  return constats.flatMap((c) => {
    const attendu = typeConstat(c.type)?.granularite(degre) === "demi" ? FORMAT_DEMI : FORMAT_JOUR;
    const cases = c.cases.filter((k) => attendu.test(k));
    return cases.length === 0 ? [] : [{ ...c, cases }];
  });
}

export function chiffresFiche(constatsBruts: ConstatRetenu[], etabBrut: Etablissement): ChiffresFiche {
  // Un nombre de classes nul, négatif ou non fini est inconnu.
  const n = etabBrut.nbClasses;
  const etab: Etablissement = { ...etabBrut, nbClasses: n !== null && Number.isFinite(n) && n > 0 ? n : null };
  const connus = auBonFormat(constatsBruts.filter((c) => typeConstat(c.type)), etab.degre);
  const deFamille = (f: Famille) => connus.filter((c) => typeConstat(c.type)?.famille === f);
  const deType = (...codes: string[]) => connus.filter((c) => codes.includes(c.type));
  const quantites = (cs: ConstatRetenu[]) => cs.flatMap((c) => (c.quantite === null ? [] : [c.quantite]));
  const jours = (f: Famille) => nullSiVide(union(deFamille(f)).size);

  const premier = etab.degre === "premier";
  const absences = deType("prof-absent", "classe-renvoyee");
  const fermetures = deType("fermeture-totale");
  // Sous le seuil, les heures sont masquées : la fermeture est publiée à part pour ne pas disparaître.
  const fermetureDansLesHeures = premier && etab.nbClasses !== null && etab.nbClasses >= SEUIL_PETITE_ECOLE;

  const heures = premier
    ? heuresPremierDegre(absences, fermetureDansLesHeures ? fermetures : [], etab.nbClasses)
    : heuresSecondDegre(absences);
  const petiteEcole = etab.nbClasses === null || etab.nbClasses < SEUIL_PETITE_ECOLE;
  const heuresPerdues: Volume = heures === 0 ? null : petiteEcole ? { masque: "petite-ecole" } : { valeur: heures };

  const parSens = (sens: SensTemperature) => quantites(connus.filter((c) => typeConstat(c.type)?.sens === sens));
  const froids = parSens("plus-haute");
  const chauds = parSens("plus-basse");
  // Transport : constats reliés = un même fait ; total plafonné à 2 trajets par jour distinct.
  const transport = deFamille("transport");
  const trajets = Math.min(sommeDesMaxParGroupe(transport), TRAJETS_PAR_JOUR * union(transport).size);

  return {
    heuresPerdues,
    uniteHeures: premier ? "demi-journees" : "heures",
    fermeturesTotales: fermetureDansLesHeures ? null : nullSiVide(union(fermetures).size),
    uniteFermetures: premier ? "demi-journees" : "journees",
    autresPersonnelsJours: jours("autres-personnels"),
    batimentJours: jours("batiment"),
    froidPlusHaute: froids.length ? Math.max(...froids) : null,
    chaudPlusBasse: chauds.length ? Math.min(...chauds) : null,
    transportTrajets: nullSiVide(trajets),
    internatNuits: jours("internat"),
    accueilJours: jours("accueil"),
  };
}
