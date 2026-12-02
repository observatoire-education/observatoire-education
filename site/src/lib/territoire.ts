// Aides des pages de territoire (France, académie, département, commune) : synthèses, lignes de liste, CSV.
import { comparerCollectivites, type NiveauBudget } from "@obs/shared/collectivites";
import type { BudgetCollectivite, CollectiviteTransport, DonneesTerritoire, LigneCfa, LigneListe, LigneMfr, LigneTerritoire, SyntheseFamille } from "@obs/shared/donnees";
import { date, entier } from "@obs/shared/format";
import { FAMILLES, FAMILLES_ECOLES, FAMILLES_SECOND_DEGRE, LIBELLES_PREMIER_DEGRE } from "@obs/shared/libelles";
import type { Famille, FamilleSecondDegre, LigneEcole, ResumeInsertion, ResumeResultat } from "@obs/shared/types";

/** Familles des pages de territoire : second degré seulement (les écoles n'y figurent pas). */
export const ORDRE_FAMILLES: FamilleSecondDegre[] = [...FAMILLES_SECOND_DEGRE];

export const famillesDe = (d: DonneesTerritoire): [FamilleSecondDegre, SyntheseFamille][] =>
  ORDRE_FAMILLES.flatMap((f) => (d.familles[f] ? [[f, d.familles[f]!] as [FamilleSecondDegre, SyntheseFamille]] : []));

/** Pluriel des familles dans une phrase (« 2 lycées professionnels ») ; le sigle EREA est invariable. */
const PLURIEL: Record<Famille, string> = {
  college: "collèges",
  legt: "lycées généraux et technologiques",
  lpo: "lycées polyvalents",
  lp: "lycées professionnels",
  erea: "EREA",
  maternelle: "écoles maternelles",
  elementaire: "écoles élémentaires",
  primaire: "écoles primaires",
  mfr: "maisons familiales rurales",
  cfa: "centres de formation d'apprentis",
};

/** Nom d'une famille dans une phrase : en minuscules, au singulier ou au pluriel selon n ; EREA reste un sigle. */
export const nomFamille = (f: Famille, n: number): string =>
  f === "erea" ? FAMILLES.erea : n > 1 ? PLURIEL[f] : FAMILLES[f].toLowerCase();

/** Valeur de tri d'une cellule numérique (vide si absente : triée en dernier). */
export const valeurTri = (v: number | null): string => (v === null ? "" : String(Math.round(v * 100) / 100));

const COLONNES_CSV = [
  "uai", "nom", "famille", "secteur", "commune", "ep", "eleves", "eleves_par_etp_ens", "eleves_par_etp_vs",
  "part_enseignantes", "ips",
  "session_brevet", "reussite_brevet", "va_brevet", "session_bac_gt", "reussite_bac_gt", "va_bac_gt",
  "session_bac_pro", "reussite_bac_pro", "va_bac_pro",
  // ajoutées à la fin, pour ne pas décaler les colonnes existantes
  "rentree_eleves", "rentree_ips",
  // insertion des sortants (Inserjeunes, ligne « ensemble » du dernier cumul), ajoutées à la fin elles aussi
  "poursuite_etudes", "emploi_6_mois", "va_emploi_6_mois", "cumul_insertion",
] as const;

/** Résumés d'une ligne : brevet (série générale, sinon professionnelle), bac GT, bac pro ; vide si absent, jamais 0. */
const colonnesReussite = (r: ResumeResultat[]): (number | null)[] =>
  [
    r.find((x) => x.voie === "brevet_general") ?? r.find((x) => x.voie === "brevet_pro"),
    r.find((x) => x.voie === "bac_gt"),
    r.find((x) => x.voie === "bac_pro"),
  ].flatMap((x) => [x?.session ?? null, x?.taux ?? null, x?.va ?? null]);

/** Résumé d'insertion d'une ligne : vide si non publié, jamais 0. */
const colonnesInsertion = (i: ResumeInsertion | null): (string | number | null)[] =>
  [i?.poursuite ?? null, i?.emploi6 ?? null, i?.vaEmploi6 ?? null, i?.cumul ?? null];

/**
 * Champ CSV. Un texte qui commence par =, +, -, @, tabulation ou retour chariot est préfixé d'une
 * apostrophe, pour qu'aucun tableur ne l'interprète comme une formule ; les nombres sont laissés tels quels.
 */
const champ = (v: string | number | null): string => {
  if (v === null) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

const COLONNES_CSV_ENFANTS = [
  "code", "libelle", "etablissements_public", "etablissements_prive", "eleves_public", "eleves_prive", "part_prive",
  "ecart_ips_colleges", "part_multiniveaux",
] as const;

const csv = (colonnes: readonly string[], lignes: (string | number | null)[][]): string =>
  `${[colonnes.join(";"), ...lignes.map((l) => l.map(champ).join(";"))].join("\n")}\n`;

/**
 * CSV (séparateur « ; », point décimal) ; une absence est vide, ou porte son statut (« non_publie_prive »).
 * Département et commune : un établissement par ligne ; région, académie et France : un territoire enfant par ligne.
 */
export function csvTerritoire(d: DonneesTerritoire): string {
  if (d.ref.niveau === "academie" || d.ref.niveau === "france" || d.ref.niveau === "region") {
    return csv(COLONNES_CSV_ENFANTS, d.enfants.map((e: LigneTerritoire) => [
      e.ref.code, e.ref.libelle, e.compte.public, e.compte.prive, e.eleves.public, e.eleves.prive, e.partPrive,
      e.ecartIpsColleges, e.partMultiniveaux,
    ]));
  }
  const secondDegre = famillesDe(d).flatMap(([famille, s]) =>
    s.liste.map((l: LigneListe) => [
      l.uai, l.nom, famille, l.secteur, l.commune, l.ep, l.eleves, l.elevesParEtpEns,
      l.elevesParEtpVs ?? (l.statutVs === "non_publie_prive" ? "non_publie_prive" : null),
      l.partEnseignantes, l.ips, ...colonnesReussite(l.reussite), l.rentreeEleves, l.rentreeIps, ...colonnesInsertion(l.insertion),
    ]),
  );
  // Maisons familiales rurales, après le second degré : famille « mfr », privé sous contrat, sans effectifs ni indicateurs.
  const mfr = (d.mfr?.liste ?? []).map((m: LigneMfr) => [
    m.uai, m.nom, "mfr", "prive_sous_contrat", m.commune, null, null, null, null, null, null, ...colonnesReussite([]), null, null,
    ...colonnesInsertion(m.insertion),
  ]);
  // Centres de formation d'apprentis : famille « cfa », secteur non publié (vide), commune vide si non publiée.
  const cfa = (d.cfa?.liste ?? []).map((c: LigneCfa) => [
    c.uai, c.nom, "cfa", null, c.commune, null, null, null, null, null, null, ...colonnesReussite([]), null, null,
    ...colonnesInsertion(c.insertion),
  ]);
  // Écoles ouvertes (commune : celles de sa page ; département : toutes), après le second degré, par famille puis par
  // nom ; les colonnes sans objet pour une école restent vides.
  const ecoles: (LigneEcole & { ep: string | null })[] = d.ref.niveau === "commune" ? (d.ecoles?.ecoles ?? []) : (d.listeEcoles ?? []);
  // Rentrées des listes d'écoles (les mêmes pour la commune et le département), vides sans valeur.
  const rentrees = (d.ref.niveau === "commune" ? d.ecoles?.rentrees : d.premierDegre?.rentrees) ?? { eleves: null, ips: null };
  const lignesEcoles = FAMILLES_ECOLES.flatMap((famille) =>
    ecoles.filter((e) => e.famille === famille).map((e) => [
      e.uai, e.nom, famille, e.secteur, e.commune, e.ep, e.eleves, null, null, null, e.ips, ...colonnesReussite([]),
      e.eleves === null ? null : rentrees.eleves, e.ips === null ? null : rentrees.ips, ...colonnesInsertion(null),
    ]));
  return csv(COLONNES_CSV, [...secondDegre, ...mfr, ...cfa, ...lignesEcoles]);
}

/**
 * Part des élèves du privé (%) : null si les élèves sont inconnus ; 0 quand le territoire n'a aucun
 * établissement privé (`aucunPrive`) et que les élèves du public sont connus.
 */
export function partPrive(e: { public: number | null; prive: number | null }, aucunPrive = false): number | null {
  if (aucunPrive && e.prive === null && e.public) return 0;
  const t = e.public === null && e.prive === null ? null : (e.public ?? 0) + (e.prive ?? 0);
  return t && e.prive !== null ? (100 * e.prive) / t : null;
}

const COLONNES_CSV_BUDGET = [
  "collectivite", "libelle", "exercice", "rentree", "eleves_public", "eleves_prive", "fonct_hors_personnel_par_eleve",
  "fonct_avec_personnel_par_eleve", "invest_public_par_eleve", "contribution_prive_par_eleve", "invest_prive_par_eleve",
  "statut_personnel",
] as const;

const arrondi = (v: number | null): number | null => (v === null ? null : Math.round(v * 100) / 100);

const COLONNES_CSV_TRANSPORT = ["collectivite", "libelle", "exercice", "fonctionnement", "investissement", "produits_services", "nomenclature_m71"] as const;
const euros = (v: number | null) => (v === null ? null : Math.round(v));

/**
 * Transport scolaire des régions et CTU, une ligne par collectivité et par exercice, en euros ; absence : cellule vide ;
 * `nomenclature_m71` : « oui » quand les comptes de l'exercice, tenus en M71, n'isolent pas le transport scolaire.
 */
export function csvTransport(regions: CollectiviteTransport[]): string {
  const lignes = regions.flatMap((c) => c.serie.map((e) => [
    c.id, c.libelle, e.exercice, euros(e.fonctionnement), euros(e.investissement), euros(e.produitsServices),
    e.nomenclatureM71 ? "oui" : null,
  ]));
  return csv(COLONNES_CSV_TRANSPORT, lignes);
}

/**
 * Budget des collectivités d'un niveau, une ligne par collectivité et par exercice (tri par libellé puis exercice).
 * Une absence est une cellule vide, jamais « 0 » ; `statut_personnel` dit pourquoi le personnel manque (« ok » sinon).
 */
export function csvBudget(collectivites: BudgetCollectivite[], niveau: NiveauBudget): string {
  const lignes = [...collectivites]
    .filter((c) => c.niveau === niveau)
    .sort(comparerCollectivites)
    .flatMap((c) =>
      [...c.exercices].sort((a, b) => a.exercice - b.exercice).map((e) => [
        c.id, c.libelle, e.exercice, e.rentree, e.eleves.public, e.eleves.prive,
        arrondi(e.public.horsPersonnel.parEleve), arrondi(e.public.avecPersonnel.parEleve), arrondi(e.public.investissement.parEleve),
        arrondi(e.prive.fonctionnement.parEleve), arrondi(e.prive.investissement.parEleve), e.public.avecPersonnel.statut,
      ]),
    );
  return csv(COLONNES_CSV_BUDGET, lignes);
}

/** « 1 académie », « 12 académies » (nombre à la française, pluriel dès 2). */
export function pluriel(n: number, nom: string): string {
  return `${entier(n)} ${nom}${n > 1 ? "s" : ""}`;
}

/** Initiale de classement d'un nom : sans accent, en capitale (« Écouflant » → « E »). */
export const initiale = (nom: string): string => nom.normalize("NFD").replace(/\p{M}/gu, "").charAt(0).toUpperCase();

/** Communes regroupées par initiale, dans l'ordre reçu (déjà trié par nom). */
export function parInitiale<T extends { libelle: string }>(communes: T[]): [string, T[]][] {
  return [...Map.groupBy(communes, (c) => initiale(c.libelle))];
}

/**
 * Écoles fermées par année, de 2012 à `jusqua` (ou à la dernière fermeture si elle est plus tardive) : une année
 * absente de la liste des fermés est une année sans fermeture (la liste est complète depuis 2012), donc 0.
 */
/**
 * Note sous les écoles fermées par année quand la dernière année du graphique est celle de la collecte de la liste
 * des fermés : année en cours, donc partielle (fermetures connues jusqu'à la date de collecte). null sinon.
 */
export function noteAnneeEnCours(fermetures: [number, number][], collecteLe: string | undefined): string | null {
  const derniere = fermetures.at(-1)?.[0];
  if (derniere === undefined || !collecteLe || derniere !== Number(collecteLe.slice(0, 4))) return null;
  return LIBELLES_PREMIER_DEGRE.anneeEnCours(derniere, date(collecteLe));
}

export function fermeturesParAnnee(fermetures: [number, number][], jusqua: number | null): [number, number][] {
  if (fermetures.length === 0) return [];
  const n = new Map(fermetures);
  const fin = Math.max(jusqua ?? 0, ...fermetures.map(([a]) => a));
  return Array.from({ length: fin - 2012 + 1 }, (_, i): [number, number] => [2012 + i, n.get(2012 + i) ?? 0]);
}
