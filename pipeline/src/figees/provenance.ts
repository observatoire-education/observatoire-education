// Données figées : tables pivot versionnées dans donnees-figees/<id>/, extraites une fois par un script lancé à la
// main (scripts/figees/), avec leur provenance. Le pipeline les lit sans jamais les recollecter.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** Dossier des données figées, à la racine du dépôt. */
export const DOSSIER_FIGEES = resolve(import.meta.dir, "..", "..", "..", "donnees-figees");

export type IdFigee = "marseille_carte_ecoles" | "marseille_audit_2019";

/** Un fichier d'origine : téléchargé et extrait, seulement archivé, ou indisponible au moment de l'essai. */
export interface FichierFigee {
  url: string;
  nom: string;
  statut: "extrait" | "archive" | "indisponible";
  sha256: string | null;
  /** URL du fichier joint dans la release, null s'il n'a pas pu être téléchargé. */
  archive: string | null;
  /** Date (AAAA-MM-JJ) du dernier essai de téléchargement. */
  essaiLe: string;
  motif?: string;
}

/** Un relevé : l'état des fichiers d'origine à une date. L'audit n'en a qu'un, la carte un par relevé manuel. */
export interface Releve {
  date: string;
  fichiers: FichierFigee[];
}

export interface Provenance {
  id: IdFigee;
  titre: string;
  producteur: string;
  licence: string | null;
  pageUrl: string;
  /** Code de la commune (page commune) à laquelle se rapportent les données. */
  commune: string;
  /** Date des données elles-mêmes (visite de l'audit, relevé de la carte). */
  dateDonnees: string;
  script: string;
  /** Tag de la release GitHub qui archive les fichiers d'origine. */
  release: string;
  releves: Releve[];
}

const FICHIER = "provenance.json";

export function lireProvenance(dossier: string): Provenance {
  const chemin = join(dossier, FICHIER);
  if (!existsSync(chemin)) throw new Error(`provenance absente : ${chemin}`);
  return JSON.parse(readFileSync(chemin, "utf8")) as Provenance;
}

/** Écriture stable : clés dans l'ordre de l'interface, relevés par date, fichiers par nom (un relevé relancé ne change rien). */
export function ecrireProvenance(dossier: string, p: Provenance): void {
  const fichier = (f: FichierFigee): FichierFigee => ({
    url: f.url, nom: f.nom, statut: f.statut, sha256: f.sha256, archive: f.archive, essaiLe: f.essaiLe,
    ...(f.motif === undefined ? {} : { motif: f.motif }),
  });
  const propre: Provenance = {
    id: p.id, titre: p.titre, producteur: p.producteur, licence: p.licence, pageUrl: p.pageUrl, commune: p.commune,
    dateDonnees: p.dateDonnees, script: p.script, release: p.release,
    releves: [...p.releves]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({ date: r.date, fichiers: [...r.fichiers].sort((a, b) => a.nom.localeCompare(b.nom)).map(fichier) })),
  };
  writeFileSync(join(dossier, FICHIER), `${JSON.stringify(propre, null, 2)}\n`);
}

export function dernierReleve(p: Provenance): Releve {
  const r = [...p.releves].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!r) throw new Error(`aucun relevé dans la provenance de ${p.id}`);
  return r;
}
