// Rattachements d'un compte à ses établissements et poids « personnel vérifié » (D1).
// Les plafonds sont vérifiés dans l'écriture même (insert … select … where), pour tenir face à un double clic.
// Toutes les dates viennent du paramètre `maintenant` et sont écrites en ISO UTC.
import type { Base } from "../serveur/base";
import { etablissement } from "../serveur/depot";
import type { Compte } from "./depot-comptes";

export interface Rattachement {
  uai: string;
  nom: string;
  commune: string;
  personnel: boolean;
  ajouteLe: string;
}

const HEURE = 3_600_000;
const JOUR = 24 * HEURE;
const MAX_RATTACHEMENTS = 5;
const MAX_PERSONNEL = 2;
const DELAI_ERREUR_SAISIE = 24 * HEURE;
const PERIODE_RETRAIT = 365 * JOUR;

const iso = (d: Date) => d.toISOString();
const decaler = (d: Date, ms: number) => new Date(d.getTime() + ms);

/** Rattachements actifs du compte, triés par nom d'établissement. */
export async function rattachements(db: Base, compteId: string): Promise<Rattachement[]> {
  const { results } = await db
    .prepare(
      `select r.uai, e.nom, e.commune, r.personnel, r.ajoute_le from rattachements r join etablissements e on e.uai = r.uai
       where r.compte = ? and r.retire_le is null order by e.nom, r.uai`,
    )
    .bind(compteId)
    .all<{ uai: string; nom: string; commune: string; personnel: number; ajoute_le: string }>();
  return results.map((r) => ({ uai: r.uai, nom: r.nom, commune: r.commune, personnel: r.personnel === 1, ajouteLe: r.ajoute_le }));
}

async function nombrePersonnel(db: Base, compteId: string): Promise<number> {
  const r = await db
    .prepare("select count(*) as n from rattachements where compte = ? and retire_le is null and personnel = 1")
    .bind(compteId)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

function academieConforme(compte: Compte, academieEtablissement: string): boolean {
  return compte.profil === "personnel" && compte.academie !== null && compte.academie === academieEtablissement;
}

/** Le compte peut-il marquer cet établissement comme « personnel » : profil personnel, même académie, moins de 2 marques. */
export async function peutEtrePersonnel(db: Base, compte: Compte, uai: string): Promise<boolean> {
  const etab = await etablissement(db, uai);
  if (!etab || !academieConforme(compte, etab.academie)) return false;
  return (await nombrePersonnel(db, compte.id)) < MAX_PERSONNEL;
}

/**
 * Version en lot de `peutEtrePersonnel` (résultats d'une recherche) : établissements actifs de la liste que le compte
 * peut marquer « personnel ». Deux requêtes au plus, quel que soit le nombre d'établissements : les marques du compte
 * sont comptées une seule fois. `uais` vient d'une recherche (quelques dizaines au plus, sous la limite de D1).
 */
export async function personnelPossibles(db: Base, compte: Compte, uais: readonly string[]): Promise<Set<string>> {
  const liste = [...new Set(uais)];
  if (liste.length === 0 || compte.profil !== "personnel" || compte.academie === null) return new Set();
  if ((await nombrePersonnel(db, compte.id)) >= MAX_PERSONNEL) return new Set();
  const { results } = await db
    .prepare(`select uai from etablissements where actif = 1 and academie = ? and uai in (${liste.map(() => "?").join(", ")})`)
    .bind(compte.academie, ...liste)
    .all<{ uai: string }>();
  return new Set(results.map((r) => r.uai));
}

export async function ajouterRattachement(
  db: Base,
  compte: Compte,
  uai: string,
  personnel: boolean,
  maintenant: Date,
): Promise<"ok" | "deja" | "plein" | "inconnu" | "personnel-refuse"> {
  const etab = await etablissement(db, uai);
  if (!etab) return "inconnu";
  if (personnel && !academieConforme(compte, etab.academie)) return "personnel-refuse";
  // Une seule instruction : les plafonds et l'unicité (index partiel) sont vérifiés au moment de l'écriture.
  const { meta } = await db
    .prepare(
      `insert or ignore into rattachements (compte, uai, personnel, ajoute_le)
       select ?1, ?2, ?3, ?4
       where (select count(*) from rattachements where compte = ?1 and retire_le is null) < ?5
         and (?3 = 0 or (select count(*) from rattachements where compte = ?1 and retire_le is null and personnel = 1) < ?6)`,
    )
    .bind(compte.id, uai, personnel ? 1 : 0, iso(maintenant), MAX_RATTACHEMENTS, MAX_PERSONNEL)
    .run();
  if (meta.changes === 1) return "ok";
  const actif = await db
    .prepare("select 1 as v from rattachements where compte = ? and uai = ? and retire_le is null")
    .bind(compte.id, uai)
    .first<{ v: number }>();
  if (actif) return "deja";
  if (personnel && (await nombrePersonnel(db, compte.id)) >= MAX_PERSONNEL) return "personnel-refuse";
  return "plein";
}

/**
 * Retire un rattachement actif. Un retrait compte dans la limite d'un par 365 jours, sauf l'erreur de saisie :
 * rattachement ajouté il y a moins de 24 heures, sans déclaration du compte sur cet établissement.
 * `possibleLe` : date (AAAA-MM-JJ, UTC) à partir de laquelle un retrait qui compte redevient possible.
 */
export async function retirerRattachement(
  db: Base,
  compteId: string,
  uai: string,
  maintenant: Date,
): Promise<{ resultat: "ok" | "absent" } | { resultat: "trop-tot"; possibleLe: string }> {
  const ligne = await db
    .prepare(
      `select r.ajoute_le > ?3 and not exists (
         select 1 from declarations d join constats c on c.id = d.constat_id where c.uai = ?2 and d.compte = ?1
       ) as gratuit
       from rattachements r where r.compte = ?1 and r.uai = ?2 and r.retire_le is null`,
    )
    .bind(compteId, uai, iso(decaler(maintenant, -DELAI_ERREUR_SAISIE)))
    .first<{ gratuit: number }>();
  if (!ligne) return { resultat: "absent" };
  const compte = ligne.gratuit !== 1;
  const debutPeriode = iso(decaler(maintenant, -PERIODE_RETRAIT));
  if (compte) {
    const dernier = await db
      .prepare("select max(retire_le) as le from rattachements where compte = ? and retrait_compte = 1 and retire_le > ?")
      .bind(compteId, debutPeriode)
      .first<{ le: string | null }>();
    if (dernier?.le) {
      return { resultat: "trop-tot", possibleLe: iso(decaler(new Date(dernier.le), PERIODE_RETRAIT)).slice(0, 10) };
    }
  }
  // La limite est revérifiée dans l'écriture : deux retraits simultanés ne passent pas tous les deux.
  const { meta } = await db
    .prepare(
      `update rattachements set retire_le = ?3, retrait_compte = ?4
       where compte = ?1 and uai = ?2 and retire_le is null
         and (?4 = 0 or not exists (select 1 from rattachements where compte = ?1 and retrait_compte = 1 and retire_le > ?5))`,
    )
    .bind(compteId, uai, iso(maintenant), compte ? 1 : 0, debutPeriode)
    .run();
  if (meta.changes === 1) return { resultat: "ok" };
  // Un retrait concurrent est passé entre la lecture et l'écriture : la nouvelle lecture donne « absent » ou « trop-tot ».
  return retirerRattachement(db, compteId, uai, maintenant);
}

/** Valeur de `declarations.personnel` : rattachement actif marqué personnel, profil personnel, même académie. */
export async function estPersonnelPour(db: Base, compteId: string, uai: string): Promise<boolean> {
  const r = await db
    .prepare(
      `select exists (
         select 1 from rattachements r
         join comptes c on c.id = r.compte
         join etablissements e on e.uai = r.uai
         where r.compte = ?1 and r.uai = ?2 and r.retire_le is null and r.personnel = 1
           and c.profil = 'personnel' and c.academie = e.academie
       ) as v`,
    )
    .bind(compteId, uai)
    .first<{ v: number }>();
  return r?.v === 1;
}
