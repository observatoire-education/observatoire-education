// Résumé des moyens de la commune pour ses écoles : dépenses (public + versé au privé) et élèves, au dernier exercice.
import type { BudgetTerritoire, ExerciceBudget } from "@obs/shared/donnees";
import { absenceBudget } from "./budget";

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
    recu, total: pub ? pub.montant + (verse?.montant ?? 0) : null, eleves, exerciceBudget: e,
  };
}
