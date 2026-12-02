// Insertion des sortants d'une fiche (Inserjeunes) : taux du dernier cumul de chaque source, à partir de la table
// `insertion`. Aucune moyenne n'est calculée : Inserjeunes ne publie que des taux. Une valeur absente reste null.
import type { InsertionEtab, LigneInsertion, PublicInsertion, ResumeInsertion } from "@obs/shared/types";
import type { Db } from "./db.ts";

export type { InsertionEtab, LigneInsertion, ResumeInsertion };

const SOURCES: InsertionEtab["source"][] = ["inserjeunes_pro", "inserjeunes_agri", "inserjeunes_cfa"];
const PUBLICS: PublicInsertion[] = ["ensemble", "scolaires", "apprentis"];

interface Ligne {
  source: InsertionEtab["source"]; uai: string; millesime: number; cumul: string; public: PublicInsertion;
  part_poursuite: number | null; part_emploi_6: number | null; part_autres: number | null;
  poursuite: number | null; emploi_6: number | null; va_emploi_6: number | null;
  emploi_12: number | null; emploi_18: number | null; emploi_24: number | null;
}

/**
 * Par UAI : un élément par source où elle figure dans au moins un cumul (ordre pro, agricole puis apprentissage). Les lignes sont
 * celles du dernier cumul de la source seulement ; absente de ce cumul, l'UAI garde un bloc sans ligne.
 */
export async function calculerInsertion(db: Db): Promise<Map<string, InsertionEtab[]>> {
  const lignes = await db.sql<Ligne>("select * from insertion order by uai, millesime, public");
  const dernier = new Map<string, { millesime: number; cumul: string }>();
  for (const l of lignes) {
    const d = dernier.get(l.source);
    if (!d || l.millesime > d.millesime) dernier.set(l.source, { millesime: l.millesime, cumul: l.cumul });
  }
  const resultat = new Map<string, InsertionEtab[]>();
  for (const [uai, deLaFiche] of Map.groupBy(lignes, (l) => l.uai)) {
    const blocs: InsertionEtab[] = [];
    for (const source of SOURCES) {
      if (!deLaFiche.some((l) => l.source === source)) continue;
      const d = dernier.get(source)!;
      const dernieres = deLaFiche.filter((l) => l.source === source && l.millesime === d.millesime);
      blocs.push({
        source, cumul: d.cumul, millesime: d.millesime,
        lignes: PUBLICS.flatMap((p): LigneInsertion[] => {
          const l = dernieres.find((x) => x.public === p);
          return l ? [{
            public: p,
            taux: {
              poursuite: l.poursuite, emploi6: l.emploi_6, vaEmploi6: l.va_emploi_6,
              emploi12: l.emploi_12, emploi18: l.emploi_18, emploi24: l.emploi_24,
              parts: { poursuite: l.part_poursuite, emploi6: l.part_emploi_6, autres: l.part_autres },
            },
          }] : [];
        }),
      });
    }
    resultat.set(uai, blocs);
  }
  return resultat;
}

/**
 * Résumé des listes : la ligne « ensemble » du premier bloc qui en a une ; à défaut, la ligne « apprentis » du bloc
 * des centres de formation d'apprentis (seule ligne de cette source) ; null sinon.
 */
export function resumeInsertion(i: InsertionEtab[]): ResumeInsertion | null {
  const resume = (b: InsertionEtab, e: LigneInsertion): ResumeInsertion =>
    ({ source: b.source, cumul: b.cumul, poursuite: e.taux.poursuite, emploi6: e.taux.emploi6, vaEmploi6: e.taux.vaEmploi6 });
  for (const b of i) {
    const e = b.lignes.find((l) => l.public === "ensemble");
    if (e) return resume(b, e);
  }
  const cfa = i.find((b) => b.source === "inserjeunes_cfa");
  const a = cfa?.lignes.find((l) => l.public === "apprentis");
  return cfa && a ? resume(cfa, a) : null;
}
