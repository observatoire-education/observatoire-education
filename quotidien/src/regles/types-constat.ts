import type { Granularite } from "./calendrier.ts";

export type Degre = "premier" | "second";
export type Famille = "heures" | "autres-personnels" | "batiment" | "transport" | "internat" | "accueil";
export type Quantite = "heures" | "temperature" | "trajets" | null;
/** Valeur retenue d'une température entre déclarations (minorer : froid → la plus haute, chaud → la plus basse). */
export type SensTemperature = "plus-haute" | "plus-basse";

export interface TypeConstat {
  code: string;
  famille: Famille;
  libelle: string;
  quantite(degre: Degre): Quantite;
  granularite(degre: Degre): Granularite;
  /** Compté par classe (unité de compte : la classe). */
  parClasse: boolean;
  /** Pour les types à quantité « température » : la valeur retenue. */
  sens?: SensTemperature;
  /** Le déclarant indique un motif (collecté, jamais affiché). */
  motif: boolean;
}

interface Def {
  code: string;
  famille: Famille;
  libelle: string;
  /** Quantité saisie, selon le degré. */
  quantite?: Quantite | { second: Quantite };
  parClasse?: boolean;
  sens?: SensTemperature;
  motif?: boolean;
}

function creer(d: Def): TypeConstat {
  const q = d.quantite ?? null;
  return {
    code: d.code,
    famille: d.famille,
    libelle: d.libelle,
    quantite: (degre) => (q !== null && typeof q === "object" ? (degre === "second" ? q.second : null) : q),
    granularite: (degre) =>
      d.famille === "heures" ? (degre === "premier" ? "demi" : "jour") : d.famille === "internat" ? "nuit" : "jour",
    parClasse: d.parClasse ?? false,
    ...(d.sens === undefined ? {} : { sens: d.sens }),
    motif: d.motif ?? false,
  };
}

const HEURES_2ND = { second: "heures" } as const;

const DEFINITIONS: Def[] = [
  { code: "prof-absent", famille: "heures", libelle: "Professeur absent non remplacé", quantite: HEURES_2ND, parClasse: true },
  { code: "classe-renvoyee", famille: "heures", libelle: "Classe renvoyée", quantite: HEURES_2ND, parClasse: true, motif: true },
  { code: "fermeture-totale", famille: "heures", libelle: "Établissement fermé", motif: true },
  { code: "aesh", famille: "autres-personnels", libelle: "AESH absent" },
  { code: "aed", famille: "autres-personnels", libelle: "AED / vie scolaire absent" },
  { code: "cpe", famille: "autres-personnels", libelle: "CPE absent" },
  { code: "infirmiere", famille: "autres-personnels", libelle: "Infirmière absente" },
  { code: "atsem", famille: "autres-personnels", libelle: "ATSEM absent" },
  { code: "froid", famille: "batiment", libelle: "Trop froid", quantite: "temperature", sens: "plus-haute" },
  { code: "chaud", famille: "batiment", libelle: "Trop chaud", quantite: "temperature", sens: "plus-basse" },
  { code: "fuite", famille: "batiment", libelle: "Fuite ou infiltration" },
  { code: "toilettes", famille: "batiment", libelle: "Toilettes hors service" },
  { code: "eau-chaude", famille: "batiment", libelle: "Pas d'eau chaude" },
  { code: "nuisibles", famille: "batiment", libelle: "Nuisibles" },
  { code: "electricite", famille: "batiment", libelle: "Panne d'électricité" },
  { code: "car-absent", famille: "transport", libelle: "Car absent", quantite: "trajets" },
  { code: "car-retard", famille: "transport", libelle: "Car en retard", quantite: "trajets" },
  { code: "non-pris-en-charge", famille: "transport", libelle: "Élève non pris en charge", quantite: "trajets" },
  { code: "internat-froid", famille: "internat", libelle: "Chambres trop froides", quantite: "temperature", sens: "plus-haute" },
  { code: "internat-chaud", famille: "internat", libelle: "Chambres trop chaudes", quantite: "temperature", sens: "plus-basse" },
  { code: "internat-sanitaires", famille: "internat", libelle: "Sanitaires hors service" },
  { code: "internat-surveillance", famille: "internat", libelle: "Pas de surveillance la nuit" },
  { code: "internat-ferme", famille: "internat", libelle: "Internat fermé un soir de semaine" },
  { code: "internat-sans-place", famille: "internat", libelle: "Élève sans place en internat" },
  { code: "cantine-sans-place", famille: "accueil", libelle: "Cantine ou périscolaire sans place" },
  { code: "cantine-fermee", famille: "accueil", libelle: "Cantine fermée" },
  { code: "sans-affectation", famille: "accueil", libelle: "Élève sans affectation" },
];

export const TYPES_CONSTAT: readonly TypeConstat[] = DEFINITIONS.map(creer);

export function typeConstat(code: string): TypeConstat | undefined {
  return TYPES_CONSTAT.find((t) => t.code === code);
}
