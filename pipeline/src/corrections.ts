// Corrections de millésime : une nouvelle version d'une source millésimée qui modifie ou retire des lignes
// d'un millésime déjà publié. Seules les valeurs publiées comptent (colonnes requises, texte rogné).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { DuckDBConnection } from "@duckdb/node-api";
import type { Correction, SourceId } from "@obs/shared/types";
import type { Manifest } from "./archive.ts";
import type { Depot } from "./depot.ts";
import { collectiviteDuBudget, fonctionNormalisee } from "./budget.ts";
import { ident, lignes, litteral } from "./duck.ts";
import { type Source, toutesSources } from "./sources.ts";

export interface EntreeCorrection {
  source: SourceId;
  millesime: number;
  /** Valeurs de la clé des lignes touchées (jointes par `|` si la clé a plusieurs colonnes). */
  cles: string[];
  /** Empreintes `sha256` de la version précédente et de la version corrigée. */
  precedente: string;
  corrigee: string;
  /** Date de collecte de la version corrigée. */
  le: string;
}

/**
 * Millésimes de `ancien` dont au moins une ligne (clé, millésime) a changé de valeur ou disparu dans `nouveau`.
 * Les lignes sont comparées comme des multiensembles : l'ordre ne compte pas, un doublon compte autant de fois
 * qu'il apparaît. Une ligne d'un millésime nouveau n'est jamais une correction.
 */
export async function comparerVersions(
  duck: DuckDBConnection,
  s: Source,
  ancien: string,
  nouveau: string,
): Promise<{ millesime: number; cles: string[] }[]> {
  if (!s.millesime) return [];
  const { colonne, cles } = s.millesime;
  const colonnes = [...new Set([...s.colonnesRequises, colonne, ...cles])];
  // NULL et chaîne vide sont égaux ; tout est comparé comme texte rogné.
  const projection = (fichier: string) =>
    `select ${colonnes.map((c) => `coalesce(trim(${ident(c)}::varchar), '') as ${ident(c)}`).join(", ")}
     from read_parquet(${litteral(fichier)})`;
  const cle = cles.map((c) => `d.${ident(c)}`).join(` || '|' || `);
  // Rentrée : premier groupe de quatre chiffres de la valeur (« 2025-01-01 », « cumul 2023-2024 »).
  const rentree = `case when regexp_matches(d.${ident(colonne)}, '[0-9]{4}') then regexp_extract(d.${ident(colonne)}, '[0-9]{4}')::integer end`;
  const rows = await lignes<{ millesime: number | null; cle: string }>(
    duck,
    `with
       a as (${projection(ancien)}),
       n as (${projection(nouveau)}),
       perdues as (select * from a except all select * from n)
     select ${rentree} as millesime, ${cle} as cle from perdues d order by 1, 2`,
  );
  const parMillesime = new Map<number, Set<string>>();
  for (const r of rows) {
    if (r.millesime === null) continue;
    const m = Number(r.millesime);
    (parMillesime.get(m) ?? parMillesime.set(m, new Set()).get(m)!).add(r.cle);
  }
  return [...parMillesime].sort(([x], [y]) => x - y).map(([millesime, c]) => ({ millesime, cles: [...c].sort() }));
}

export function lireCorrections(chemin: string): EntreeCorrection[] {
  if (!existsSync(chemin)) return [];
  return JSON.parse(readFileSync(chemin, "utf8")) as EntreeCorrection[];
}

const cleEntree = (e: EntreeCorrection) => `${e.source}|${e.millesime}|${e.corrigee}`;
const comparer = (a: EntreeCorrection, b: EntreeCorrection) =>
  a.source.localeCompare(b.source) || a.millesime - b.millesime || a.le.localeCompare(b.le);

/** Ajoute des entrées (dédoublonnées sur source|millésime|corrigée), fichier trié, écriture atomique. */
export function ajouterCorrections(chemin: string, e: EntreeCorrection[]): void {
  const toutes = new Map(lireCorrections(chemin).map((x) => [cleEntree(x), x]));
  for (const x of e) if (!toutes.has(cleEntree(x))) toutes.set(cleEntree(x), x);
  mkdirSync(dirname(chemin), { recursive: true });
  const tmp = `${chemin}.tmp`;
  writeFileSync(tmp, `${JSON.stringify([...toutes.values()].sort(comparer), null, 2)}\n`);
  renameSync(tmp, chemin);
}

/** URL permanente d'une version archivée, par empreinte. Une empreinte inconnue est une erreur : le manifeste est incohérent. */
export function urlVersion(manifest: Manifest, source: SourceId, sha256: string): string {
  const v = manifest.versions(source).find((x) => x.sha256 === sha256);
  if (!v) throw new Error(`version archivée inconnue pour ${source} : ${sha256}`);
  return v.url;
}

/** Une correction résolue en URL, pour l'affichage. */
export function resoudreCorrection(manifest: Manifest, e: EntreeCorrection): Correction {
  return {
    millesime: e.millesime, le: e.le,
    precedente: urlVersion(manifest, e.source, e.precedente), corrigee: urlVersion(manifest, e.source, e.corrigee),
  };
}

/**
 * Une correction vaut tant que la version actuelle de la source est la version corrigée ou une version collectée
 * après elle (spec 6.3 : la mention reste tant que le millésime corrigé est affiché). Elle cesse si le portail
 * revient à une version collectée avant (la version précédente, par exemple).
 */
export function correctionEnVigueur(manifest: Manifest, e: EntreeCorrection): boolean {
  const actuelle = manifest.derniere(e.source);
  const corrigee = manifest.versions(e.source).find((v) => v.sha256 === e.corrigee);
  if (!actuelle || !corrigee) return false;
  return actuelle.sha256 === corrigee.sha256 || actuelle.collecteLe > corrigee.collecteLe;
}

/**
 * Collectivités (id) touchées par une correction de budget : clés `categ|ndept|cregi|lbudg|insee|fonction`, ou
 * `categ|ndept|cregi|lbudg` pour les corrections archivées avant l'ajout d'`insee` et de `fonction` (lues comme avant).
 * Fonctions des écoles (21x) : la commune (la Ville de Paris est la commune 75056) ; une ligne 21x d'une autre
 * collectivité, ou une ligne hors 21x d'une commune, n'est affichée nulle part.
 */
export function collectivitesCorrigees(e: EntreeCorrection): Set<string> {
  const ids = new Set<string>();
  for (const cle of e.cles) {
    const parts = cle.split("|");
    const [categ = "", ndept = "", cregi = ""] = parts;
    const complete = parts.length >= 6;
    const lbudg = (complete ? parts.slice(3, -2) : parts.slice(3)).join("|");
    const insee = complete ? parts.at(-2) || null : null;
    const id = collectiviteDuBudget({ categ, ndept: ndept || null, cregi: cregi || null, lbudg, insee });
    if (!id) continue;
    if (!complete) {
      ids.add(id);
      continue;
    }
    const fonction = fonctionNormalisee(parts.at(-1)!);
    // 20 et 201 (services communs de l'enseignement) sont attribuées comme les fonctions des écoles (21x).
    const ecoles = fonction === "21" || fonction === "20";
    if (ecoles && id === "paris") ids.add("com-75056");
    else if (ecoles === id.startsWith("com-") && id !== "syndicats") ids.add(id);
  }
  return ids;
}

/**
 * Rattrapage : compare chaque paire de versions consécutives du manifeste et ajoute les corrections de millésime
 * à `corrections` (idempotent), source par source. Une paire en échec est journalisée et n'arrête pas les autres ;
 * une paire dont la requête archivée diffère (filtre changé, périmètre différent) est sautée.
 */
export async function rattraperCorrections(o: {
  manifest: Manifest; depot: Pick<Depot, "recuperer">; duck: DuckDBConnection; tmp: string; corrections: string;
  journal?: (ligne: string) => void;
}): Promise<{ entrees: number; echecs: number }> {
  const journal = o.journal ?? ((l: string) => console.log(l));
  let entrees = 0;
  let echecs = 0;
  await mkdir(o.tmp, { recursive: true });
  try {
    for (const s of toutesSources(o.manifest)) {
      if (!s.millesime) continue;
      const versions = o.manifest.versions(s.id);
      const trouvees: EntreeCorrection[] = [];
      for (let i = 1; i < versions.length; i++) {
        const [avant, apres] = [versions[i - 1]!, versions[i]!];
        const paire = `${s.id} ${avant.sha256.slice(0, 12)} → ${apres.sha256.slice(0, 12)}`;
        if ((avant.requete ?? null) !== (apres.requete ?? null)) {
          journal(`${paire} : requête différente, paire sautée`);
          continue;
        }
        const [a, n] = [join(o.tmp, "avant.parquet"), join(o.tmp, "apres.parquet")];
        try {
          await o.depot.recuperer(avant, a);
          await o.depot.recuperer(apres, n);
          for (const t of await comparerVersions(o.duck, s, a, n)) {
            trouvees.push({ source: s.id, millesime: t.millesime, cles: t.cles, precedente: avant.sha256, corrigee: apres.sha256, le: apres.collecteLe });
          }
        } catch (e) {
          echecs++;
          journal(`${paire} : échec, ${e instanceof Error ? e.message : String(e)}`);
        } finally {
          await rm(a, { force: true });
          await rm(n, { force: true });
        }
      }
      // Écrit source par source : un arrêt en cours de route garde ce qui a déjà été trouvé.
      if (trouvees.length) {
        ajouterCorrections(o.corrections, trouvees);
        entrees += trouvees.length;
        journal(`${s.id} : ${trouvees.length} correction(s) de millésime`);
      }
    }
  } finally {
    await rm(o.tmp, { recursive: true, force: true });
  }
  return { entrees, echecs };
}
