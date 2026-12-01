// Tables pivot des données figées : CSV UTF-8, virgule, en-tête, fin de ligne « \n », écriture stable.
import { existsSync, writeFileSync } from "node:fs";
import { connexion, lignes, litteral } from "../duck.ts";

export type Valeur = string | number | boolean | null;

const cellule = (v: Valeur): string => {
  if (v === null) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function ecrireCsv(chemin: string, colonnes: readonly string[], lignesCsv: Valeur[][]): void {
  const texte = [colonnes.join(","), ...lignesCsv.map((l) => l.map(cellule).join(","))].join("\n");
  writeFileSync(chemin, `${texte}\n`);
}

/** Lignes d'une table pivot, toutes les valeurs en texte (vide → null) ; [] si le fichier n'existe pas. */
export async function lireCsv(chemin: string): Promise<Record<string, string | null>[]> {
  if (!existsSync(chemin)) return [];
  const c = await connexion();
  try {
    return await lignes<Record<string, string | null>>(c, `select * from read_csv(${litteral(chemin)}, all_varchar = true, header = true)`);
  } finally {
    c.closeSync();
  }
}
