// Libellés exacts affichés sur le site. Toute formulation passe par ce fichier :
// ton neutre, vocabulaire des producteurs de données, aucun mot de palmarès.
import type { CodeMoyens, Famille, FamilleCfa, Localisee, FamilleEcole, FamilleMfr, FamilleSecondDegre, NiveauFormation, Secteur, Statut } from "./types.ts";

const jjmmaaaa = (isoDate: string): string => {
  const [a, m, j] = isoDate.slice(0, 10).split("-");
  return `${j}/${m}/${a}`;
};

export const LIBELLES = {
  nonPubliePrive: "non publié pour le privé",
  nonDisponible: "non disponible",
  /** Champ que la source ne publie pas (secteur d'un centre de formation d'apprentis…). */
  nonRenseigne: "non renseigné",
  nonCouvert: "non couvert par les statistiques publiques",
  pasDeSegpa: "pas de SEGPA",
  voisinsNonCalculables: "Voisins non calculables (coordonnées absentes)",
  aucunCommentaire: "Ce document ne contient aucun commentaire : il reproduit des données publiques.",
  piedDePage: "Données : Licence Ouverte 2.0. Code : AGPL-3.0. Ce site ne commente pas les chiffres.",
  multiSites: (n: number): string => `Établissement réparti sur ${n} sites`,
  disparu: (isoDate: string, famille?: string): string => {
    const [a, m, j] = isoDate.slice(0, 10).split("-");
    const registre = famille === "mfr" ? "le répertoire RefEA" : famille === "cfa" ? "Inserjeunes" : "l'Annuaire de l'éducation";
    return `Cet établissement n'apparaît plus dans ${registre} depuis le ${j}/${m}/${a}.`;
  },
  /** Phrase en tête d'une fiche de lycée agricole : ce que l'enseignement agricole ne publie pas. */
  agricole: "Les effectifs, l'origine sociale des élèves, les enseignants et les moyens ne sont pas publiés pour l'enseignement agricole.",
  /** Maison familiale rurale : secteur et contrat, publics accueillis, réseau. */
  mfrContrat: "privé sous contrat (Agriculture)",
  /** Pastille d'un centre de formation d'apprentis que RefEA place sous la tutelle de l'Agriculture. */
  tutelleAgriculture: "Tutelle : Agriculture",
  mfrPublics: (publics: string[]): string => `Accueille : ${publics.join(", ")}`,
  /** Cellule « Publics accueillis » d'une liste : l'en-tête porte déjà le mot. */
  mfrPublicsListe: (publics: string[]): string => (publics.length > 0 ? publics.join(", ") : "non renseigné"),
  /** Liste des départements sous un compte de MFR. */
  mfrParDepartement: "Liste par département :",
  mfrParAcademie: "Liste par académie :",
  mfrReseau: (reseau: string): string => `Réseau ${reseau}`,
  /** Compte territorial des maisons familiales rurales. */
  mfrCompte: (n: number): string => (n === 1 ? "1 maison familiale rurale" : `${n} maisons familiales rurales`),
  /** Compte territorial des centres de formation d'apprentis. */
  cfaCompte: (n: number): string => (n === 1 ? "1 centre de formation d'apprentis" : `${n} centres de formation d'apprentis`),
  /** Lycée de l'enseignement agricole : remplace le libellé de famille dans l'en-tête. */
  lyceeAgricole: "Lycée agricole",
  ferme: (isoDate: string): string => `Fermé le ${jjmmaaaa(isoDate)}`,
  /** Fermeture d'une école (accord au féminin). */
  fermee: (isoDate: string): string => `Fermée le ${jjmmaaaa(isoDate)}`,
  correction: (millesime: string, isoDate: string): string => `Millésime ${millesime} corrigé par le producteur le ${jjmmaaaa(isoDate)}`,
  versionPrecedente: "version précédente",
  versionCorrigee: "version corrigée",
  successeur: "Successeur : ",
  /** `feminin` : le prédécesseur est une école (« fermée le »). */
  succedeA: (nom: string, uai: string, isoDate: string | null, feminin = false): string =>
    `Succède à ${nom} (${uai})${isoDate ? `, ${feminin ? "fermée" : "fermé"} le ${jjmmaaaa(isoDate)}` : ""}`,
} as const;

export const LIBELLES_STATUT: Record<Exclude<Statut, "ok">, string> = {
  non_publie_prive: LIBELLES.nonPubliePrive,
  non_disponible: LIBELLES.nonDisponible,
};

export const FAMILLES: Record<Famille, string> = {
  college: "Collège",
  legt: "Lycée général et technologique",
  lpo: "Lycée polyvalent",
  lp: "Lycée professionnel",
  erea: "EREA",
  maternelle: "École maternelle",
  elementaire: "École élémentaire",
  primaire: "École primaire",
  mfr: "Maison familiale rurale",
  cfa: "Centre de formation d'apprentis",
};

/** Libellés au pluriel, pour les onglets des pages de synthèse. */
export const FAMILLES_PLURIEL: Record<Famille, string> = {
  college: "Collèges",
  legt: "Lycées GT",
  lpo: "Lycées polyvalents",
  lp: "Lycées pro",
  erea: "EREA",
  maternelle: "Écoles maternelles",
  elementaire: "Écoles élémentaires",
  primaire: "Écoles primaires",
  mfr: "Maisons familiales rurales",
  cfa: "Centres de formation d'apprentis",
};

/** Familles du second degré (collèges, lycées, EREA), dans l'ordre d'affichage. */
export const FAMILLES_SECOND_DEGRE = ["college", "legt", "lpo", "lp", "erea"] as const satisfies readonly FamilleSecondDegre[];
/** Familles des écoles (premier degré). */
export const FAMILLES_ECOLES = ["maternelle", "elementaire", "primaire"] as const satisfies readonly FamilleEcole[];

/** Vrai pour une école maternelle, élémentaire ou primaire. */
export function estEcole(f: Famille): f is FamilleEcole {
  return (FAMILLES_ECOLES as readonly Famille[]).includes(f);
}

/** Vrai pour un collège, un lycée ou un EREA. */
export function estSecondDegre(f: Famille): f is FamilleSecondDegre {
  return (FAMILLES_SECOND_DEGRE as readonly Famille[]).includes(f);
}

/** Vrai pour une maison familiale rurale (ou un IREO) : ni école, ni second degré. */
export function estMfr(f: Famille): f is FamilleMfr {
  return f === "mfr";
}

/** Vrai pour un centre de formation d'apprentis : ni école, ni second degré, ni MFR. */
export function estCfa(f: Famille): f is FamilleCfa {
  return f === "cfa";
}

/**
 * Rétrécit une fiche ou une identité qui n'est pas un centre de formation d'apprentis : secteur, tutelle, adresse et
 * commune y sont renseignés (seul un CFA peut en manquer, voir `Localisation`).
 */
export function localisee<T extends { famille: Famille }>(f: T): f is Localisee<T> {
  return !estCfa(f.famille);
}

/**
 * Vrai pour une famille hors de tout calcul (maison familiale rurale, centre de formation d'apprentis) : aucun indicateur,
 * synthèse par famille, total d'élèves, budget par élève, moyens ni voisins.
 */
export function horsCalculs(f: Famille): f is FamilleMfr | FamilleCfa {
  return estMfr(f) || estCfa(f);
}

/** Libellés de la fiche école (lot 1). */
export const LIBELLES_ECOLES = {
  derniereRentree: (rentree: number): string => `Rentrée ${rentree}, dernière publiée`,
  elevesParClasse: "Élèves par classe",
  classes: "Classes",
  unNiveau: "Classes à un niveau",
  plusieursNiveaux: "Classes à plusieurs niveaux",
  ipsNonPublie: "IPS non publié pour cette école",
  ficheA4: "Fiche pour le conseil d'école",
  preelementaire: "Préélémentaire",
  ulis: "ULIS",
  ueea: "UEEA",
} as const;

const pluriel = (n: number, singulier: string, plurielle: string) => `${n} ${n > 1 ? plurielle : singulier}`;

/** Titre du PIAL en deux parties : « PIAL du collège » et le nom de la tête (qui porte le lien vers sa fiche). */
export function titrePialEnDeux(famille: Famille, nom: string): { debut: string; nom: string } {
  const f = FAMILLES[famille];
  const court = nom.toLocaleLowerCase("fr").startsWith(`${f.toLocaleLowerCase("fr")} `) ? nom.slice(f.length + 1) : nom;
  const article = /^[aeiouyéèêàâîôûh]/iu.test(f) ? "de l'" : "du ";
  return { debut: `PIAL ${article}${famille === "erea" ? f : f.toLocaleLowerCase("fr")} `, nom: court };
}

/** Données absentes, page /sources/. */
export const LIBELLES_ABSENCES = {
  titre: "Données absentes",
  evaluations: "Évaluations nationales par école : non publiées. Les résultats des évaluations nationales ne sont pas diffusés école par école ; l'observatoire n'en affiche donc aucun.",
  /** Introduction de la liste des départements sans carte scolaire publiée. */
  cartes: "Carte scolaire des collèges non publiée : les écoles de ces départements n'ont pas de collège de secteur sur leur fiche.",
  cartesToutes: "Carte scolaire des collèges : publiée pour tous les départements des écoles de l'observatoire.",
} as const;

/** Regroupement pédagogique intercommunal d'une école (Annuaire de l'éducation), dans l'en-tête de la fiche. */
export const LIBELLES_RPI = {
  disperse: "Regroupement pédagogique intercommunal dispersé",
  concentre: "Regroupement pédagogique intercommunal concentré",
} as const;

/** Rattachements d'une école (collège de secteur, PIAL, circonscription) et blocs de la fiche collège (spec, 6.4 et 6.5). */
export const LIBELLES_RATTACHEMENTS = {
  titre: "Rattachements",
  /** École publique : « Collège de secteur à l'adresse de l'école : » ; privée sous contrat : « Située dans le secteur du collège public ». */
  introSecteur: (prive: boolean): string => (prive ? "Située dans le secteur du collège public" : "Collège de secteur à l'adresse de l'école :"),
  noteSecteur: "Le secteur de collège dépend de l'adresse de chaque famille, pas de l'école fréquentée. Source : carte scolaire des collèges publics, définie par le conseil départemental.",
  notePrive: "Les écoles privées ne sont pas soumises à la carte scolaire. Le collège public de secteur d'un élève dépend de l'adresse de sa famille.",
  carteNonPubliee: "Carte scolaire non publiée pour ce département",
  nonRapprochee: "Adresse de l'école non rapprochée de la carte scolaire",
  circonscription: "Circonscription",
  pial: "PIAL",
  /**
   * « PIAL du {famille en minuscules} {nom} », avec élision devant une voyelle (« de l'école élémentaire ») ; le nom
   * perd la famille qu'il répète (« Collège Jules-Verne » → « PIAL du collège Jules-Verne »).
   */
  titrePial: (famille: Famille, nom: string): string => {
    const t = titrePialEnDeux(famille, nom);
    return `${t.debut}${t.nom}`;
  },
  definitionPial: "Le PIAL (pôle inclusif d'accompagnement localisé) organise l'accompagnement des élèves en situation de handicap.",
  enSavoirPlus: "En savoir plus",
  ecolesDuSecteur: "Écoles de son secteur",
  aucuneEcole: "Aucune école rapprochée de la carte scolaire",
  /** « {n} école(s) publique(s), {m} privée(s) sous contrat » : singulier pour 0 et 1. */
  decompte: (publiques: number, privees: number): string =>
    `${pluriel(publiques, "école publique", "écoles publiques")}, ${pluriel(privees, "privée sous contrat", "privées sous contrat")}`,
  noteListe: "Seules les écoles dont l'adresse a pu être rapprochée de la carte scolaire sont listées.",
  methode: "Méthode",
  nonPublie: "non publié",
} as const;

/** Seuils de la phrase « Aucune autre école à moins de n km » (spec, section 6.6). */
export const SEUILS_ISOLEMENT_KM = [2, 5, 10] as const;
/** Rayon de recherche des écoles proches ; aussi le seuil de la phrase quand aucune école n'est dans ce rayon. */
export const RAYON_ECOLES_PROCHES_KM = 50;

/** Bloc « Autour de l'école » : écoles les plus proches (spec, section 6.6). */
export const LIBELLES_ECOLES_PROCHES = {
  titre: "Autour de l'école",
  aucuneAMoinsDe: (km: number): string => `Aucune autre école à moins de ${km} km`,
  plusProcheMaternelle: "École maternelle ou primaire la plus proche :",
  plusProcheElementaire: "École élémentaire ou primaire la plus proche :",
  aucuneMaternelle: `Aucune école maternelle ou primaire à moins de ${RAYON_ECOLES_PROCHES_KM} km`,
  aucuneElementaire: `Aucune école élémentaire ou primaire à moins de ${RAYON_ECOLES_PROCHES_KM} km`,
  note: "Distances à vol d'oiseau, sans tenir compte du relief ni des routes.",
  sansCoordonnees: "Coordonnées de l'école non publiées",
} as const;

/**
 * Écoles d'une page commune (spec, section 6.7). « Plus d'école à {commune déléguée} depuis {année} » n'est pas
 * affiché : l'Annuaire range les écoles ouvertes d'une commune nouvelle sous son code, pas sous celui de leur commune
 * déléguée, et la phrase pourrait être fausse. Chaque commune déléguée a la liste de ses écoles fermées.
 */
export const LIBELLES_COMMUNE_ECOLES = {
  titre: "Écoles de la commune",
  plusDEcoleDepuis: (annee: number): string => `Plus d'école dans la commune depuis ${annee}`,
  fermees: "Écoles fermées depuis 2012",
  fermeesDeleguee: (deleguee: string): string => `${deleguee} : écoles fermées`,
  evolution: "Élèves et classes des écoles de la commune",
  carte: "Écoles",
  horsCarte: "Écoles non représentées sur la carte (hors du contour de la commune) :",
  csvDepartement: "Télécharger les écoles du département (CSV)",
  titreProches: "Écoles les plus proches",
  /** Depuis le centre d'une commune sans école : pas d'« autre » école. */
  aucuneAMoinsDe: (km: number): string => `Aucune école à moins de ${km} km`,
  noteProches: "Distances mesurées depuis le centre de la commune.",
  /** Commune sans contour (créée après l'édition des contours IGN) : pas de centre, pas de calcul. */
  sansCentre: "Position de la commune non disponible : écoles les plus proches non calculées",
} as const;

/** Premier degré des pages département, académie, région et France (spec, section 6.8). */
/** Classes multiniveaux des territoires (spec 2026-12-02). */
export const LIBELLES_MULTINIVEAUX = {
  titre: "Classes multiniveaux",
  chiffre: "des classes élémentaires sont multiniveaux",
  /** Devant la part du territoire parent : « Loire-Atlantique : 26,7 % ». */
  comparaison: (libelle: string): string => `${libelle} : `,
  /** « 2 écoles sur 3 ont au moins une classe multiniveaux » ; singulier pour 0 et 1. */
  ecoles: (n: string, m: string, nb: number): string =>
    `${n} ${nb > 1 ? "écoles" : "école"} sur ${m} ${nb > 1 ? "ont" : "a"} au moins une classe multiniveaux`,
  /** Colonnes courtes : le tableau tient en largeur mobile. Taille = classes élémentaires de l'école. */
  taille: "Taille de l'école",
  classes: "Classes",
  part: "Multiniveaux",
  noteTaille: "Taille de l'école : nombre de ses classes élémentaires.",
  tranches: { "1-3": "1 à 3", "4-6": "4 à 6", "7-10": "7 à 10", "11+": "11 et plus" },
  secteurs: "public · privé s. c.",
  /** « École ouverte sans typologie des classes publiée pour la rentrée, non comptée » ; `texte` : n formaté par l'appelant. */
  sansTypologie: (n: number, texte: string): string =>
    n > 1 ? `${texte} écoles sans typologie des classes publiée, non comptées` : `${texte} école sans typologie des classes publiée, non comptée`,
  note: (rentree: number): string =>
    `Classes élémentaires seulement : la maternelle n'est publiée que d'un bloc. Rentrée ${rentree}, seule rentrée publiée.`,
  colonne: "Classes multiniveaux",
} as const;

export const LIBELLES_PREMIER_DEGRE = {
  titre: "Écoles",
  ecoles: "Écoles",
  /** Mots qui suivent les nombres d'écoles par secteur (« 5 publiques · 1 privée s. c. ») : singulier pour 0 et 1. */
  secteurs: (pub: number, priv: number): [string, string] =>
    [pub > 1 ? "publiques" : "publique", priv > 1 ? "privées s. c." : "privée s. c."],
  eleves: "Élèves",
  elevesParClasse: "Élèves par classe",
  ipsMoyen: "IPS moyen des écoles",
  ipsDepp: "public · privé s. c. (DEPP)",
  ipsCalcule: "moyenne calculée par l'observatoire",
  horsContrat: "Privé hors contrat",
  /** Mot qui suit le nombre d'écoles hors contrat : singulier pour 0 et 1. */
  ecole: (n: number): string => (n > 1 ? "écoles" : "école"),
  repartitionIps: "Répartition des écoles selon l'IPS",
  evolution: "Écoles et classes",
  fermetures: "Écoles fermées par année",
  communes: "Communes du département",
  noteCommunes: "Communes qui ont, ou ont eu depuis 2012, au moins une école.",
  noteElevesParClasse: "Élèves par classe : Σ élèves ÷ Σ classes des écoles qui publient leurs classes.",
  /** « {n} école(s) sans nombre de classes publié, non comptée(s) » ; `texte` : n formaté par l'appelant. */
  sansClasses: (n: number, texte: string): string =>
    n > 1 ? `${texte} écoles sans nombre de classes publié, non comptées` : `${texte} école sans nombre de classes publié, non comptée`,
  noteFermetures: "Une fermeture par école : la fusion de deux écoles en une compte pour deux fermetures.",
  /** Dernière année du graphique des fermetures = année de la collecte : année partielle. */
  anneeEnCours: (annee: number, date: string): string => `${annee} : année en cours, fermetures connues jusqu'au ${date}`,
} as const;

/** « Preel-CP » (typologie des classes) → « Préélémentaire-CP ». */
export function libelleTypeClasse(brut: string): string {
  return brut.split("-").map((n) => (n === "Preel" ? LIBELLES_ECOLES.preelementaire : n)).join("-");
}

export const SECTEURS: Record<Secteur, string> = {
  public: "Public",
  prive_sous_contrat: "Privé sous contrat",
};

// --- Indicateurs (tâche 6 du plan) ---

export const CODES_INDICATEURS = [
  "eleves",
  "ips",
  "ecart_type_ips",
  "etp_total",
  "etp_enseignants",
  "etp_vs",
  "eleves_par_etp_ens",
  "eleves_par_etp_vs",
  "part_enseignantes",
  "part_non_titulaires",
  "part_agreges",
  "part_moins_35",
  "part_50_plus",
  "part_anciennete_moins_2",
  "part_anciennete_8_plus",
  "part_filles",
  "eleves_par_classe",
] as const;
export type CodeIndicateur = (typeof CODES_INDICATEURS)[number];

/** volume : jamais de moyenne ; ratio / part : situé par rapport aux moyennes ; indice : moyennes de la source. */
export type Genre = "volume" | "ratio" | "part" | "indice";

export interface DefIndicateur {
  libelle: string;
  genre: Genre;
  /** Nombre de décimales à l'affichage. */
  decimales: number;
}

export const INDICATEURS: Record<CodeIndicateur, DefIndicateur> = {
  eleves: { libelle: "Élèves", genre: "volume", decimales: 0 },
  ips: { libelle: "Indice de position sociale (IPS)", genre: "indice", decimales: 1 },
  ecart_type_ips: { libelle: "Écart-type de l'IPS", genre: "volume", decimales: 1 },
  etp_total: { libelle: "ETP total", genre: "volume", decimales: 1 },
  etp_enseignants: { libelle: "ETP enseignants", genre: "volume", decimales: 1 },
  etp_vs: { libelle: "ETP de vie scolaire", genre: "volume", decimales: 1 },
  eleves_par_etp_ens: { libelle: "Élèves par ETP enseignant", genre: "ratio", decimales: 1 },
  eleves_par_etp_vs: { libelle: "Élèves par ETP de vie scolaire", genre: "ratio", decimales: 1 },
  part_enseignantes: { libelle: "Part d'enseignantes", genre: "part", decimales: 1 },
  part_non_titulaires: { libelle: "Part d'enseignants non titulaires", genre: "part", decimales: 1 },
  part_agreges: { libelle: "Part d'enseignants agrégés", genre: "part", decimales: 1 },
  part_moins_35: { libelle: "Part d'enseignants de moins de 35 ans", genre: "part", decimales: 1 },
  part_50_plus: { libelle: "Part d'enseignants de 50 ans ou plus", genre: "part", decimales: 1 },
  part_anciennete_moins_2: { libelle: "Part d'enseignants présents depuis moins de 2 ans", genre: "part", decimales: 1 },
  part_anciennete_8_plus: { libelle: "Part d'enseignants présents depuis 8 ans ou plus", genre: "part", decimales: 1 },
  part_filles: { libelle: "Part de filles", genre: "part", decimales: 1 },
  eleves_par_classe: { libelle: "Élèves par classe", genre: "ratio", decimales: 1 },
};

// --- Répartitions (barres empilées) ---

export const CODES_REPARTITIONS = [
  "sexe_enseignants",
  "statuts",
  "ages",
  "anciennete",
  "sexe_eleves",
  "lv1",
  "lv2",
] as const;
export type CodeRepartition = (typeof CODES_REPARTITIONS)[number];

export const REPARTITIONS: Record<CodeRepartition, { libelle: string; categories: readonly string[] }> = {
  sexe_enseignants: { libelle: "Enseignants : femmes et hommes", categories: ["Femmes", "Hommes"] },
  statuts: {
    libelle: "Enseignants : statuts",
    categories: ["Agrégés", "Certifiés, PEPS", "PLP", "Autres titulaires", "Non titulaires"],
  },
  ages: { libelle: "Enseignants : âge", categories: ["Moins de 35 ans", "35 à 49 ans", "50 ans ou plus"] },
  anciennete: {
    libelle: "Enseignants : ancienneté dans l'établissement",
    categories: ["Moins de 2 ans", "2 à 4 ans", "5 à 7 ans", "8 ans ou plus"],
  },
  sexe_eleves: { libelle: "Élèves : filles et garçons", categories: ["Filles", "Garçons"] },
  lv1: { libelle: "Langue vivante 1", categories: ["Anglais", "Allemand", "Espagnol", "Autres"] },
  lv2: { libelle: "Langue vivante 2", categories: ["Anglais", "Allemand", "Espagnol", "Italien", "Autres"] },
};

/** Libellés lisibles des contrats du privé (libellés de l'annuaire en majuscules → texte courant). */
export const CONTRATS: Record<string, string> = {
  "CONTRAT D'ASSOCIATION TOUTES CLASSES": "Contrat d'association",
  "CONTRAT ASSOCIATION PARTIE DES CLASSES": "Contrat d'association (partie des classes)",
  "CONTRAT SIMPLE TOUTES CLASSES": "Contrat simple",
  "C0NTRAT SIMPLE POUR PARTIE DES CLASSES": "Contrat simple (partie des classes)",
  "CONTRAT PARTIE DES CLASSES SIMPLE+ASSOC": "Contrat simple et d'association (partie des classes)",
  "CONTRAT TTES CLASSES SIMPLE+ASSOCIATION": "Contrat simple et d'association",
  "SOUS CONTRAT ETABLISSEMENT AGRICOLE": "Établissement agricole sous contrat",
};

/** « Académie de Nantes », « Académie d'Orléans-Tours ». */
export function academie(libelle: string): string {
  return /^[AEIOUYÉÈÊÀÂÎÏÔÛH]/i.test(libelle) ? `Académie d'${libelle}` : `Académie de ${libelle}`;
}

export const NIVEAUX_TERRITORIAUX = {
  departement: "Département",
  academie: "Académie",
  region: "Région",
  france: "France",
} as const;

/** Libellés du bloc « Moyens de la collectivité » (budget des collèges et des lycées). */
/** Transport scolaire (spec Transport, section 6) : montants en euros, jamais par élève. */
export const LIBELLES_TRANSPORT = {
  titre: "Transport scolaire",
  fonctionnement: "Dépenses de fonctionnement",
  investissement: "Dépenses d'investissement",
  produitsServices: "Produits des services (dont participations des familles)",
  groupements: "Intercommunalités et syndicats ayant leur siège dans le département",
  groupementsNombre: (n: number) => `${n} ${n > 1 ? "groupements" : "groupement"}`,
  evolution: (unite: string) => `Évolution des dépenses de fonctionnement, en ${unite}`,
  note: "Depuis la loi NOTRe de 2015, le transport scolaire relève de la Région (depuis la rentrée 2017), sauf dans les agglomérations, où il relève de l'autorité organisatrice de la mobilité ; la Région peut en déléguer l'organisation à un département, une intercommunalité ou un syndicat. Les départements n'en gardent que le transport des élèves en situation de handicap : leurs montants sont souvent faibles, voire nuls. Ces montants ne sont pas rapportés au nombre d'élèves : l'organisation du transport scolaire peut être déléguée (départements, intercommunalités, syndicats), la participation des familles varie d'une région à l'autre, et aucun nombre d'élèves transportés n'est publié en données ouvertes. Ce sont les montants que chaque collectivité impute au transport scolaire dans ses comptes.",
  methode: "Méthode",
  arret: (e: number) => `Aucune dépense de transport scolaire n'apparaît dans les comptes de cette collectivité depuis l'exercice ${e}.`,
  absenceGenerique: (e: number) => `Aucune dépense de transport scolaire n'apparaît dans les comptes de cette collectivité pour l'exercice ${e}.`,
  /** Contexte affiché sur la page de la région, qu'elle ait des lignes ou non. */
  contextesRegion: {
    "11": "En Île-de-France, le transport scolaire est organisé par Île-de-France Mobilités, dont les comptes ne figurent pas ici.",
  } as Record<string, string>,
  absenceRegion: "Le transport scolaire n'apparaît pas dans les comptes de la Région.",
  absenceDepartement: "Aucune dépense de transport scolaire n'apparaît dans les comptes du Département ni dans ceux des intercommunalités et syndicats qui y ont leur siège.",
  nomenclatureM71: (e: number) => `${e} : comptes tenus selon la nomenclature M71, qui n'isole pas le transport scolaire.`,
  nonDisponible: "non disponible",
  exercice: (e: number) => `Exercice ${e}`,
  source: "Source : DGFiP, balances comptables des collectivités",
  csv: "⬇ Télécharger les dépenses de transport scolaire des régions (CSV)",
  colonnes: { collectivite: "Collectivité", fonctionnement: "Fonctionnement", investissement: "Investissement", produitsServices: "Produits des services" },
} as const;

/** Postes de la grille de l'audit des écoles de Marseille (2019), notés de 1 (dégradation critique) à 5 (parfait). */
export const LIBELLES_POSTES_AUDIT: Record<string, string> = {
  "02A": "Structure", "02B": "Fondations", "03": "Couverture, étanchéité, toitures", "04": "Façades, isolation des murs, doublages",
  "05A": "Menuiseries intérieures", "05B": "Menuiseries extérieures", "05C": "Cloisons légères", "05D": "Faux plafonds",
  "07B": "Revêtements des murs", "07C": "Revêtements de sols", "07D": "Mobilier", "08A": "Acoustique", "08B": "Qualité de l'air",
  "08C": "Éclairage des salles", "08D": "Hygiène", "06A": "Chauffage", "06B": "Eau chaude sanitaire", "06C": "Ascenseurs, monte-personnes",
  "06D": "Ventilation", "09A": "Évacuation en cas d'urgence", "09B": "Registre de sécurité, procès-verbaux", "09C": "Alarme incendie",
  "09D": "Éléments de sécurité générale", "09E": "Alarme anti-intrusion", "10A": "Cour", "10B": "Préau", "10C": "Jeux, tracés au sol",
  "10D": "Clôtures", "10E": "Arbres, ombrage", "11": "Réseaux d'eau", "12": "Réseaux de gaz, chauffage", "13A": "Courants forts",
  "13B": "Courants faibles", "14A": "Accessibilité", "14B": "Circulations verticales",
};

/** Écoles de Marseille : données de la Ville (carte « Votre école », audit 2019, amiante). */
export const LIBELLES_ECOLE_VILLE = {
  titre: "Bâtiment et travaux (Ville de Marseille)",
  titreCommune: "Travaux des écoles (Ville de Marseille)",
  plan: "Plan Écoles",
  vague: (v: number) => `Vague ${v} du Plan Écoles`,
  maitrise: (spem: boolean | null) => (spem === true ? "maîtrise d'ouvrage : SPEM (société publique des écoles marseillaises)" : spem === false ? "maîtrise d'ouvrage : Ville de Marseille" : null),
  livraison: (a: number) => `livraison ${a}`,
  montantIndique: "montant indiqué par la Ville",
  travaux: "Travaux du quotidien",
  travauxAnnee: (a: number) => `Travaux réalisés en ${a}`,
  nonCommunique: "Non communiqué",
  aucunTravaux: "Aucuns travaux du quotidien publiés pour cette école de 2023 à 2026.",
  releve: (d: string) => `relevé le ${d} sur marseille.fr`,
  montantsPublies: "Montants tels que publiés par la Ville, sans précision hors taxes ou toutes taxes comprises.",
  ficheVille: "fiche de l'école sur marseille.fr",
  audit: "État constaté en 2019",
  auditDate: (d: string | null) => (d ? `État constaté lors de l'audit de la Ville, visite du ${d} ; des travaux ont pu être faits depuis.` : "État constaté lors de l'audit de la Ville en 2019 ; des travaux ont pu être faits depuis."),
  echelle: "Notes de 1 à 5 : 1 = dégradation critique, 5 = parfait.",
  familles: { upep: "Structure et clos-couvert", locaux: "Locaux", equipement: "Équipements" } as Record<string, string>,
  critiques: "Postes notés 1 ou 2",
  aucunCritique: "Aucun poste noté 1 ou 2.",
  notesNonLisibles: "La synthèse de ce prestataire ne donne ses notes qu'en graphiques : elles ne sont pas reprises.",
  indisponible: "rapport indisponible sur le serveur de la Ville (voir la page Méthode)",
  synthese: "synthèse archivée",
  origine: "document d'origine",
  amiante: "Diagnostic amiante",
  amianteAnnee: (a: number | null, batiment: string | null) => `${a ?? "année non publiée"}${batiment ? ` (${batiment})` : ""}`,
  ficheAmiante: "fiche récapitulative",
  // Page commune
  ecoles: (n: number) => `${n} école${n > 1 ? "s" : ""}`,
  sansMontant: (n: number) => `${n} école${n > 1 ? "s" : ""} sans montant publié`,
  categoriesFrequentes: "Travaux les plus fréquents",
  parArrondissement: "Par arrondissement",
  projets: (p: number, chiffres: number) => `${p} projet${p > 1 ? "s" : ""} (projets chiffrés : ${chiffres})`,
  projetUnique: "Une école élémentaire et une maternelle du même groupe scolaire comptent pour un projet.",
  couverture: "Audit de 2019 : documents accessibles",
  couvertureLigne: (extraits: number, indisponibles: number) => `${extraits} extrait${extraits > 1 ? "s" : ""}, ${indisponibles} indisponible${indisponibles > 1 ? "s" : ""}`,
  officiels: "Chiffres annoncés par la Ville : plus de 1,5 Md€ pour le Plan Écoles, 188 écoles neuves ou entièrement rénovées par la SPEM (site de la Ville, consulté le 01/12/2026). Audit de 2019 : 843 signalements de criticité 1, dont 67 % traités au 16/02/2021 (description du jeu de données de la Ville).",
  licenceCarte: "Carte « Votre école » de marseille.fr : aucune licence affichée par la Ville ; données reprises comme informations publiques, avec leur source et la date du relevé.",
};

/** Bâtiment et travaux des lycées (jeux de la Région Île-de-France). */
export const LIBELLES_BATIMENT = {
  titre: "Bâtiment et travaux",
  titreTerritoire: "Bâtiments et travaux des lycées publics",
  anneeConstruction: "Année de construction",
  anneeNonPubliee: "année non publiée par la région",
  anneeNote: "Année publiée par la région, propriétaire du bâtiment. Les extensions et reconstructions partielles ne sont pas datées séparément.",
  anneePlusGrand: "Année de construction du plus grand bâtiment",
  anneePlusGrandNote: "Année du bâtiment le plus grand en surface bâtie ; chaque bâtiment est daté ci-dessous.",
  batiments: "Bâtiments",
  batimentsNote: "Bâtiments tels que la région les recense, du plus ancien au plus récent, constructions légères comprises (abris, garages) ; bâtiments hors du site exclus. L'année est celle de la construction, pas d'une rénovation.",
  surfaceTotale: (m2: string, n: number) => `${m2} m² bâtis en ${n} bâtiment${n > 1 ? "s" : ""}`,
  travauxNonPublies: "La région ne publie pas ses travaux lycée par lycée.",
  titreTerritoireSansTravaux: "Bâtiments des lycées publics",
  surfaceParDecennie: "Surface bâtie par décennie de construction",
  surfaceNote: "Surface bâtie de tous les bâtiments datés des lycées, selon leur année de construction : la part ancienne du parc se lit ici mieux que dans l'année d'un seul bâtiment.",
  operations: "Opérations votées depuis 2021",
  operationsNote:
    "Montants votés par la région (affectations et revalorisations, moins les désaffectations) : ce sont des autorisations de dépense, pas des sommes dépensées. Intitulés tels que publiés, souvent abrégés.",
  aucuneOperation: "aucune opération votée rattachée à cet établissement depuis 2021",
  ppi: "Plans pluriannuels d'investissement",
  ppiNote:
    "Grosses opérations de construction et de rénovation programmées par la région. État d'avancement tel que publié par la région : ce jeu n'est plus mis à jour régulièrement (voir la méthode).",
  colonnes: {
    operation: "Opération",
    annees: "Années",
    montant: "Montant voté",
    plan: "Plan",
    etat: "État",
    livraison: "Livraison",
    enveloppe: "Enveloppe prévue",
    lycee: "Lycée",
    commune: "Commune",
    construction: "Construction",
    nbPpi: "Opérations PPI",
    nbVotees: "Opérations votées",
    derniere: "Dernière opération",
    batiment: "Bâtiment",
    fonction: "Fonction",
    annee: "Année",
    surface: "Surface bâtie",
    niveaux: "Niveaux",
    nbBatiments: "Bâtiments",
    plusAncien: "Plus ancien",
    plusGrand: "Plus grand bâtiment",
  },
  annees: (premiere: number | null, derniere: number | null) =>
    premiere === null && derniere === null ? "—" : premiere === derniere || premiere === null ? `${derniere}` : derniere === null ? `${premiere}` : `${premiere}–${derniere}`,
  decisions: (n: number) => `${n} décision${n > 1 ? "s" : ""}`,
  methode: "Méthode",
  /** Page région ou département : ce que couvre la liste. */
  noteTerritoire: (n: number, detailles: boolean) =>
    `${n} lycée${n > 1 ? "s" : ""} public${n > 1 ? "s" : ""} dont la région publie ${detailles ? "les bâtiments" : "l'année de construction ou des travaux"}. Cliquer un lycée pour le détail ${detailles ? "de ses bâtiments" : "des opérations"}.`,
  sources: { "11": "Source : Région Île-de-France, data.iledefrance.fr", "53": "Source : Région Bretagne, couche « bâtiments des lycées »" } as Record<string, string>,
  sourceGenerique: "Source : région (données ouvertes)",
} as const;

/** Indicateurs d'encadrement H/E et E/S de la DEPP (fiche, onglet « Moyens » ; pages de territoire). */
export const LIBELLES_MOYENS = {
  titre: "Heures d'enseignement financées par l'État",
  codes: { h_e: "Heures de cours par élève et par semaine", e_s: "Élèves par classe ou groupe, en moyenne" } as Record<CodeMoyens, string>,
  sigles: { h_e: "H/E", e_s: "E/S" } as Record<CodeMoyens, string>,
  niveaux: {
    college: "Collège",
    segpa: "SEGPA",
    lgt: "Lycée général et technologique",
    lp: "Lycée professionnel",
    prepa_seconde: "Prépa seconde",
    sts: "BTS (STS)",
    cpge: "Classes prépa (CPGE)",
    erea: "EREA",
  } as Record<NiveauFormation, string>,
  nonSignificatif: "non significatif",
  nonPublie: "non publié",
  note: "Un petit établissement et les formations professionnelles ont mécaniquement plus d'heures par élève. Les cours en demi-groupe font baisser le nombre d'élèves par groupe sans changer le nombre d'élèves par classe.",
  difference: "« Élèves par ETP enseignant » (onglet Enseignants) compte des personnes ; ce tableau compte des heures de cours financées.",
  complementSource: "moyennes Σ / Σ sur les établissements du même niveau",
  /** Infobulle d'une cellule de moyenne. */
  surN: (n: number): string => `moyenne sur ${n} établissement${n > 1 ? "s" : ""}`,
  /** En-tête d'un tableau de territoire quand le privé est publié pour une autre rentrée. */
  rentreePrive: (rentree: string): string => `privé : ${rentree}`,
} as const;

/** Encart des contributions scolaires entre communes (page commune). */
export const LIBELLES_CONTRIBUTIONS = {
  titre: "Contributions scolaires entre collectivités",
  verse: "Écoles privées sous contrat (compte 6558)",
  verseAutresCommunes: "Versé pour des élèves scolarisés dans d'autres communes (compte 6558)",
  recu: "Reçu d'autres communes",
  note: "Versé : surtout le forfait des écoles privées sous contrat ; une petite part correspond aux frais de scolarité versés à d'autres communes pour des enfants de la commune (de l'ordre de 8 % au niveau national en 2025), que les comptes ne séparent pas. Reçu : participations d'autres communes, en général pour des enfants scolarisés ici.",
  sansPrive: "Aucune école privée sous contrat dans la commune depuis 2020 : le montant versé concerne des enfants scolarisés dans d'autres communes, dans le public ou le privé.",
  absence: "Les comptes de la commune ne rattachent ni forfait des écoles privées sous contrat ni frais de scolarité à l'enseignement. Elle peut les classer dans une autre rubrique, comme l'administration générale, où ils ne se distinguent pas d'autres dépenses. Ces montants sont connus de la mairie : vous pouvez lui demander le détail (délibération fixant le forfait, compte administratif).",
  /** Cellule d'un exercice antérieur à la fusion de la commune. */
  fusionnee: "commune fusionnée après cet exercice",
  source: "DGFiP, balances comptables",
  voirMethode: "Méthode",
} as const;

export const LIBELLES_BUDGET = {
  titre: "Moyens de la collectivité",
  /** Écoles : fiche d'une école publique et page commune. */
  titreCommune: "Moyens de la commune",
  postes: {
    horsPersonnel: "Fonctionnement hors personnel",
    avecPersonnel: "Fonctionnement, personnel compris",
    investissement: "Investissement",
    contributionColleges: "Contribution aux collèges privés",
    contributionLycees: "Contribution aux lycées privés",
  },
  unites: {
    parEleve: "€ par élève",
    parElevePrive: "€ par élève du privé",
  },
  absences: {
    personnelNonRattacheColleges: "personnel non rattaché aux collèges dans les comptes de la collectivité",
    personnelNonRattacheLycees: "personnel non rattaché aux lycées dans les comptes de la collectivité",
    fonctionNonDetailleeColleges: "fonction collèges non détaillée dans les comptes de la collectivité",
    fonctionNonDetailleeLycees: "fonction lycées non détaillée dans les comptes de la collectivité",
    aucunElevePrive: "aucun élève du privé sous contrat",
    collectiviteNonIdentifiee: "collectivité non identifiée dans les balances de la DGFiP",
    aucuneCollectivite: "aucune collectivité ne finance ces établissements dans les balances de la DGFiP",
    aucuneContributionIdentifiee: "aucune contribution au privé identifiée dans les comptes de la collectivité pour cet exercice",
    personnelNonRattacheEcoles: "personnel non rattaché aux écoles dans les comptes de la commune",
    budgetCommunalNonPublie:
      "Budget par fonction non publié pour cette commune (seules les communes de 3 500 habitants et plus le publient)",
    communeFusionneeApresExercice: "Commune fusionnée après cet exercice : montant par élève non calculé",
  },
  moyenne: {
    calculee: "moyenne calculée par l'observatoire",
    de: (n: number) => `moyenne de ${n} collectivité${n > 1 ? "s" : ""}`,
    nonDisponible: "moyenne non disponible",
  },
  /** Textes d'interface du bloc (en-têtes, repères). */
  interface: {
    montant: "Montant",
    ecartMoyenne: "Écart (moyenne)",
    ecartAvecPublic: "Écart avec le public",
    public: "public",
    prive: "privé sous contrat",
    collectivite: "Collectivité",
    evolution: "Évolution",
    evolutionInvestissement: "Investissement public",
    moyenneFrance: "moyenne en France",
    noteInvestissement: "L'investissement varie beaucoup d'un exercice à l'autre, au rythme des chantiers : une année haute ou basse ne dit rien à elle seule.",
    exercice: (n: number) => `exercice ${n}`,
    investissementPrive: "Investissement (privé)",
    sourceSansExercice: "DGFiP, balances comptables",
    exercicesDe: (premier: number, dernier: number) => `Exercices ${premier} à ${dernier}`,
    voirSources: "Sources et méthode",
    requeteRejouee: "Requête utilisée (rejouée sur les données actuelles du portail)",
    donneeBrute: "donnée brute",
    ecolesPubliques: "écoles publiques",
  },
  source: (exercice: number) =>
    `DGFiP, balances comptables, exercice ${exercice} · élèves à la rentrée ${exercice - 1} (DEPP)`,
  /** Écoles : ce que le montant compte et ne compte pas (lien vers /methode/#budget-communal). */
  mentionEcoles:
    "Dépenses de la commune pour ses écoles (fonction « enseignement du premier degré » de ses comptes), hors restauration et transport scolaires. Celles d'une intercommunalité ou d'un syndicat scolaire ne sont pas comptées.",
  mentionAgricole:
    "Les dépenses de la région incluent l'enseignement agricole, dont les élèves ne sont pas comptés ici : le montant par élève en est surestimé, surtout pour le privé.",
  /** Montant formaté par l'appelant (par exemple « 97,3 M€ »). */
  citesScolairesHorsMontants: (montant: string) =>
    `${montant} dépensés par la collectivité pour des cités scolaires (collège et lycée réunis) ne sont pas comptés ici : les comptes ne les répartissent pas entre collèges et lycées.`,
  mentionCitesScolaires: (pourcent: string, exercice: number) =>
    `Les comptes de la collectivité incluent des reversements entre collectivités pour des cités scolaires (environ ${pourcent} % des dépenses retenues, mesurée sur l'exercice ${exercice}).`,
} as const;

/** Libellés du bloc « Insertion des sortants » (Inserjeunes) et de ses résumés dans les listes. */
export const LIBELLES_INSERTION = {
  titre: "Insertion des sortants",
  commentLire: "Comment lire ces taux",
  entete: (cumul: string, ministere?: string): string => `Inserjeunes${ministere ? ` (${ministere})` : ""}, cumul ${cumul}`,
  ministere: { inserjeunes_pro: "Éducation nationale", inserjeunes_agri: "Agriculture", inserjeunes_cfa: "apprentissage" },
  repartition: "Répartition des sortants",
  parts: { poursuite: "Poursuite d'études", emploi6: "Emploi à 6 mois", autres: "Autres situations" },
  colonnes: {
    poursuite: "Poursuite d'études",
    emploi6: "Emploi à 6 mois",
    va: "Valeur ajoutée",
    emploi12: "Emploi à 12 mois",
    emploi18: "Emploi à 18 mois",
    emploi24: "Emploi à 24 mois",
  },
  lignes: { ensemble: "Ensemble", scolaires: "Élèves (voie scolaire)", apprentis: "Apprentis" },
  phraseVa: "Valeur ajoutée : écart entre le taux d'emploi observé et le taux attendu compte tenu du profil des sortants et du territoire.",
  note: "Les taux portent sur tous les sortants de l'établissement, du CAP au BTS, cumulés sur deux années. Ils ne se comparent pas d'un établissement à l'autre sans tenir compte des formations proposées.",
  nonPublie: "non publiée pour ce cumul",
  aucune: "pas de données d'insertion publiées pour cet établissement",
  /** Colonnes des listes. */
  listes: { poursuite: "Poursuite d'études", emploi6: "Emploi à 6 mois", va: "VA emploi" },
  /** Note de cumuls différents : une partie « cumul (source) » par source présente. */
  cumulsMeles: (parties: { cumul: string; source: string }[]): string =>
    `Cumuls différents selon la source : ${parties.map((p) => `${p.cumul} (${p.source})`).join(", ")}.`,
} as const;

/** Libellés de la section « Résultats » (brevet et baccalauréat). */
export const LIBELLES_RESULTATS = {
  titre: "Résultats",
  voies: {
    brevet_general: "Diplôme national du brevet, série générale",
    brevet_pro: "Diplôme national du brevet, série professionnelle",
    bac_gt: "Baccalauréat, voie générale et technologique",
    bac_pro: "Baccalauréat, voie professionnelle",
  },
  effectif: { brevet_general: "Candidats", brevet_pro: "Candidats", bac_gt: "Présents", bac_pro: "Présents" },
  lignes: {
    taux_reussite: "Taux de réussite",
    note_ecrit: "Note moyenne à l'écrit",
    taux_mentions: "Taux de mentions",
    tauxAccesBrevet: "Taux d'accès de la 6e à la 3e",
    tauxAccesBac: "Taux d'accès de la seconde au bac",
    mentions: "Mentions (assez bien · bien · très bien)",
  },
  colonneVa: "Valeur ajoutée",
  aucun: "pas de résultats publiés pour cet établissement",
  nonPublie: "non publié pour cette session",
  vaNonPublieePro: "valeur ajoutée non publiée pour la série professionnelle",
  phraseVa: "La valeur ajoutée compare le résultat de l'établissement à celui qu'on attendrait compte tenu de ses élèves.",
  commentLaLire: "Comment la lire",
  lienVa: "/methode/#valeur-ajoutee",
  rupture: "Réforme du baccalauréat : les séries changent à partir de la session 2021.",
  session: (s: number) => `session ${s}`,
  reussite: "Réussite",
  /** Note sous les listes et les voisins : session de chaque source de résultats affichée. */
  noteSessions: "Réussite et valeur ajoutée",
  sourcesCourtes: { brevet_general: "brevet", brevet_pro: "brevet", bac_gt: "bac GT", bac_pro: "bac pro" },
} as const;

/** Libellés des nuages IPS × réussite (pages département et académie). */
export const LIBELLES_NUAGES = {
  titres: {
    brevet_general: "Collèges : IPS et réussite au brevet (série générale)",
    bac_gt: "Lycées : IPS de la voie générale et technologique et réussite au bac",
    bac_pro: "Lycées : IPS de la voie professionnelle et réussite au bac",
  },
  note: "Chaque point est un établissement. Lignes : moyennes des points du nuage. Survolez un point pour son nom et ses valeurs ; le tableau des établissements donne le taux de réussite et la valeur ajoutée, et l'IPS de la dernière rentrée.",
  noteIpsEnsemble: "IPS de l'ensemble de l'établissement (l'IPS par voie n'est pas publié pour cette rentrée).",
  axeIps: "IPS",
  axeTaux: "Taux de réussite (%)",
  vaNonPubliee: "valeur ajoutée non publiée",
  effectif: { brevet_general: "candidats", bac_gt: "présents", bac_pro: "présents" },
} as const;

/** Mention sous une courbe d'IPS : la DEPP signale une rupture de série à la rentrée 2022. */
export const LIBELLES_IPS = {
  rupture: "rupture de série dès la rentrée 2022",
} as const;

/** Libellés du bloc « Ségrégation sociale entre collèges » (pages département ; renvoi sur les autres pages de territoire). */
export const LIBELLES_SEGREGATION = {
  titre: "Ségrégation sociale entre collèges",
  indices: {
    ensemble: "Ensemble des collèges",
    public: "Entre collèges publics",
    prive: "Entre collèges privés sous contrat",
    publicPrive: "Entre public et privé",
  },
  partPublicPrive: "Part de la ségrégation due à l'écart entre public et privé",
  colleges: "Collèges pris en compte",
  partPrive: "Part du privé",
  indicateur: "Indicateur",
  renvoi: "La DEPP publie la ségrégation sociale entre collèges par département seulement : voir les pages des départements.",
} as const;

/** Libellés des onglets des pages (territoires, communes, fiches). */
export const LIBELLES_ONGLETS = {
  synthese: "Synthèse",
  eleves: "Élèves",
  elevesClasses: "Élèves et classes",
  social: "Composition sociale",
  enseignants: "Enseignants",
  resultats: "Résultats",
  moyens: "Moyens",
  moyensCommune: "Moyens de la commune",
  alentours: "Alentours",
  colleges: "Collèges",
  lycees: "Lycées",
  ecoles: "Écoles",
  transport: "Transport",
  batiment: "Bâtiment et travaux",
  travaux: "Travaux des lycées",
  travauxEcoles: "Travaux des écoles",
  batimentsLycees: "Bâtiments des lycées",
  territoires: "Territoires",
  sources: "Sources",
  barre: "Sections de la page",
  ficheA4: "⎙ Fiche A4",
  toutImprimer: "⎙ Tout imprimer",
} as const;

/** Libellés des chiffres de la Synthèse (fiches et territoires). */
export const LIBELLES_SYNTHESE = {
  resultats: "Résultats",
  va: "valeur ajoutée",
  moyens: "Fonctionnement par élève",
  moyensPrive: "Contribution par élève",
  /** Case Moyens d'un territoire : le niveau dit de quelle dépense il s'agit. */
  moyensDepartement: "Fonctionnement par collégien",
  moyensRegion: "Fonctionnement par lycéen",
  moyensFrance: "Moyenne France, fonctionnement par collégien",
  elevesSecondDegre: "Élèves en collège et lycée",
  sommeFamilles: "somme des familles d'établissements",
  horsFamilles: (f: string[]): string => `hors ${f.join(", ")} (effectif non publié)`,
  partPrive: "Part du privé sous contrat",
  ipsColleges: "IPS moyen des collèges",
  ipsEcole: "IPS (repère département)",
  /** Voies abrégées pour la case Résultats de la Synthèse (le libellé complet reste dans l'onglet Résultats). */
  voies: { brevet_general: "Brevet", brevet_pro: "Brevet pro", bac_gt: "Bac général et techno", bac_pro: "Bac pro" },
} as const;

/** Synthèse « Moyens de la commune » en tête de la page commune : dépenses et élèves, public et privé. */
export const LIBELLES_MOYENS_COMMUNE = {
  depenses: "Dépenses de la commune pour ses écoles",
  public: "écoles publiques",
  publicHorsPersonnel: "écoles publiques, hors personnel",
  prive: "écoles privées sous contrat",
  notePrive: "dont une petite part de frais de scolarité versés à d'autres communes",
  autresCommunes: "élèves scolarisés dans d'autres communes",
  priveNonRattache: "forfait du privé non rattaché aux écoles dans ses comptes",
  titreSynthese: (n: number, r: number): string => `Moyens de la commune pour ses écoles · exercice ${n} (élèves de la rentrée ${r})`,
  ecolesPubliques: "Écoles publiques",
  ecolesPrivees: "Écoles privées sous contrat",
  couvertPublic: "tout le fonctionnement, personnel communal compris",
  couvertPublicHorsPersonnel: "fonctionnement hors personnel",
  couvertPrive: "forfait versé pour les seuls élèves qui habitent la commune, sur les dépenses retenues par la loi",
  elevesPublic: (n: string): string => `${n} élèves`,
  elevesInscrits: (n: string): string => `${n} élèves inscrits`,
  nonComparables: "Ces deux montants ne se comparent pas.",
  autresCommunesLigne: "Versé pour des élèves scolarisés dans d'autres communes",
  resume: (n: number, r: number): string => `En résumé · exercice ${n} (élèves de la rentrée ${r})`,
  colonnes: ["Total", "Par élève"],
  lignes: {
    elevesPublic: "Élèves des écoles publiques",
    elevesPrive: "Élèves des écoles privées sous contrat",
    avecPersonnel: "Fonctionnement des écoles publiques, personnel compris",
    horsPersonnel: "dont hors personnel",
    investissement: "Investissement des écoles publiques",
    versePrive: "Versé aux écoles privées sous contrat (compte 6558)",
    verseAutresCommunes: "Versé pour des élèves scolarisés dans d'autres communes (compte 6558)",
    recu: "Reçu d'autres communes",
  },
} as const;
