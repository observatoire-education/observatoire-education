// Registre des sources de la phase 1 (data.education.gouv.fr, API Opendatasoft v2.1).
// Champs vérifiés sur l'API le 2026-11-23.
import type { SourceCollectee, SourceId } from "@obs/shared/types";
import type { Manifest } from "./archive.ts";
import { colonnesDe, JEUX_EFFECTIFS } from "./colonnes-eleves.ts";
import { FILTRE_TRANSPORT } from "./transport-constantes.ts";

export interface Source {
  id: SourceId;
  datasetId: string;
  titre: string;
  producteur: string;
  pageUrl: string;
  /** Base de l'API Opendatasoft qui héberge le jeu, ou API_FICHIER : un fichier CSV à une URL directe (`url`). */
  api: string;
  /** API_FICHIER : URL directe du fichier CSV. */
  url?: string;
  /** API_FICHIER : date du millésime, gardée comme date de modification (le serveur n'en annonce aucune). */
  millesimeLe?: string;
  /** Clause `where` ODSQL : seul l'extrait filtré est téléchargé (budget). */
  filtre?: string;
  /** Colonnes dont l'absence fait rejeter une version téléchargée. */
  colonnesRequises: string[];
  /** true : référentiel téléchargé chaque nuit (annuaire), sans millésime. */
  referentiel: boolean;
  /**
   * true : serveur injoignable depuis GitHub Actions ; la collecte nocturne saute la source (ligne « local » au
   * journal) et elle se collecte avec `bun run collect` lancé depuis un poste. Le site garde la dernière version archivée.
   */
  collecteLocale?: boolean;
  /** Source millésimée : colonne du millésime et colonnes de la clé d'une ligne (détection des corrections). */
  millesime?: { colonne: string; cles: string[] };
}

export const PORTAIL = "https://data.education.gouv.fr";
export const API = `${PORTAIL}/api/explore/v2.1/catalog/datasets`;
export const PORTAIL_ECO = "https://data.economie.gouv.fr";
export const API_ECO = `${PORTAIL_ECO}/api/explore/v2.1/catalog/datasets`;
export const PORTAIL_IDF = "https://data.iledefrance.fr";
export const API_IDF = `${PORTAIL_IDF}/api/explore/v2.1/catalog/datasets`;

/** Jeu de la Région Île-de-France (lycées : bâtiments et travaux), retéléchargé quand sa date de modification change. */
function sourceIdf(id: SourceId, datasetId: string, titre: string, colonnesRequises: string[]): Source {
  return {
    id, datasetId, titre, producteur: "Région Île-de-France",
    pageUrl: `${PORTAIL_IDF}/explore/dataset/${datasetId}/information/`,
    api: API_IDF, colonnesRequises, referentiel: false,
  };
}
export const PORTAIL_AGRI = "https://enseignement-agricole.opendatasoft.com";
export const API_AGRI = `${PORTAIL_AGRI}/api/explore/v2.1/catalog/datasets`;

/**
 * Jeu RefEA de l'année scolaire : identifiant épinglé, sans découverte au catalogue (comme le COG). La collecte rappelle
 * au journal de passer au jeu suivant à partir du 1er octobre de l'année de fin (collect.ts, millesimePerime).
 */
export const JEU_REFEA = {
  annee: "2026-2027",
  datasetId: "refea-liste-des-etablissements-proposant-des-formations-agricoles-2026-2027",
} as const;

/** Référentiel des établissements de l'enseignement agricole (RefEA), retéléchargé chaque nuit. */
function sourceRefea(): Source {
  return {
    id: "refea", datasetId: JEU_REFEA.datasetId,
    titre: `Établissements proposant des formations agricoles (RefEA ${JEU_REFEA.annee})`,
    producteur: "Ministère de l'Agriculture (DGER)",
    pageUrl: `${PORTAIL_AGRI}/explore/dataset/${JEU_REFEA.datasetId}/information/`,
    api: API_AGRI, filtre: "uai_code_educnationale is not null", colonnesRequises: COLONNES_REFEA, referentiel: true,
  };
}

/** Pseudo-API des sources publiées comme un simple fichier CSV (Insee). */
export const API_FICHIER = "fichier";

/** Code officiel géographique au 1er janvier 2026 (Insee), page et fichiers vérifiés le 2026-11-24. */
export const PAGE_COG = "https://www.insee.fr/fr/information/8740222";
const FICHIERS_COG = "https://www.insee.fr/fr/statistiques/fichier/8740222";

/** Fichier CSV du Code officiel géographique : référentiel retéléchargé chaque nuit, colonnes en minuscules. */
function sourceCog(id: SourceId, fichier: string, titre: string, colonnesRequises: string[]): Source {
  return {
    id, datasetId: fichier, titre, producteur: "Insee", pageUrl: PAGE_COG, api: API_FICHIER,
    url: `${FICHIERS_COG}/${fichier}.csv`, millesimeLe: "2026-01-01", colonnesRequises, referentiel: true,
  };
}

/** Produit cartésien de motifs : developper("a_{x,y}_{1,2}") → a_x_1, a_x_2, a_y_1, a_y_2. */
export function developper(motif: string): string[] {
  const m = motif.match(/\{([^}]*)\}/);
  if (!m) return [motif];
  const [bloc, choix] = m as unknown as [string, string];
  return choix.split(",").flatMap((c) => developper(motif.replace(bloc, c)));
}

const cols = (...motifs: string[]): string[] => motifs.flatMap(developper);

function source(
  id: SourceId,
  datasetId: string,
  titre: string,
  colonnesRequises: string[],
  referentiel = false,
  millesime?: Source["millesime"],
): Source {
  return {
    id,
    datasetId,
    titre,
    producteur: id === "annuaire" ? "MEN" : "MEN-DEPP",
    pageUrl: `${PORTAIL}/explore/dataset/${datasetId}/information/`,
    api: API,
    colonnesRequises,
    referentiel,
    ...(millesime ? { millesime } : {}),
  };
}

/** Millésime d'une source dont la clé est l'UAI. */
const parUai = (colonne: string, uai = "uai"): Source["millesime"] => ({ colonne, cles: [uai] });

/** Liste de noms de colonnes séparés par des virgules (un ou plusieurs textes). */
const noms = (...textes: string[]): string[] => textes.flatMap((t) => t.split(","));

/** Filtre ODSQL des établissements fermés : second degré et écoles, fermés depuis 2012. */
export const FILTRE_FERMES = `date_fermeture >= date'2012-01-01' and (nature_uai_libe like "COLLEGE%" or nature_uai_libe like "LYCEE%" or nature_uai_libe like "ETAB REGIONAL%" or nature_uai_libe like "ECOLE%")`;

const IPS_ETAB = ["rentree_scolaire", "uai", "secteur", "ips", "ecart_type_de_l_ips"];
const IPS_LYCEES = noms(
  "rentree_scolaire,uai,secteur,type_de_lycee,ips_voie_gt,ips_voie_pro,ips_ensemble_gt_pro",
  "ecart_type_de_l_ips_voie_gt,ecart_type_de_l_ips_voie_pro",
);
const IVAL = noms(
  "annee,uai,secteur,presents_total,taux_reu_total,va_reu_total,taux_acces_2nde,va_acces_2nde,taux_men_total,va_men_total",
);

const COLONNES_MOYENS = noms(
  "annee,uai,niveau,h_e,e_s",
  "numerateur_h_e_nb_heures_enseignement_hebdo_devant_eleves,denominateur_h_e_somme_eleves_en_division",
  "numerateur_e_s_nb_eleves_structure_pondere_nb_heures_enseignement_structure,denominateur_e_s_nb_heures_enseignement_hebdo_devant_eleves",
);
const MILLESIME_MOYENS: Source["millesime"] = { colonne: "annee", cles: ["uai", "niveau"] };

// Inserjeunes : taux d'insertion des sortants, une ligne par UAI, cumul de deux années et public (ensemble, scolaires, apprentis).
const COLONNES_INSERJEUNES = noms(
  "annee,uai,libelle,dont_apprentis_eple,part_en_poursuite_d_etudes,part_en_emploi_6_mois_apres_la_sortie,part_des_autres_situations",
  "taux_poursuite_etudes,taux_emploi_6_mois,taux_emploi_6_mois_attendu,va_emploi_6_mois",
  "taux_emploi_12_mois,taux_emploi_18_mois,taux_emploi_24_mois",
);
const COLONNES_INSERJEUNES_CFA = COLONNES_INSERJEUNES.filter((c) => c !== "dont_apprentis_eple");
const MILLESIME_INSERJEUNES: Source["millesime"] = { colonne: "annee", cles: ["uai", "dont_apprentis_eple"] };

/** Colonnes de RefEA lues par la normalisation (maisons familiales rurales). */
const COLONNES_REFEA = noms(
  "annee_scolaire,uai_code_educnationale,uai_libelle_communication,uai_libelle_administratif,uai_nature,uai_secteur",
  "uaiprive_orgaffiliation,uai_fin_validite,uai_eleve,uai_apprenti,uai_adulte,uai_code_commune,uai_commune",
  "uai_code_departement,adressegeographique_ligne4,adressegeographique_ligne6,internat,coordonnees_geo_",
);

export const SOURCES: Record<SourceCollectee, Source> = {
  annuaire: source(
    "annuaire",
    "fr-en-annuaire-education",
    "Annuaire de l'éducation",
    cols(
      "identifiant_de_l_etablissement",
      "nom_etablissement",
      "type_etablissement",
      "statut_public_prive",
      "type_contrat_prive",
      "libelle_nature",
      "adresse_1",
      "code_postal",
      "code_commune",
      "nom_commune",
      "code_departement",
      "libelle_departement",
      "code_academie",
      "libelle_academie",
      "latitude",
      "longitude",
      "date_ouverture",
      "appartenance_education_prioritaire",
      "segpa",
      "ulis",
      "hebergement",
      "etat",
      "multi_uai",
      // premier degré (phase Écoles)
      "ecole_maternelle",
      "ecole_elementaire",
      "pial",
      "code_circonscription",
      "nom_circonscription",
      "rpi_concentre",
      "rpi_disperse",
    ),
    true,
  ),
  ips_colleges: source(
    "ips_colleges",
    "fr-en-ips-colleges-ap2023",
    "Indices de position sociale des collèges",
    cols("rentree_scolaire", "uai", "ips", "ecart_type_de_l_ips", "ips_{departemental,academique,national}_{public,prive}"),
    false,
    parUai("rentree_scolaire"),
  ),
  ips_lycees: source(
    "ips_lycees",
    "fr-en-ips-lycees-ap2023",
    "Indices de position sociale des lycées",
    cols(
      "rentree_scolaire",
      "uai",
      "type_de_lycee",
      "ips_etab",
      "ips_voie_gt",
      "ips_voie_pro",
      "ecart_type_etablissement",
      "ips_{departemental,academique,national}_{legt,lpo,lp}_{public,prive}",
    ),
    false,
    parUai("rentree_scolaire"),
  ),
  // Effectifs : les colonnes requises sont exactement celles que lit le calcul des élèves.
  effectifs_colleges: source(
    "effectifs_colleges",
    "fr-en-college-effectifs-niveau-sexe-lv",
    "Effectifs d'élèves par niveau, sexe et langue des collèges",
    colonnesDe(JEUX_EFFECTIFS[0]),
    false,
    parUai("rentree_scolaire", "numero_college"),
  ),
  effectifs_lycees_gt: source(
    "effectifs_lycees_gt",
    "fr-en-lycee_gt-effectifs-niveau-sexe-lv",
    "Effectifs d'élèves des lycées généraux et technologiques",
    colonnesDe(JEUX_EFFECTIFS[1]),
    false,
    parUai("rentree_scolaire", "numero_lycee"),
  ),
  effectifs_lycees_pro: source(
    "effectifs_lycees_pro",
    "fr-en-lycee_pro-effectifs-niveau-sexe-lv",
    "Effectifs d'élèves des lycées professionnels",
    colonnesDe(JEUX_EFFECTIFS[2]),
    false,
    parUai("rentree_scolaire", "numero_lycee"),
  ),
  personnels: source(
    "personnels",
    "fr-en-indicateurs_personnels_etablissements2d",
    "Les personnels dans les établissements du second degré",
    cols(
      "annee_de_la_rentree_scolaire",
      "uai",
      "etp_total",
      "etp_de_personnels_de_vie_scolaire",
      "etp_enseignants_hommes_et_femmes",
      "etp_de_femmes_enseignantes",
      "etp_d_enseignants_{agreges,certifies_peps,plp,titulaires_d_un_autre_corps,non_titulaires}",
      "etp_d_enseignants_de_{moins_de_35_ans,35_a_moins_de_50_ans,50_ans_ou_plus}",
      "etp_d_enseignants_ayant_une_anciennete_dans_l_etablissement_de_{moins_de_2_ans,2_ans_a_moins_de_5_ans,5_ans_a_moins_de_8_ans,8_ans_ou_plus}",
    ),
    false,
    parUai("annee_de_la_rentree_scolaire"),
  ),
  // --- Indicateurs d'encadrement H/E et E/S (champs vérifiés le 2026-12-01) : une ligne par UAI et par niveau ---
  moyens_public: source(
    "moyens_public",
    "fr-en-moyens_enseignants_2d_public",
    "Indicateurs d'encadrement H/E et E/S à la rentrée dans le secteur public",
    COLONNES_MOYENS,
    false,
    MILLESIME_MOYENS,
  ),
  moyens_prive: source(
    "moyens_prive",
    "fr-en-moyens_enseignants_2d_prive",
    "Indicateurs d'encadrement H/E et E/S à la rentrée dans le secteur privé sous contrat",
    COLONNES_MOYENS,
    false,
    MILLESIME_MOYENS,
  ),
  inserjeunes_pro: source(
    "inserjeunes_pro",
    "fr-en-inserjeunes-lycee_pro",
    "Insertion des sortants des lycées professionnels (Inserjeunes)",
    COLONNES_INSERJEUNES,
    false,
    MILLESIME_INSERJEUNES,
  ),
  inserjeunes_agri: source(
    "inserjeunes_agri",
    "fr-en-inserjeunes-lycee_pro_agri",
    "Insertion des sortants des lycées professionnels agricoles (Inserjeunes)",
    COLONNES_INSERJEUNES,
    false,
    MILLESIME_INSERJEUNES,
  ),
  // Pas de colonne `dont_apprentis_eple` : toutes les lignes portent sur des apprentis ; une ligne par UAI et par cumul.
  inserjeunes_cfa: source(
    "inserjeunes_cfa",
    "fr-en-inserjeunes-cfa",
    "Insertion des apprentis par centre de formation d'apprentis (Inserjeunes)",
    COLONNES_INSERJEUNES_CFA,
    false,
    { colonne: "annee", cles: ["uai"] },
  ),
  // Maisons familiales rurales et IREO (enseignement agricole privé sous contrat) : identité et publics accueillis.
  refea: sourceRefea(),
  // --- Phase 4 : résultats, IPS des anciennes séries, ségrégation, établissements fermés (champs vérifiés le 2026-11-24) ---
  fermes: {
    ...source(
      "fermes",
      "fr-en-etablissements-fermes",
      "Établissements fermés",
      noms(
        "numero_uai,appellation_officielle,secteur_public_prive_libe,date_ouverture,date_fermeture,adresse_uai,code_postal_uai",
        "code_commune,libelle_commune,code_departement,libelle_departement,code_academie,libelle_academie",
        "nature_uai_libe,latitude,longitude",
      ),
    ),
    filtre: FILTRE_FERMES,
  },
  ips_colleges_2016: source(
    "ips_colleges_2016",
    "fr-en-ips_colleges",
    "Indices de position sociale des collèges (2016-2021)",
    IPS_ETAB,
    false,
    parUai("rentree_scolaire"),
  ),
  ips_colleges_2022: source(
    "ips_colleges_2022",
    "fr-en-ips-colleges-ap2022",
    "Indices de position sociale dans les collèges (2022)",
    [...IPS_ETAB, "effectifs"],
    false,
    parUai("rentree_scolaire"),
  ),
  ips_lycees_2016: source(
    "ips_lycees_2016",
    "fr-en-ips_lycees",
    "Indices de position sociale des lycées (2016-2021)",
    IPS_LYCEES,
    false,
    parUai("rentree_scolaire"),
  ),
  ips_lycees_2022: source(
    "ips_lycees_2022",
    "fr-en-ips-lycees-ap2022",
    "Indices de position sociale dans les lycées (2022)",
    [...IPS_LYCEES, "effectifs_voie_gt", "effectifs_voie_pro", "effectifs_ensemble_gt_pro"],
    false,
    parUai("rentree_scolaire"),
  ),
  ips_erea_2016: source(
    "ips_erea_2016",
    "fr-en-ips_erea",
    "Indices de position sociale des EREA (2016-2021)",
    IPS_ETAB,
    false,
    parUai("rentree_scolaire"),
  ),
  ips_erea: source(
    "ips_erea",
    "fr-en-ips-erea-ap2022",
    "Indices de position sociale des EREA (à partir de 2022)",
    [...IPS_ETAB, ...cols("ips_{departemental,academique,national}_{public,prive}")],
    false,
    parUai("rentree_scolaire"),
  ),
  ivac: source(
    "ivac",
    "fr-en-indicateurs-valeur-ajoutee-colleges",
    "Indicateurs de valeur ajoutée des collèges",
    noms(
      "session,uai,secteur,nb_candidats_g,taux_de_reussite_g,va_du_taux_de_reussite_g,nb_candidats_p,taux_de_reussite_p",
      "note_a_l_ecrit_g,va_de_la_note_g,note_a_l_ecrit_p,taux_d_acces_6eme_3eme,nb_mentions_ab_g,nb_mentions_b_g,nb_mentions_tb_g",
    ),
    false,
    parUai("session"),
  ),
  ival_gt: source(
    "ival_gt",
    "fr-en-indicateurs-de-resultat-des-lycees-gt_v2",
    "Indicateurs de résultat des lycées d'enseignement général et technologique",
    IVAL,
    false,
    parUai("annee"),
  ),
  ival_pro: source(
    "ival_pro",
    "fr-en-indicateurs-de-resultat-des-lycees-pro_v2",
    "Indicateurs de résultat des lycées professionnels",
    IVAL,
    false,
    parUai("annee"),
  ),
  segregation: source(
    "segregation",
    "fr-en-indicateur_segregation_sociale_colleges",
    "Indicateurs de ségrégation sociale entre collèges dans les départements",
    noms(
      "annee,dep,nb_coll_calcul,poids_prive_calcul,i_entropie_tot,i_entropie_pu,i_entropie_pr,i_entropie_interpupr",
      "contrib_pu,contrib_pr,contrib_interpupr",
    ),
    false,
    parUai("annee", "dep"),
  ),
  // --- Phase Écoles : premier degré (champs vérifiés sur l'API le 2026-11-24) ---
  effectifs_ecoles: source(
    "effectifs_ecoles",
    "fr-en-ecoles-effectifs-nb_classes",
    "Effectifs d’élèves par école",
    // les colonnes que lit le calcul des élèves et des classes (colonnes-eleves.ts)
    colonnesDe(JEUX_EFFECTIFS.find((j) => j.source === "effectifs_ecoles")!),
    false,
    parUai("rentree_scolaire", "numero_ecole"),
  ),
  ips_ecoles_2016: source(
    "ips_ecoles_2016",
    "fr-en-ips_ecoles_v2",
    "Indices de position sociale des écoles (2016-2021)",
    ["rentree_scolaire", "uai", "secteur", "ips"],
    false,
    parUai("rentree_scolaire"),
  ),
  // Moyennes territoriales publiées avec chaque IPS (national, académique, départemental ; ensemble, public, privé).
  ips_ecoles: source(
    "ips_ecoles",
    "fr-en-ips-ecoles-ap2022",
    "Indices de position sociale des écoles (à partir de 2022)",
    cols("rentree_scolaire", "uai", "secteur", "ips", "ips_{national,academique,departemental}{,_public,_prive}"),
    false,
    parUai("rentree_scolaire"),
  ),
  personnels_ecoles: source(
    "personnels_ecoles",
    "fr-en-indicateurs_personnels_etablissements1d",
    "Les personnels dans les établissements du premier degré",
    cols(
      "annee_de_la_rentree_scolaire",
      "secteur",
      "identifiant_de_l_etablissement",
      "etp_d_enseignants_hommes_et_femmes",
      "etp_de_femmes_enseignantes",
      "etp_d_enseignants_de_{moins_de_35_ans,35_a_moins_de_50_ans,50_ans_ou_plus}",
      "etp_d_enseignants_ayant_une_anciennete_dans_l_etablissement_de_{moins_de_2_ans,2_ans_a_moins_de_5_ans,5_ans_a_moins_de_8_ans,8_ans_ou_plus}",
    ),
    false,
    parUai("annee_de_la_rentree_scolaire", "identifiant_de_l_etablissement"),
  ),
  classes_ecoles: source(
    "classes_ecoles",
    "fr-en-typologie-des-classes-dans-les-etablissements-du-premier-degre_v2",
    "Typologie des classes dans les établissements du premier degré",
    ["annee", "uai", "libelle_secteur", "type_classe", "nb_classes"],
    false,
    { colonne: "annee", cles: ["uai", "type_classe"] },
  ),
  ecoles_ep: source(
    "ecoles_ep",
    "fr-en-ecoles-ep",
    "Écoles éducation prioritaire",
    ["rs", "uai", "appartep", "nbeleves", "nbclasses", "secteurn"],
    false,
    parUai("rs"),
  ),
  // Référentiel sans millésime (environ 500 000 tronçons, export Parquet de 7 Mo) : une commune entière
  // (type_et_libelle vide) ou un tronçon de voie (numéros de début et de fin, parité P, I ou PI) par ligne.
  carte_scolaire: {
    ...source(
      "carte_scolaire",
      "fr-en-carte-scolaire-colleges-publics",
      "Carte scolaire des collèges publics",
      noms(
        "code_departement,code_insee,lieu_dit,type_et_libelle,n_de_voie_debut,indice_de_repetition_debut",
        "n_de_voie_fin,indice_de_repetition_fin,parite,code_rne",
      ),
      true,
    ),
    producteur: "MEN-DGESCO",
  },
  // --- Code officiel géographique (Insee) : fichiers CSV UTF-8, séparateur virgule, sans BOM ---
  // Mouvements depuis 1943 (fusions, communes nouvelles, rétablissements, changements de code) : chaînes de fusions.
  cog_mouvements: sourceCog(
    "cog_mouvements",
    "v_mvt_commune_2026",
    "Code officiel géographique : mouvements des communes",
    noms("mod,date_eff,typecom_av,com_av,libelle_av,typecom_ap,com_ap,libelle_ap"),
  ),
  // Communes en vigueur, communes déléguées (COMD), associées (COMA) et arrondissements (ARM) avec leur commune parente.
  cog_communes: sourceCog(
    "cog_communes",
    "v_commune_2026",
    "Code officiel géographique : liste des communes",
    noms("typecom,com,libelle,comparent"),
  ),
  // --- Région Île-de-France, data.iledefrance.fr (champs vérifiés sur l'API le 2026-11-25) ---
  // Année de construction des lycées, par UAI (seule région à la publier en données ouvertes à cette date).
  idf_lycees: sourceIdf(
    "idf_lycees",
    "lycees-donnees-generales",
    "Lycées – données générales",
    noms("code_uai,statut,annee_construction,date_maj"),
  ),
  // Opérations de construction et de rénovation programmées dans un plan pluriannuel d'investissement (2001-2027).
  idf_ppi: sourceIdf(
    "idf_ppi",
    "operations-de-construction-et-de-renovation-dans-les-lycees-francilens",
    "Opérations de construction et de rénovation dans les lycées franciliens",
    noms("codeuai,ppi,annee_d_individualisation,titreoperation,enveloppe_prev_en_meur,etat_d_avancement,annee_de_livraison"),
  ),
  // Opérations directes votées depuis 2021 (montant voté, pas réalisé ; UAI pas toujours renseigné).
  idf_operations: sourceIdf(
    "idf_operations",
    "donnees-budgetaires-lycees-operations-directes",
    "Données budgétaires des lycées – opérations directes votées",
    noms("annee_de_la_decision,date_deliberation,code_uai_ex_rne,dossier,type_de_decision,montant_vote"),
  ),
  // --- Région Bretagne : bâtiments des lycées (couche WFS rb:batiment_lycee, Licence ouverte, vérifiée le 2026-11-25) ---
  // Un bâtiment par ligne ; code_batiment = UAI (8 caractères) + numéro. Le serveur n'annonce pas de date : référentiel
  // retéléchargé chaque nuit, une version n'est archivée que si son contenu change. Date : fiche de métadonnées.
  bzh_batiments: {
    id: "bzh_batiments",
    datasetId: "rb:batiment_lycee",
    titre: "Bâtiments des lycées gérés par la Région Bretagne",
    producteur: "Région Bretagne",
    pageUrl: "https://geobretagne.fr/geonetwork/srv/fre/catalog.search#/metadata/b4955d8e-3473-45e7-a3c7-a9d2cd53637b",
    api: API_FICHIER,
    url: "https://ows.region-bretagne.fr/geoserver/rb/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=rb:batiment_lycee&outputFormat=csv"
      + "&propertyName=code_batiment,lycee,ville,lib_batiment,fonction_principale,surface_emprise,nb_niv,surface_bati,annee_construction,hors_site",
    millesimeLe: "2025-05-26",
    colonnesRequises: noms("code_batiment,lib_batiment,fonction_principale,nb_niv,surface_bati,annee_construction,hors_site"),
    referentiel: true,
    // Le serveur expire depuis GitHub Actions (vérifié le 2026-11-26) mais répond depuis un poste en France.
    collecteLocale: true,
  },
  // Ville de Marseille : diagnostics techniques amiante des écoles (fiche récapitulative par école ou bâtiment, avec UAI).
  // Fichier CSV de datasud.fr, retéléchargé chaque nuit ; une version n'est archivée que si son contenu change. Le client
  // fichier met les noms de colonnes en minuscules : les colonnes requises le sont aussi.
  marseille_dta: {
    id: "marseille_dta",
    datasetId: "marseille-diagnotic-technique-amiante-des-ecoles",
    titre: "Diagnostic technique amiante des écoles",
    producteur: "Ville de Marseille",
    pageUrl: "https://www.data.gouv.fr/datasets/marseille-diagnotic-technique-amiante-des-ecoles",
    api: API_FICHIER,
    url: "https://www.datasud.fr/fr/dataset/datasets/4129/resource/5246/download/",
    millesimeLe: "2024-10-22",
    colonnesRequises: ["etab_code_uai", "etab_batiment", "dta_annee", "dta_url"],
    referentiel: true,
  },
};

// --- Budget des collectivités (DGFiP, data.economie.gouv.fr) : un jeu par exercice, extrait filtré ---

/** Identifiants irréguliers des jeux annuels (vérifiés le 2026-11-24) ; les exercices suivants sont découverts au catalogue. */
export const EXERCICES_BUDGET: Record<number, string> = {
  2020: "balances-comptables-des-collectivites-et-des-etablissements-publics-locaux-avec7",
  2021: "balances-comptables-des-collectivites-et-des-etablissements-publics-locaux-avec8",
  2022: "balances-comptables-des-collectivites-et-des-etablissements-publics-locaux-2022",
  2023: "balances-comptables-des-collectivites-et-des-epl-avec-fonction-2023",
  2024: "balances-comptables-des-collectivites-et-des-etablissements-publics-locaux-avec-la-presentation-croisee-nature-fonction-2024",
  2025: "balances-comptables-des-collectivites-et-des-etablissements-publics-locaux-avec-la-presentation-croisee-nature-fonction-2025",
};

/**
 * Fonction collèges (221) et lycées (222, 223), seules ou précédées d'un chapitre 90 à 94 ; 22 et ses chapitres
 * 90 à 94 (9322…) : non détaillée ; 24 (cités scolaires, M57) et ses chapitres (9324…) : signalée, hors montants par élève.
 */
const FONCTIONS_BUDGET = [
  ...["221", "222", "223", "22", "24"].flatMap((f) => ["", "90", "91", "92", "93", "94"].map((p) => `${p}${f}`)),
];
const liste = (valeurs: string[]) => valeurs.map((v) => `"${v}"`).join(",");

/**
 * Écoles (enseignement du premier degré, M14 et M57) : 21 et tout code qui commence par 21 (211 maternelles,
 * 212 élémentaires, 213 classes regroupées, détails locaux comme 2121), seul ou précédé d'un chapitre 90 à 94.
 */
const PREFIXES_ECOLES = ["", "90", "91", "92", "93", "94"].map((p) => `${p}21`);

/**
 * Services communs de l'enseignement (20, 201) des communes et de la Ville de Paris, seuls ou précédés d'un chapitre
 * 90 à 94 : collectés pour les seuls comptes des contributions entre communes (6558 versé aux écoles privées et
 * frais de scolarité, 74741 et 74748 reçus). `020` (administration générale) n'en fait pas partie.
 */
const PREFIXES_COMMUNS = ["", "90", "91", "92", "93", "94"].map((p) => `${p}20`);
const COMPTES_CONTRIBUTIONS = ["6558", "74741", "74748"];

export const FILTRE_BUDGET = `cbudg = "1" and (`
  + `(categ in (${liste(["DEPT", "REG", "CTU", "ML", "PARIS"])}) and fonction in (${liste(FONCTIONS_BUDGET)}))`
  + ` or (categ in (${liste(["Commune", "SYND", "PARIS"])}) and (${PREFIXES_ECOLES.map((p) => `startswith(fonction, "${p}")`).join(" or ")}))`
  + ` or (categ in (${liste(["Commune", "PARIS"])}) and compte in (${liste(COMPTES_CONTRIBUTIONS)})`
  + ` and (${PREFIXES_COMMUNS.map((p) => `startswith(fonction, "${p}")`).join(" or ")})))`;

export const COLONNES_BUDGET = [
  ...["exer", "ident", "siren", "lbudg", "categ", "ndept", "insee", "cregi", "cbudg", "nomen", "fonction", "compte"],
  ...["obnetdeb", "obnetcre", "oobdeb", "oobcre"],
];

export function sourceBudget(exercice: number, datasetId: string): Source {
  return {
    id: `budget_${exercice}`,
    datasetId,
    titre: `Balances comptables des collectivités, présentation croisée nature-fonction ${exercice}`,
    producteur: "DGFiP",
    pageUrl: `${PORTAIL_ECO}/explore/dataset/${datasetId}/information/`,
    api: API_ECO,
    filtre: FILTRE_BUDGET,
    colonnesRequises: COLONNES_BUDGET,
    referentiel: false,
    // insee : la commune ; fonction : distingue les écoles de la Ville de Paris (21x) de ses collèges (221).
    millesime: { colonne: "exer", cles: ["categ", "ndept", "cregi", "lbudg", "insee", "fonction"] },
  };
}

/** Transport scolaire d'un exercice : même jeu DGFiP que le budget, filtre propre (transport-constantes.ts). */
export function sourceTransport(exercice: number, datasetId: string): Source {
  return {
    id: `transport_${exercice}`,
    datasetId,
    titre: `Balances comptables des collectivités, transport scolaire ${exercice}`,
    producteur: "DGFiP",
    pageUrl: `${PORTAIL_ECO}/explore/dataset/${datasetId}/information/`,
    api: API_ECO,
    filtre: FILTRE_TRANSPORT,
    colonnesRequises: COLONNES_BUDGET,
    referentiel: false,
    millesime: { colonne: "exer", cles: ["categ", "ndept", "cregi", "lbudg", "siren", "fonction"] },
  };
}

/** Sources de phase 1 + exercices budget connus + jeux découverts au catalogue (enregistrés dans le manifest). */
export function toutesSources(manifest: Manifest): Source[] {
  const budgets = new Map<number, string>(Object.entries(EXERCICES_BUDGET).map(([e, d]) => [Number(e), d]));
  for (const [id, datasetId] of manifest.jeuxDecouverts()) {
    const exercice = Number(id.replace("budget_", ""));
    if (!budgets.has(exercice)) budgets.set(exercice, datasetId);
  }
  const exercices = [...budgets].sort(([a], [b]) => a - b);
  return [
    ...Object.values(SOURCES),
    ...exercices.map(([e, d]) => sourceBudget(e, d)),
    ...exercices.map(([e, d]) => sourceTransport(e, d)),
  ];
}
