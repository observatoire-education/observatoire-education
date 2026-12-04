// Résumé des moyens de la commune pour ses écoles : dépenses (public + versé au privé) et élèves, au dernier exercice.
import type { BudgetTerritoire, ExerciceBudget, MontantBudget } from "@obs/shared/donnees";
import { entier, euros, FINE } from "@obs/shared/format";
import { LIBELLES_MOYENS_COMMUNE as L } from "@obs/shared/libelles";
import { absenceBudget } from "./budget";
import { montantContribution } from "./contributions";

export interface ResumeMoyensCommune {
  exercice: number;
  /** Rentrée des élèves : exercice − 1. */
  rentree: number;
  public: { montant: number; horsPersonnel: boolean } | null;
  /** Texte d'absence quand le public est null. */
  absencePublic: string | null;
  verse: { montant: number; vers: "prive" | "autres_communes" } | null;
  /** Pas de versé identifié alors que la commune a des élèves dans le privé sous contrat. */
  priveNonRattache: boolean;
  recu: number | null;
  /** Statut des contributions de l'exercice affiché ; null sans entrée de contributions. */
  statutContributions: "publie" | "non_publie" | "fusionnee" | null;
  sansEcolePrivee: boolean;
  /** Public + versé ; null si le public est absent (jamais un total partiel). */
  total: number | null;
  eleves: { public: number | null; prive: number | null; total: number | null } | null;
  exerciceBudget: ExerciceBudget;
}

export function resumeMoyensCommune(b: BudgetTerritoire): ResumeMoyensCommune | null {
  const e = b.collectivites.find((c) => c.niveau === "ecoles")?.exercices.at(-1);
  if (!e) return null;
  const rentree = e.exercice - 1;

  const avec = e.public.avecPersonnel;
  const hors = e.public.horsPersonnel;
  const pub = avec.statut === "ok" && avec.total !== null ? { montant: avec.total, horsPersonnel: false }
    : hors.statut === "ok" && hors.total !== null ? { montant: hors.total, horsPersonnel: true }
    : null;
  const absencePublic = pub ? null : absenceBudget(hors.statut, "ecoles");

  const c = b.contributions?.exercices.find((x) => x.exercice === e.exercice);
  const verse = c && c.verse !== null && c.verse > 0
    ? { montant: c.verse, vers: b.contributions?.sansEcolePrivee ? "autres_communes" as const : "prive" as const }
    : null;
  const recu = c && c.recu !== null && c.recu > 0 ? c.recu : null;

  const r = b.elevesEcoles?.find((x) => x.rentree === rentree);
  const eleves = r
    ? { public: r.public, prive: r.prive, total: r.public === null && r.prive === null ? null : (r.public ?? 0) + (r.prive ?? 0) }
    : null;

  return {
    exercice: e.exercice, rentree, public: pub, absencePublic, verse,
    priveNonRattache: !verse && (r?.prive ?? 0) > 0,
    recu, statutContributions: c?.statut ?? null, sansEcolePrivee: b.contributions?.sansEcolePrivee ?? false,
    total: pub ? pub.montant + (verse?.montant ?? 0) : null, eleves, exerciceBudget: e,
  };
}

export interface CelluleResume { texte: string; absent: boolean }
export interface LigneResume { libelle: string; total: CelluleResume; parEleve: CelluleResume; gras?: boolean }

const TIRET: CelluleResume = { texte: "—", absent: false };
const valeur = (texte: string): CelluleResume => ({ texte, absent: false });
const absente = (texte: string): CelluleResume => ({ texte, absent: true });
const nb = (n: number | null): CelluleResume => (n === null ? TIRET : valeur(entier(n)));

function cellulesMontant(m: MontantBudget): [CelluleResume, CelluleResume] {
  const abs = (): CelluleResume => absente(absenceBudget(m.statut === "ok" ? "non_disponible" : m.statut, "ecoles"));
  return [
    m.statut === "ok" && m.total !== null ? valeur(euros(m.total)) : abs(),
    m.statut === "ok" && m.parEleve !== null ? valeur(`${entier(m.parEleve)}${FINE}€`) : abs(),
  ];
}

/** Lignes du tableau récapitulatif : toutes présentes, avec le texte d'absence ou « — » quand un chiffre manque. */
export function lignesResumeMoyensCommune(r: ResumeMoyensCommune): LigneResume[] {
  const e = r.exerciceBudget;
  const ligne = (libelle: string, total: CelluleResume, parEleve: CelluleResume = TIRET, gras?: boolean): LigneResume =>
    ({ libelle, total, parEleve, gras });
  const montant = (libelle: string, m: MontantBudget): LigneResume => {
    const [total, parEleve] = cellulesMontant(m);
    return ligne(libelle, total, parEleve);
  };
  const absenceStatut = r.statutContributions !== null && r.statutContributions !== "publie"
    ? absente(montantContribution(null, r.statutContributions)) : null;

  const verse = r.verse ? valeur(euros(r.verse.montant))
    : absenceStatut ?? (r.priveNonRattache ? absente(L.priveNonRattache) : TIRET);
  const recu = r.recu !== null ? valeur(euros(r.recu)) : absenceStatut ?? TIRET;
  const base = r.verse ? (r.verse.vers === "prive" ? L.lignes.total : L.lignes.totalAutresCommunes) : L.lignes.totalPublic;
  const libelleTotal = base + (r.public?.horsPersonnel ? L.lignes.horsPersonnelSuffixe : "");
  const total = r.total !== null ? valeur(euros(r.total)) : absente(r.absencePublic ?? "");

  return [
    ligne(L.lignes.elevesPublic, nb(r.eleves?.public ?? null)),
    ligne(L.lignes.elevesPrive, nb(r.eleves?.prive ?? null)),
    montant(L.lignes.avecPersonnel, e.public.avecPersonnel),
    montant(L.lignes.horsPersonnel, e.public.horsPersonnel),
    montant(L.lignes.investissement, e.public.investissement),
    ligne(r.sansEcolePrivee ? L.lignes.verseAutresCommunes : L.lignes.versePrive, verse),
    ligne(L.lignes.recu, recu),
    ligne(libelleTotal, total, TIRET, true),
  ];
}
