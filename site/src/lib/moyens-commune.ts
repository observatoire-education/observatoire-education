// Résumé des moyens de la commune pour ses écoles : dépenses (public, versé au privé) et élèves, au dernier exercice.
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
  eleves: { public: number | null; prive: number | null } | null;
  exerciceBudget: ExerciceBudget;
}

const exercicesEcoles = (b: BudgetTerritoire): ExerciceBudget[] =>
  b.collectivites.find((c) => c.niveau === "ecoles")?.exercices ?? [];

export function resumeMoyensCommune(b: BudgetTerritoire): ResumeMoyensCommune | null {
  const e = exercicesEcoles(b).at(-1);
  return e ? resumeExercice(b, e) : null;
}

function resumeExercice(b: BudgetTerritoire, e: ExerciceBudget): ResumeMoyensCommune {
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
    ? { public: r.public, prive: r.prive }
    : null;

  return {
    exercice: e.exercice, rentree, public: pub, absencePublic, verse,
    priveNonRattache: !verse && (r?.prive ?? 0) > 0,
    recu, statutContributions: c?.statut ?? null, sansEcolePrivee: b.contributions?.sansEcolePrivee ?? false,
    eleves, exerciceBudget: e,
  };
}

export interface CelluleResume { texte: string; absent: boolean }
export interface LigneResume { libelle: string; total: CelluleResume; parEleve: CelluleResume }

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
  const ligne = (libelle: string, total: CelluleResume, parEleve: CelluleResume = TIRET): LigneResume =>
    ({ libelle, total, parEleve });
  const montant = (libelle: string, m: MontantBudget): LigneResume => {
    const [total, parEleve] = cellulesMontant(m);
    return ligne(libelle, total, parEleve);
  };
  const absenceStatut = r.statutContributions !== null && r.statutContributions !== "publie"
    ? absente(montantContribution(null, r.statutContributions)) : null;

  const verse = r.verse ? valeur(euros(r.verse.montant))
    : absenceStatut ?? (r.priveNonRattache ? absente(L.priveNonRattache) : TIRET);
  const recu = r.recu !== null ? valeur(euros(r.recu)) : absenceStatut ?? TIRET;

  return [
    ligne(L.lignes.elevesPublic, nb(r.eleves?.public ?? null)),
    ligne(L.lignes.elevesPrive, nb(r.eleves?.prive ?? null)),
    montant(L.lignes.avecPersonnel, e.public.avecPersonnel),
    montant(L.lignes.horsPersonnel, e.public.horsPersonnel),
    montant(L.lignes.investissement, e.public.investissement),
    ligne(r.sansEcolePrivee ? L.lignes.verseAutresCommunes : L.lignes.versePrive, verse),
    ligne(L.lignes.recu, recu),
  ];
}

export interface CelluleTableau { texte: string; absent: boolean; parEleve: string | null }
export interface TableauMoyensCommune {
  /** Du plus ancien au plus récent ; rentrée des élèves : exercice − 1. */
  exercices: { exercice: number; rentree: number }[];
  lignes: { libelle: string; cellules: CelluleTableau[] }[];
}

/** Tableau détaillé : les lignes du récapitulatif, une colonne par exercice ; le montant par élève sous le total, quand il existe. */
export function tableauMoyensCommune(b: BudgetTerritoire): TableauMoyensCommune | null {
  const exs = exercicesEcoles(b);
  if (exs.length === 0) return null;
  const parExercice = exs.map((e) => lignesResumeMoyensCommune(resumeExercice(b, e)));
  return {
    exercices: exs.map((e) => ({ exercice: e.exercice, rentree: e.exercice - 1 })),
    lignes: parExercice[0]!.map((l, i) => ({
      libelle: l.libelle,
      cellules: parExercice.map((ls) => {
        const { total, parEleve } = ls[i]!;
        const pe = !total.absent && !parEleve.absent && parEleve.texte !== TIRET.texte ? L.parEleve(parEleve.texte) : null;
        return { texte: total.texte, absent: total.absent, parEleve: pe };
      }),
    })),
  };
}
