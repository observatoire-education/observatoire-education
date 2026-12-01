// Fichier principal de la carte « Votre école » de marseille.fr (base_10_09_26.csv) : une ligne par école, Plan
// Écoles et travaux du quotidien. Seules les colonnes annuelles que la fiche école de la Ville affiche sont lues
// (intervention<année> / Montant<année>, 2023 à 2026) ; les colonnes de travail (été, Toussaint, hiver 2025,
// février 2026, Old_*, SPLIT*) ne le sont pas.
import { openSync, readSync, closeSync } from "node:fs";
import { connexion, lignes, litteral } from "../duck.ts";
import { lireMontant } from "./montants.ts";
import { normaliserNom } from "./rattachement.ts";

export type TypeEcole = "maternelle" | "elementaire" | "primaire";

export interface LignePlan {
  idVille: string;
  type: TypeEcole;
  nom: string;
  cp: string;
  lat: number | null;
  lon: number | null;
  vague: 1 | 2 | 3 | null;
  spem: boolean | null;
  typeGrosTravaux: string | null;
  livraison: number | null;
  montantSpem: number | null;
  lienVille: string | null;
}

export const ANNEES_TRAVAUX = [2023, 2024, 2025, 2026] as const;
export type AnneeTravaux = (typeof ANNEES_TRAVAUX)[number];

export interface LigneTravauxVille {
  idVille: string;
  annee: AnneeTravaux;
  categories: string[];
  montant: number | null;
}

/** Fichier déposé inutilisable : page de vérification anti-robot, colonne manquante. */
export class ReleveInvalide extends Error {}

const COLONNES = ["ID ECOLE", "Type école", "Nom école", "cp", "Vague", "SPEM ou autre"] as const;

/** Vrai si le fichier commence comme une page HTML (la page de vérification renvoyée aux robots). */
export function estPageHtml(chemin: string): boolean {
  const fd = openSync(chemin, "r");
  const tampon = Buffer.alloc(200);
  const n = readSync(fd, tampon, 0, 200, 0);
  closeSync(fd);
  return /^\s*(<!doctype|<html)/i.test(tampon.subarray(0, n).toString("utf8").replace(/^﻿/, ""));
}

export function typeEcole(libelle: string): TypeEcole {
  const t = libelle.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (t.includes("maternelle")) return "maternelle";
  if (t.includes("elementaire")) return "elementaire";
  if (t.includes("primaire")) return "primaire";
  throw new ReleveInvalide(`type d'école inconnu : « ${libelle} »`);
}

const texte = (v: string | null | undefined): string | null => {
  const t = (v ?? "").trim();
  return t === "" ? null : t;
};
const nombre = (v: string | null | undefined): number | null => {
  const t = texte(v);
  if (t === null) return null;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const booleen = (v: string | null | undefined): boolean | null => {
  const t = texte(v)?.toUpperCase();
  return t === "TRUE" ? true : t === "FALSE" ? false : null;
};

/** Catégories d'une année, découpées sur la virgule comme la Ville ; une répétition consécutive est dite une fois. */
export function categories(v: string | null | undefined): string[] {
  const l = (v ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return l.filter((x, i) => x !== l[i - 1]);
}

export async function lireCarte(chemin: string): Promise<{ ecoles: LignePlan[]; travaux: LigneTravauxVille[] }> {
  if (estPageHtml(chemin)) {
    throw new ReleveInvalide(`${chemin} : page de vérification du site de la Ville au lieu du CSV (à télécharger dans un navigateur)`);
  }
  const c = await connexion();
  try {
    const source = `read_csv(${litteral(chemin)}, all_varchar = true, header = true, delim = ',', quote = '"', escape = '"')`;
    const presentes = (await lignes<{ column_name: string }>(c, `describe select * from ${source}`)).map((x) => x.column_name);
    for (const col of COLONNES) {
      if (!presentes.includes(col)) throw new ReleveInvalide(`${chemin} : colonne « ${col} » absente`);
    }
    const lues = await lignes<Record<string, string | null>>(c, `select * from ${source}`);
    // La Ville reprend parfois un identifiant pour deux écoles (Château Sec et Château Saint-Cyr, Luminy élémentaire et
    // maternelle) : chacune reçoit alors une clé unique et stable (identifiant, type, code postal, nom normalisé).
    const occurrences = new Map<string, number>();
    for (const l of lues) {
      const id = texte(l["ID ECOLE"]);
      if (id) occurrences.set(id, (occurrences.get(id) ?? 0) + 1);
    }
    const ecoles: LignePlan[] = [];
    const travaux: LigneTravauxVille[] = [];
    for (const l of lues) {
      const id = texte(l["ID ECOLE"]);
      if (!id) continue;
      const idVille = occurrences.get(id)! > 1
        ? `${id}~${typeEcole(l["Type école"] ?? "")}~${texte(l["cp"]) ?? ""}~${normaliserNom(l["Nom école"] ?? "")}`
        : id;
      const vague = nombre(l["Vague"]);
      ecoles.push({
        idVille,
        type: typeEcole(l["Type école"] ?? ""),
        nom: texte(l["Nom école"]) ?? idVille,
        cp: texte(l["cp"]) ?? "",
        lat: nombre(l["Latitude"]),
        lon: nombre(l["longitude"]),
        vague: vague === 1 || vague === 2 || vague === 3 ? vague : null,
        spem: booleen(l["SPEM ou autre"]),
        typeGrosTravaux: texte(l["Type intervention gros travaux"]),
        livraison: nombre(l["Livraison SPEM"]),
        montantSpem: lireMontant(l["Montant trx SPEM"]),
        lienVille: texte(l["lien fiche ecole"]),
      });
      for (const annee of ANNEES_TRAVAUX) {
        const cats = categories(l[`intervention${annee}`]);
        if (cats.length) travaux.push({ idVille, annee, categories: cats, montant: lireMontant(l[`Montant${annee}`]) });
      }
    }
    return { ecoles, travaux };
  } finally {
    c.closeSync();
  }
}
