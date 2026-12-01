// Audit technique des écoles de Marseille (2019) : archive tous les documents encore accessibles, lit les synthèses
// et écrit les tables pivot de donnees-figees/marseille-audit-2019/.
//
//   bun scripts/figees/marseille-audit-2019.ts [AAAA-MM-JJ]
//
// Une requête à la fois, une seconde de pause entre deux téléchargements ; les fichiers déjà en cache ne sont pas
// redemandés. Les documents indisponibles (redirection vers la page de maintenance) sont listés dans
// indisponibles.csv. Nécessite `pdftotext` (poppler) sur le poste ; jamais appelé par le pipeline ni la CI.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { choisirDepot, lireConfig } from "../../pipeline/src/cli.ts";
import type { Depot } from "../../pipeline/src/depot.ts";
import { lireSyntheseQualiconsult, lireSyntheseSecondFormat, type Poste } from "../../pipeline/src/figees/audit-marseille.ts";
import { typeEcole, type TypeEcole } from "../../pipeline/src/figees/carte-marseille.ts";
import { ecrireCsv, lireCsv } from "../../pipeline/src/figees/csv.ts";
import { DOSSIER_FIGEES, ecrireProvenance, type FichierFigee, lireProvenance, type Provenance } from "../../pipeline/src/figees/provenance.ts";
import { fusionner, lireReferencesVille, type Methode, rapprocher, type Rattachement, type Reference } from "../../pipeline/src/figees/rattachement.ts";
import { URLS_REFERENCES } from "./releve-marseille-carte.ts";

export const RELEASE_AUDIT = "figee-marseille-audit-2019";
export const URL_INDEX = "https://www.datasud.fr/fr/dataset/datasets/1935/resource/2405/download/";
const NOTES_RELEASE = "Documents de l'audit technique des écoles de Marseille (2019), Ville de Marseille, Licence ouverte 2.0 : "
  + "copies des fichiers encore accessibles sur documents.e-mrs.fr, archivées par l'Observatoire (préfixe : début de l'identifiant du document).";
const PROVENANCE: Omit<Provenance, "releves"> = {
  id: "marseille_audit_2019",
  titre: "Audit technique des écoles de Marseille (2019)",
  producteur: "Ville de Marseille",
  licence: "Licence ouverte 2.0",
  pageUrl: "https://www.data.gouv.fr/datasets/marseille-audit-des-ecoles-et-suivi-traitement-des-criticites",
  commune: "13055",
  dateDonnees: "2019-12",
  script: "scripts/figees/marseille-audit-2019.ts",
  release: RELEASE_AUDIT,
};

export type Telechargement = { statut: "ok" } | { statut: "indisponible"; motif: string };

export interface DescriptionFichier {
  equipement: string | null;
  role: "synthese" | "rapport" | "zip";
  prestataire: "qualiconsult" | "second" | null;
  /** « autre » : réfectoire, gymnase, conciergerie. */
  type: TypeEcole | "autre" | null;
  nom: string;
}

const typeOuAutre = (libelle: string): TypeEcole | "autre" | null => {
  if (!libelle.trim()) return null;
  try {
    return typeEcole(libelle);
  } catch {
    return "autre";
  }
};

export function decrireFichier(nom: string): DescriptionFichier {
  const zip = /^\d+_(.+)\.zip$/i.exec(nom);
  if (zip) return { equipement: null, role: "zip", prestataire: null, type: null, nom: zip[1]!.replace(/_/g, " ").trim() };
  const q = /^rapport_(synthese_)?(\d+)-([^-]+)-(.+)\.pdf$/i.exec(nom);
  if (q) return { equipement: q[2]!, role: q[1] ? "synthese" : "rapport", prestataire: "qualiconsult", type: typeOuAutre(q[3]!), nom: q[4]!.trim() };
  const s = /^(\d+)[_-]Synthese[_-](?:(Maternelle|Elementaire|Élémentaire|Primaire|Gymnase)[_-])?(.+)\.pdf$/i.exec(nom);
  if (s) return { equipement: s[1]!, role: "synthese", prestataire: "second", type: s[2] ? typeOuAutre(s[2]) : null, nom: s[3]!.replace(/_/g, " ").trim() };
  return { equipement: null, role: "rapport", prestataire: null, type: null, nom: nom.replace(/\.[a-z]+$/i, "") };
}

/** Nom de fichier joint accepté tel quel par GitHub (qui retire les accents et remplace les espaces) : sans accent, espace ni signe. */
export const nomArchive = (nom: string): string =>
  nom.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^A-Za-z0-9._-]+/g, ".").replace(/\.{2,}/g, ".");

async function publierSousNomSur(depot: Depot, chemin: string): Promise<string> {
  const copie = join(mkdtempSync(join(tmpdir(), "archive-audit-")), nomArchive(basename(chemin)));
  copyFileSync(chemin, copie);
  return depot.publier(RELEASE_AUDIT, copie, NOTES_RELEASE);
}

export interface OptionsAudit {
  index: string;
  cache: string;
  sortie: string;
  date: string;
  depot: Depot;
  referencesVille: Reference[];
  telecharger: (url: string, dest: string) => Promise<Telechargement>;
  pdftotext: (chemin: string) => Promise<string>;
}

const sha256 = (chemin: string) => createHash("sha256").update(readFileSync(chemin)).digest("hex");
const uuidDe = (url: string): string | null => /^https:\/\/documents\.e-mrs\.fr\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(url)?.[1] ?? null;
/** Nom de fichier sûr : le nom donné par l'index (donnée externe) ne peut ni remonter l'arborescence ni sortir du cache. */
export const nomSur = (nom: string): string => basename(nom.replace(/\\/g, "/")).replace(/[^\p{L}\p{N} ._-]/gu, "_").replace(/^\.+/, "_");
export const urlDocument = (uuid: string) => `https://documents.e-mrs.fr/alfresco/s/api/node/content/workspace/SpacesStore/${uuid}?a=true&guest=true`;

interface Site {
  equipement: string; site: string; type: TypeEcole | "autre" | null; nom: string; arrondissement: string; adresse: string | null;
  lat: number | null; lon: number | null; prestataire: "qualiconsult" | "second";
  dateVisite: string | null; categorie: number | null; effectif: number | null; statut: "extrait" | "indisponible";
  url: string; archive: string | null;
}

export async function extraireAudit(o: OptionsAudit): Promise<{ archives: number; indisponibles: number; extraits: number }> {
  mkdirSync(o.cache, { recursive: true });
  mkdirSync(o.sortie, { recursive: true });
  const ancienne = existsSync(join(o.sortie, "provenance.json")) ? lireProvenance(o.sortie) : null;
  const dejaArchives = new Map((ancienne?.releves.flatMap((r) => r.fichiers) ?? []).filter((f) => f.archive && f.sha256).map((f) => [`${f.url}|${f.sha256}`, f.archive!]));
  const index = await lireCsv(o.index);
  const fichiers: FichierFigee[] = [];
  const sites: Site[] = [];
  const postes: (Poste & { equipement: string })[] = [];
  const indisponibles: (string | null)[][] = [];

  // L'index cite certains documents deux fois (même nom et même URL) : un seul passage par URL.
  const vues = new Set<string>();
  for (const l of index) {
    const nom = l.Nom_Fichier!;
    const url = l.URL_Fichier!;
    if (vues.has(url)) continue;
    vues.add(url);
    const uuid = uuidDe(url);
    const d = decrireFichier(nom);
    if (uuid === null) {
      fichiers.push({ url, nom, statut: "indisponible", sha256: null, archive: null, essaiLe: o.date, motif: "URL sans identifiant de document documents.e-mrs.fr" });
      indisponibles.push([l.ARRONDISSEMENT ?? null, l.SITE ?? null, nom, url]);
      continue;
    }
    const cache = join(o.cache, `${uuid.slice(0, 8)}_${nomSur(nom)}`);
    if (!resolve(cache).startsWith(`${resolve(o.cache)}/`)) throw new Error(`chemin de cache hors du dossier : ${cache}`);
    const t: Telechargement = existsSync(cache) ? { statut: "ok" } : await o.telecharger(urlDocument(uuid), cache);
    if (t.statut === "indisponible") {
      fichiers.push({ url, nom, statut: "indisponible", sha256: null, archive: null, essaiLe: o.date, motif: t.motif });
      indisponibles.push([l.ARRONDISSEMENT ?? null, l.SITE ?? null, nom, url]);
    } else {
      const empreinte = sha256(cache);
      const archive = dejaArchives.get(`${url}|${empreinte}`) ?? (await publierSousNomSur(o.depot, cache));
      let statut: FichierFigee["statut"] = "archive";
      let motif: string | undefined;
      let q: ReturnType<typeof lireSyntheseQualiconsult> | null = null;
      if (d.role === "synthese" && d.equipement) {
        try {
          const texte = await o.pdftotext(cache);
          if (d.prestataire === "qualiconsult") q = lireSyntheseQualiconsult(texte);
          if (d.prestataire === "second" && !postes.some((p) => p.equipement === d.equipement)) {
            const s = lireSyntheseSecondFormat(texte);
            postes.push(...s.postes.map((p) => ({ ...p, equipement: d.equipement! })));
          }
          statut = "extrait";
        } catch (e) {
          motif = `illisible : ${(e as Error).message}`;
        }
      }
      fichiers.push({ url, nom, statut, sha256: empreinte, archive, essaiLe: o.date, ...(motif ? { motif } : {}) });
      if (statut === "extrait" && q) {
        sites.push(site(l, d, "extrait", url, archive, q));
        continue;
      }
    }
    if (d.role === "synthese" && d.equipement && d.prestataire) {
      const f = fichiers.at(-1)!;
      sites.push(site(l, d, f.statut === "extrait" ? "extrait" : "indisponible", url, f.archive, null));
    }
  }

  // Rattachement des écoles (pas des réfectoires, gymnases ni conciergeries) ; les relectures l'emportent.
  const anciens: Rattachement[] = (await lireCsv(join(o.sortie, "sites.csv"))).map((r) => ({
    cle: r.equipement!, uai: r.uai ?? null, methode: (r.methode ?? "aucun") as Methode, verifie: r.verifie === "true",
    distanceM: null, nomSource: r.nom ?? "", nomReference: null,
  }));
  const ecoles = sites.filter((s): s is Site & { type: TypeEcole } => s.type !== null && s.type !== "autre");
  const proposes = rapprocher(ecoles.map((s) => ({ cle: s.equipement, type: s.type, nom: s.nom, cp: s.arrondissement, lat: s.lat, lon: s.lon })), o.referencesVille);
  const ratt = new Map(fusionner(anciens.filter((a) => ecoles.some((e) => e.equipement === a.cle)), proposes).map((r) => [r.cle, r]));
  const proposesParCle = new Map(proposes.map((r) => [r.cle, r]));
  const aucun = (s: Site): Rattachement => ({ cle: s.equipement, uai: null, methode: "aucun", verifie: false, distanceM: null, nomSource: s.nom, nomReference: null });

  // Même bâtiment cité par deux documents (même nom de fichier, URL différentes) : la synthèse lue l'emporte.
  const parEquipement = new Map<string, Site>();
  for (const s of sites) {
    const d = parEquipement.get(s.equipement);
    if (!d || (d.statut !== "extrait" && s.statut === "extrait")) parEquipement.set(s.equipement, s);
  }
  sites.splice(0, sites.length, ...parEquipement.values());
  const tries = [...sites].sort((a, b) => a.equipement.localeCompare(b.equipement, "fr", { numeric: true }));
  ecrireCsv(join(o.sortie, "sites.csv"),
    ["equipement", "site", "type", "nom", "arrondissement", "adresse", "lat", "lon", "prestataire", "date_visite", "categorie_erp", "effectif", "uai", "methode", "verifie", "statut", "url_synthese", "archive_synthese"],
    tries.map((s) => {
      const r = ratt.get(s.equipement) ?? aucun(s);
      return [s.equipement, s.site, s.type, s.nom, s.arrondissement, s.adresse, s.lat, s.lon, s.prestataire, s.dateVisite, s.categorie, s.effectif, r.uai, r.methode, r.verifie, s.statut, s.url, s.archive];
    }));
  ecrireCsv(join(o.sortie, "postes.csv"), ["equipement", "code", "famille", "note"],
    [...postes].sort((a, b) => a.equipement.localeCompare(b.equipement, "fr", { numeric: true })).map((p) => [p.equipement, p.code, p.famille, p.note]));
  ecrireCsv(join(o.sortie, "indisponibles.csv"), ["arrondissement", "site", "fichier", "url"],
    indisponibles.sort((a, b) => `${a[0]}|${a[1]}|${a[2]}`.localeCompare(`${b[0]}|${b[1]}|${b[2]}`)));
  ecrireCsv(join(o.sortie, "a-relire.csv"), ["equipement", "site", "nom", "type", "arrondissement", "uai_propose", "nom_reference", "methode", "distance_m"],
    tries.filter((s) => ratt.has(s.equipement) && !ratt.get(s.equipement)!.verifie).map((s) => {
      const r = ratt.get(s.equipement)!;
      const p = proposesParCle.get(s.equipement);
      return [s.equipement, s.site, s.nom, s.type, s.arrondissement, r.uai, p?.nomReference ?? null, r.methode, p?.distanceM === null || p?.distanceM === undefined ? null : Math.round(p.distanceM)];
    }));
  ecrireProvenance(o.sortie, { ...PROVENANCE, releves: [{ date: o.date, fichiers }] });
  return {
    archives: fichiers.filter((f) => f.statut !== "indisponible").length,
    indisponibles: fichiers.filter((f) => f.statut === "indisponible").length,
    extraits: fichiers.filter((f) => f.statut === "extrait").length,
  };
}

function site(
  l: Record<string, string | null>, d: DescriptionFichier, statut: Site["statut"], url: string, archive: string | null,
  q: { dateVisite: string | null; categorie: number | null; effectif: number | null } | null,
): Site {
  const n = (v: string | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v));
  return {
    equipement: d.equipement!, site: l.SITE ?? "", type: d.type, nom: d.nom, arrondissement: l.ARRONDISSEMENT ?? "",
    adresse: l.ADRESSE1 ?? null, lat: n(l.LATITUDE), lon: n(l.LONGITUDE), prestataire: d.prestataire!,
    dateVisite: q?.dateVisite ?? null, categorie: q?.categorie ?? null, effectif: q?.effectif ?? null, statut, url, archive,
  };
}

/** GET sans suivre les redirections : la page de maintenance arrive par une redirection. */
export async function telechargerDocument(url: string, dest: string): Promise<Telechargement> {
  await Bun.sleep(1000);
  const r = await fetch(url, { redirect: "manual" });
  if (r.status >= 300 && r.status < 400) return { statut: "indisponible", motif: `redirection vers ${r.headers.get("location") ?? "?"}` };
  if (!r.ok) return { statut: "indisponible", motif: `HTTP ${r.status}` };
  await Bun.write(dest, await r.arrayBuffer());
  return { statut: "ok" };
}

export async function pdftotextLocal(chemin: string): Promise<string> {
  const p = Bun.spawn(["pdftotext", "-layout", chemin, "-"], { stdout: "pipe", stderr: "pipe" });
  const [texte, code] = await Promise.all([new Response(p.stdout).text(), p.exited]);
  if (code !== 0) throw new Error(`pdftotext a échoué (${code}) sur ${chemin}`);
  return texte;
}

if (import.meta.main) {
  const date = process.argv[2] ?? new Date().toISOString().slice(0, 10);
  const racine = resolve(import.meta.dir, "..", "..");
  const cache = join(racine, ".cache", "figees", "marseille-audit-2019");
  const references = join(racine, ".cache", "figees", "references");
  mkdirSync(references, { recursive: true });
  for (const [cle, url] of Object.entries(URLS_REFERENCES)) {
    const dest = join(references, `${cle}_2024.csv`);
    if (!existsSync(dest)) await Bun.write(dest, await (await fetch(url)).arrayBuffer());
  }
  const index = join(cache, "index.csv");
  mkdirSync(cache, { recursive: true });
  if (!existsSync(index)) await Bun.write(index, await (await fetch(URL_INDEX)).arrayBuffer());
  const r = await extraireAudit({
    index, cache: join(cache, "documents"), sortie: join(DOSSIER_FIGEES, "marseille-audit-2019"), date,
    depot: choisirDepot(lireConfig()),
    referencesVille: await lireReferencesVille(join(references, "elementaires_2024.csv"), join(references, "maternelles_2024.csv")),
    telecharger: telechargerDocument, pdftotext: pdftotextLocal,
  });
  console.log(`${r.archives} documents archivés, ${r.extraits} synthèses lues, ${r.indisponibles} indisponibles`);
}
