// Mise en mots des chiffres d'une fiche : ce que `Chiffres.astro` affiche, ligne par ligne.
import type { ChiffresFiche } from "../regles/fiche.ts";
import type { Degre } from "../regles/types-constat.ts";

export interface LigneChiffre {
  libelle: string;
  texte: string;
  /** `valeur` : un minimum (« ≥ ») ; `detail` : sous-ligne (température) ; `vide` et `masque` : pas de chiffre. */
  nature: "valeur" | "vide" | "masque" | "detail";
}

const VIDE = "— pas assez de constats confirmés";
const MASQUE = "non publié (moins de 3 classes)";

// Un minimum s'arrondit vers le bas : un volume proratisé (12,99 h) ne doit pas devenir 13 h.
const minimum = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1, roundingMode: "floor" });
// Températures : du côté prudent. Le froid retient le relevé le plus chaud, arrondi vers le haut ;
// la chaleur, le relevé le plus frais, arrondi vers le bas.
const froid = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1, roundingMode: "ceil" });
const chaud = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1, roundingMode: "floor" });

/** « ≥ N unité », l'unité au singulier sous 2. */
function auMoins(libelle: string, n: number | null, singulier: string, pluriel: string): LigneChiffre {
  if (n === null) return { libelle, texte: VIDE, nature: "vide" };
  return { libelle, texte: `≥ ${minimum.format(n)} ${n < 2 ? singulier : pluriel}`, nature: "valeur" };
}

const jours = (libelle: string, n: number | null) => auMoins(libelle, n, "jour avec un constat", "jours avec un constat");

/** Lignes dans l'ordre de la maquette (conception § 6.1) ; fermetures et températures seulement si elles existent. */
export function lignesChiffres(c: ChiffresFiche, degre: Degre): LigneChiffre[] {
  const lignes: LigneChiffre[] = [];
  const libelleHeures = degre === "premier" ? "Demi-journées de classe perdues" : "Heures de cours perdues";
  const [uniteH1, uniteH2] = c.uniteHeures === "heures" ? ["h", "h"] : ["demi-journée", "demi-journées"];
  if (c.heuresPerdues !== null && "masque" in c.heuresPerdues) lignes.push({ libelle: libelleHeures, texte: MASQUE, nature: "masque" });
  else lignes.push(auMoins(libelleHeures, c.heuresPerdues?.valeur ?? null, uniteH1, uniteH2));

  if (c.fermeturesTotales !== null) {
    const [f1, f2] = c.uniteFermetures === "journees" ? ["journée", "journées"] : ["demi-journée", "demi-journées"];
    lignes.push(auMoins("Fermetures totales", c.fermeturesTotales, f1, f2));
  }
  lignes.push(jours("Autres personnels absents", c.autresPersonnelsJours));
  lignes.push(jours("Bâtiment", c.batimentJours));
  if (c.froidPlusHaute !== null) {
    lignes.push({ libelle: "dont froid", texte: `relevé le plus chaud ${froid.format(c.froidPlusHaute)} °C`, nature: "detail" });
  }
  if (c.chaudPlusBasse !== null) {
    lignes.push({ libelle: "dont chaud", texte: `relevé le plus frais ${chaud.format(c.chaudPlusBasse)} °C`, nature: "detail" });
  }
  lignes.push(auMoins("Transport", c.transportTrajets, "trajet non assuré", "trajets non assurés"));
  lignes.push(auMoins("Internat", c.internatNuits, "nuit avec un constat", "nuits avec un constat"));
  lignes.push(jours("Accueil", c.accueilJours));
  return lignes;
}

const jourAParis = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });

/** Date du jour en France métropolitaine, `AAAA-MM-JJ`. */
export const aujourdhuiAParis = (maintenant: Date = new Date()): string => jourAParis.format(maintenant);
