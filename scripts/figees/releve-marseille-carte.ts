// Relevé des fichiers de la carte « Votre école » de marseille.fr, déposés à la main par le porteur (le serveur
// refuse les clients automatisés : on ne contourne pas sa vérification).
//
//   bun scripts/figees/releve-marseille-carte.ts AAAA-MM-JJ
//
// Lit .cache/figees/marseille-carte-ecoles/<date>/, archive les cinq fichiers bruts dans la release
// figee-marseille-carte-ecoles (préfixés par la date), écrit les tables pivot de donnees-figees/marseille-carte-ecoles/
// et la liste des rattachements à relire. Relancé à l'identique, il ne modifie rien.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { choisirDepot, lireConfig } from "../../pipeline/src/cli.ts";
import type { Depot } from "../../pipeline/src/depot.ts";
import { estPageHtml, type LignePlan, type LigneTravauxVille, lireCarte, ReleveInvalide } from "../../pipeline/src/figees/carte-marseille.ts";
import { ecrireCsv, lireCsv } from "../../pipeline/src/figees/csv.ts";
import { DOSSIER_FIGEES, ecrireProvenance, type FichierFigee, lireProvenance, type Provenance } from "../../pipeline/src/figees/provenance.ts";
import { fusionner, lireReferencesVille, type Methode, rapprocher, type Rattachement, type Reference } from "../../pipeline/src/figees/rattachement.ts";

export const FICHIERS_CARTE = [
  "base_10_09_26.csv", "base_vague6.csv", "base_information9.csv", "base_securite4.csv", "base_ecole_121225.csv",
] as const;
export const URL_FICHIERS = "https://www.marseille.fr/sites/default/files/contenu/ecoles/fichier/";
export const RELEASE_CARTE = "figee-marseille-carte-ecoles";
export const NOTES_RELEASE = "Fichiers bruts de la carte « Votre école » de marseille.fr (Ville de Marseille, sans licence affichée), relevés à la main par l'Observatoire ; un préfixe par date de relevé.";
export const URLS_REFERENCES = {
  elementaires: "https://www.datasud.fr/fr/dataset/datasets/4131/resource/5709/download/",
  maternelles: "https://www.datasud.fr/fr/dataset/datasets/4130/resource/5248/download/",
};

const PROVENANCE: Omit<Provenance, "releves" | "dateDonnees"> = {
  id: "marseille_carte_ecoles",
  titre: "Écoles de Marseille : travaux du quotidien et Plan Écoles (carte « Votre école »)",
  producteur: "Ville de Marseille",
  licence: null,
  pageUrl: "https://www.marseille.fr/ecoles#plan-ecoles",
  commune: "13055",
  script: "scripts/figees/releve-marseille-carte.ts",
  release: RELEASE_CARTE,
};

const sha256 = (chemin: string) => createHash("sha256").update(readFileSync(chemin)).digest("hex");

export interface OptionsReleve {
  depose: string;
  date: string;
  sortie: string;
  depot: Depot;
  referencesVille: Reference[];
}

export async function releverCarte(o: OptionsReleve): Promise<{ ecrit: boolean }> {
  // Contrôles avant toute écriture
  for (const nom of FICHIERS_CARTE) {
    const chemin = join(o.depose, nom);
    if (!existsSync(chemin)) throw new ReleveInvalide(`${nom} manque dans ${o.depose}`);
    if (estPageHtml(chemin)) throw new ReleveInvalide(`${nom} : page de vérification du site de la Ville au lieu du CSV (à télécharger dans un navigateur)`);
  }
  const empreintes = new Map(FICHIERS_CARTE.map((n) => [n, sha256(join(o.depose, n))]));
  const { ecoles, travaux } = await lireCarte(join(o.depose, "base_10_09_26.csv"));

  const ancienne = existsSync(join(o.sortie, "provenance.json")) ? lireProvenance(o.sortie) : null;
  // Mêmes fichiers qu'un relevé déjà fait : pas de nouveau relevé, mais les rattachements sont recalculés
  // (une relecture faite entre-temps doit sortir de la liste à relire).
  const deja = ancienne?.releves.some((r) => r.fichiers.length === FICHIERS_CARTE.length && r.fichiers.every((f) => empreintes.get(f.nom as (typeof FICHIERS_CARTE)[number]) === f.sha256));
  if (!deja) await ecrireReleve(o, empreintes, ecoles, travaux, ancienne);
  await ecrireRattachements(o, ecoles);
  return { ecrit: !deja };
}

async function ecrireReleve(
  o: OptionsReleve, empreintes: Map<string, string>, ecoles: LignePlan[], travaux: LigneTravauxVille[], ancienne: Provenance | null,
): Promise<void> {
  // Archives : un nom par relevé, pour ne jamais écraser le fichier joint d'un relevé précédent.
  const tmp = mkdtempSync(join(tmpdir(), "releve-carte-"));
  const fichiers: FichierFigee[] = [];
  for (const nom of FICHIERS_CARTE) {
    const copie = join(tmp, `${o.date}_${nom}`);
    copyFileSync(join(o.depose, nom), copie);
    const archive = await o.depot.publier(RELEASE_CARTE, copie, NOTES_RELEASE);
    fichiers.push({ url: `${URL_FICHIERS}${nom}`, nom, statut: nom === "base_10_09_26.csv" ? "extrait" : "archive", sha256: empreintes.get(nom)!, archive, essaiLe: o.date });
  }

  mkdirSync(join(o.sortie, "releves", o.date), { recursive: true });
  const dossierReleve = join(o.sortie, "releves", o.date);
  ecrireCsv(join(dossierReleve, "plan.csv"),
    ["id_ville", "type", "nom", "cp", "lat", "lon", "vague", "spem", "type_gros_travaux", "livraison", "montant_spem", "lien_ville"],
    [...ecoles].sort((a, b) => a.idVille.localeCompare(b.idVille)).map((e) => [
      e.idVille, e.type, e.nom, e.cp, e.lat, e.lon, e.vague, e.spem, e.typeGrosTravaux, e.livraison, e.montantSpem, e.lienVille,
    ]));
  ecrireCsv(join(dossierReleve, "travaux.csv"), ["id_ville", "annee", "categories", "montant"],
    [...travaux].sort((a, b) => a.idVille.localeCompare(b.idVille) || a.annee - b.annee).map((t) => [t.idVille, t.annee, t.categories.join(" | "), t.montant]));

  const releves = [...(ancienne?.releves.filter((r) => r.date !== o.date) ?? []), { date: o.date, fichiers }];
  const derniere = releves.map((r) => r.date).sort().at(-1)!;
  ecrireProvenance(o.sortie, { ...PROVENANCE, dateDonnees: derniere, releves });
}

async function ecrireRattachements(o: OptionsReleve, ecoles: LignePlan[]): Promise<void> {
  mkdirSync(o.sortie, { recursive: true });
  // Rattachements : les relectures déjà faites l'emportent.
  const anciens: Rattachement[] = (await lireCsv(join(o.sortie, "ecoles.csv"))).map((l) => ({
    cle: l.id_ville!, uai: l.uai ?? null, methode: (l.methode ?? "aucun") as Methode, verifie: l.verifie === "true",
    distanceM: null, nomSource: l.nom ?? l.id_ville!, nomReference: null,
  }));
  const proposes = rapprocher(ecoles.map((e) => ({ cle: e.idVille, type: e.type, nom: e.nom, cp: e.cp, lat: e.lat, lon: e.lon })), o.referencesVille);
  const fusion = fusionner(anciens, proposes);
  const parId = new Map(ecoles.map((e) => [e.idVille, e]));
  const proposesParCle = new Map(proposes.map((r) => [r.cle, r]));
  ecrireCsv(join(o.sortie, "ecoles.csv"), ["id_ville", "type", "nom", "cp", "uai", "methode", "verifie"],
    fusion.map((r) => {
      const e = parId.get(r.cle);
      return [r.cle, e?.type ?? null, e?.nom ?? r.nomSource, e?.cp ?? null, r.uai, r.methode, r.verifie];
    }));
  ecrireCsv(join(o.sortie, "a-relire.csv"), ["id_ville", "nom", "type", "cp", "uai_propose", "nom_reference", "methode", "distance_m"],
    fusion.filter((r) => !r.verifie && parId.has(r.cle)).map((r) => {
      const e = parId.get(r.cle)!;
      const p = proposesParCle.get(r.cle);
      return [r.cle, e.nom, e.type, e.cp, r.uai, p?.nomReference ?? null, r.methode, p?.distanceM === null || p?.distanceM === undefined ? null : Math.round(p.distanceM)];
    }));
}

async function telecharger(url: string, dest: string): Promise<void> {
  if (existsSync(dest)) return;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
  await Bun.write(dest, await r.arrayBuffer());
}

if (import.meta.main) {
  const date = process.argv[2];
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    console.error("usage : bun scripts/figees/releve-marseille-carte.ts AAAA-MM-JJ");
    process.exit(2);
  }
  const racine = resolve(import.meta.dir, "..", "..");
  const references = join(racine, ".cache", "figees", "references");
  mkdirSync(references, { recursive: true });
  await telecharger(URLS_REFERENCES.elementaires, join(references, "elementaires_2024.csv"));
  await telecharger(URLS_REFERENCES.maternelles, join(references, "maternelles_2024.csv"));
  const r = await releverCarte({
    depose: process.env.OBS_DEPOSE ?? join(racine, ".cache", "figees", "marseille-carte-ecoles", date),
    date,
    sortie: join(DOSSIER_FIGEES, "marseille-carte-ecoles"),
    depot: choisirDepot(lireConfig()),
    referencesVille: await lireReferencesVille(join(references, "elementaires_2024.csv"), join(references, "maternelles_2024.csv")),
  });
  console.log(r.ecrit ? `relevé du ${date} écrit dans donnees-figees/marseille-carte-ecoles/` : "relevé identique au précédent : rien n'a changé");
}
