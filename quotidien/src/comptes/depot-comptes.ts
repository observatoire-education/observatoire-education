// Comptes, liens de connexion et sessions (D1). Les adresses ne sont jamais stockées ni journalisées en clair.
// Toutes les dates viennent du paramètre `maintenant` et sont écrites en ISO UTC.
import type { Base } from "../serveur/base";
import { academieDuDomaine, domaineDe, estJetable, formeCanonique, formeConnexion, normaliserAdresse } from "./adresse";
import { chiffrer, dechiffrer, empreinte, hacherJeton, jetonAleatoire } from "./crypto";

export interface Cles {
  chiffrement: string;
  empreinte: string;
}

export type Profil = "parent" | "eleve" | "personnel";

export interface Compte {
  id: string;
  academie: string | null;
  profil: Profil | null;
  relances: boolean;
  lettre: boolean;
}

const MINUTE = 60_000;
const JOUR = 24 * 60 * MINUTE;
const DUREE_LIEN = 15 * MINUTE;
const PURGE_LIENS = JOUR;
const QUOTAS: readonly { fenetre: number; plafond: number }[] = [
  { fenetre: 15 * MINUTE, plafond: 3 },
  { fenetre: JOUR, plafond: 10 },
];
const DUREE_SESSION = 180 * JOUR;
const PROLONGER_SOUS = 90 * JOUR;

const iso = (d: Date) => d.toISOString();
const decaler = (d: Date, ms: number) => new Date(d.getTime() + ms);

interface LigneCompte {
  id: string;
  academie: string | null;
  profil: Profil | null;
  relances: number;
  lettre: number;
}
const COLONNES_COMPTE = "id, academie, profil, relances, lettre";

function versCompte(l: LigneCompte): Compte {
  return { id: l.id, academie: l.academie, profil: l.profil, relances: l.relances === 1, lettre: l.lettre === 1 };
}

/**
 * Prépare un lien de connexion et renvoie le jeton à envoyer (seul son haché est stocké).
 * `limite` : quota de l'adresse atteint (3 liens par 15 minutes, 10 par 24 heures, comptés par empreinte canonique,
 * donc partagés entre `a+1@…` et `a+2@…`) ; la page ne le dit pas à la personne.
 */
export async function demanderLien(
  db: Base,
  cles: Cles,
  adresse: string,
  retour: string | null,
  maintenant: Date,
): Promise<{ jeton: string } | { refus: "invalide" | "jetable" } | { limite: true }> {
  await db.prepare("delete from liens_connexion where expire_le < ?").bind(iso(decaler(maintenant, -PURGE_LIENS))).run();
  const normalisee = normaliserAdresse(adresse);
  if (normalisee === null) return { refus: "invalide" };
  if (estJetable(domaineDe(normalisee))) return { refus: "jetable" };

  const jeton = jetonAleatoire();
  const canonique = await empreinte(formeCanonique(normalisee), cles.empreinte);
  // Insertion conditionnelle : le contrôle des quotas et l'écriture forment une seule instruction.
  const quotas = QUOTAS.map(() => "(select count(*) from liens_connexion where empreinte_canonique = ? and cree_le > ?) < ?").join(" and ");
  const { meta } = await db
    .prepare(
      `insert into liens_connexion (jeton_hache, empreinte, empreinte_canonique, adresse, retour, cree_le, expire_le)
       select ?, ?, ?, ?, ?, ?, ? where ${quotas}`,
    )
    .bind(
      await hacherJeton(jeton),
      await empreinte(formeConnexion(normalisee), cles.empreinte),
      canonique,
      await chiffrer(normalisee, cles.chiffrement),
      retour,
      iso(maintenant),
      iso(decaler(maintenant, DUREE_LIEN)),
      ...QUOTAS.flatMap((q) => [canonique, iso(decaler(maintenant, -q.fenetre)), q.plafond]),
    )
    .run();
  return meta.changes === 1 ? { jeton } : { limite: true };
}

/**
 * Consomme un lien (une seule fois, avant son échéance) ; `null` si le jeton est inconnu, expiré ou déjà utilisé.
 * - Un compte a la même identité de connexion : on s'y connecte (`nouveau: false`).
 * - Sinon, un compte a la même forme canonique (ex. `jean+x@…` puis `jean@…`) : `{ refus: "adresse-voisine" }`,
 *   aucun compte n'est créé et le lien reste consommé. La page invite à se connecter avec l'adresse déjà utilisée.
 * - Sinon, le compte est créé (`nouveau: true`), académie déduite du domaine.
 */
export async function consommerLien(
  db: Base,
  cles: Cles,
  jeton: string,
  maintenant: Date,
): Promise<{ compte: Compte; nouveau: boolean; retour: string | null } | { refus: "adresse-voisine" } | null> {
  const hache = await hacherJeton(jeton);
  const { meta } = await db
    .prepare("update liens_connexion set utilise_le = ? where jeton_hache = ? and utilise_le is null and expire_le > ?")
    .bind(iso(maintenant), hache, iso(maintenant))
    .run();
  if (meta.changes !== 1) return null;
  const lien = await db
    .prepare("select empreinte, empreinte_canonique, adresse, retour from liens_connexion where jeton_hache = ?")
    .bind(hache)
    .first<{ empreinte: string; empreinte_canonique: string; adresse: string; retour: string | null }>();
  if (!lien) return null;

  const existant = await rattacher(db, lien.empreinte, lien.empreinte_canonique, maintenant);
  if (existant) return "refus" in existant ? existant : { compte: existant.compte, nouveau: false, retour: lien.retour };

  const domaine = domaineDe(await dechiffrer(lien.adresse, cles.chiffrement));
  const id = jetonAleatoire();
  const cree = await db
    .prepare(
      `insert into comptes (id, empreinte, empreinte_canonique, adresse, academie, cree_le, vu_le)
       values (?, ?, ?, ?, ?, ?, ?) on conflict do nothing`,
    )
    .bind(id, lien.empreinte, lien.empreinte_canonique, lien.adresse, academieDuDomaine(domaine), iso(maintenant), iso(maintenant))
    .run();
  if (cree.meta.changes !== 1) {
    // Un autre lien pour la même boîte a créé le compte entre-temps : on rejoint celui-là.
    const gagnant = await rattacher(db, lien.empreinte, lien.empreinte_canonique, maintenant);
    if (!gagnant) throw new Error("Création du compte impossible");
    return "refus" in gagnant ? gagnant : { compte: gagnant.compte, nouveau: false, retour: lien.retour };
  }
  const compte = await db.prepare(`select ${COLONNES_COMPTE} from comptes where id = ?`).bind(id).first<LigneCompte>();
  if (!compte) throw new Error("Compte introuvable après création");
  return { compte: versCompte(compte), nouveau: true, retour: lien.retour };
}

/** Compte existant pour ces empreintes (et met à jour `vu_le`), refus si seule la forme canonique correspond, sinon `null`. */
async function rattacher(
  db: Base,
  empreinteConnexion: string,
  empreinteCanonique: string,
  maintenant: Date,
): Promise<{ compte: Compte } | { refus: "adresse-voisine" } | null> {
  const ligne = await db.prepare(`select ${COLONNES_COMPTE} from comptes where empreinte = ?`).bind(empreinteConnexion).first<LigneCompte>();
  if (ligne) {
    await db.prepare("update comptes set vu_le = ? where id = ?").bind(iso(maintenant), ligne.id).run();
    return { compte: versCompte(ligne) };
  }
  const voisin = await db.prepare("select 1 as present from comptes where empreinte_canonique = ?").bind(empreinteCanonique).first();
  return voisin ? { refus: "adresse-voisine" } : null;
}

export async function ouvrirSession(db: Base, compteId: string, maintenant: Date): Promise<{ jeton: string; expire: Date }> {
  const jeton = jetonAleatoire();
  const expire = decaler(maintenant, DUREE_SESSION);
  await db
    .prepare("insert into sessions (jeton_hache, compte, cree_le, expire_le) values (?, ?, ?, ?)")
    .bind(await hacherJeton(jeton), compteId, iso(maintenant), iso(expire))
    .run();
  return { jeton, expire };
}

/**
 * Compte d'une session valide ; une session expirée est supprimée (`null`).
 * S'il reste moins de 90 jours, l'échéance repart à 180 jours : `prolongee` est alors la nouvelle échéance du cookie,
 * et `comptes.vu_le` passe à `maintenant` (au plus une écriture par session tous les 90 jours environ). Ainsi un compte
 * utilisé sans nouveau lien de connexion n'est pas compté comme inactif par la purge à 12 mois.
 */
export async function compteDeSession(db: Base, jeton: string, maintenant: Date): Promise<{ compte: Compte; prolongee: Date | null } | null> {
  const hache = await hacherJeton(jeton);
  const ligne = await db
    .prepare(
      `select c.id, c.academie, c.profil, c.relances, c.lettre, s.expire_le
       from sessions s join comptes c on c.id = s.compte where s.jeton_hache = ?`,
    )
    .bind(hache)
    .first<LigneCompte & { expire_le: string }>();
  if (!ligne) return null;
  const expire = new Date(ligne.expire_le);
  if (expire.getTime() <= maintenant.getTime()) {
    await db.prepare("delete from sessions where jeton_hache = ?").bind(hache).run();
    return null;
  }
  let prolongee: Date | null = null;
  if (expire.getTime() - maintenant.getTime() < PROLONGER_SOUS) {
    prolongee = decaler(maintenant, DUREE_SESSION);
    await db.prepare("update sessions set expire_le = ? where jeton_hache = ?").bind(iso(prolongee), hache).run();
    await db.prepare("update comptes set vu_le = ? where id = ?").bind(iso(maintenant), ligne.id).run();
  }
  return { compte: versCompte(ligne), prolongee };
}

export async function fermerSession(db: Base, jeton: string): Promise<void> {
  await db.prepare("delete from sessions where jeton_hache = ?").bind(await hacherJeton(jeton)).run();
}

/** Enregistre le profil et les choix d'envoi ; un élève doit avoir 15 ans ou plus, sinon rien ne change. */
export async function definirProfil(
  db: Base,
  compteId: string,
  profil: Profil,
  quinzeAnsOuPlus: boolean,
  relances: boolean,
  lettre: boolean,
): Promise<"ok" | "moins-de-15-ans"> {
  if (profil === "eleve" && !quinzeAnsOuPlus) return "moins-de-15-ans";
  await db
    .prepare("update comptes set profil = ?, relances = ?, lettre = ? where id = ?")
    .bind(profil, relances ? 1 : 0, lettre ? 1 : 0, compteId)
    .run();
  return "ok";
}

/** Adresse déchiffrée, telle que saisie (affichage sur /compte/, envois). */
export async function adresseDuCompte(db: Base, cles: Cles, compteId: string): Promise<string> {
  const ligne = await db.prepare("select adresse from comptes where id = ?").bind(compteId).first<{ adresse: string }>();
  if (!ligne) throw new Error("Compte inconnu");
  return dechiffrer(ligne.adresse, cles.chiffrement);
}

/**
 * Efface un compte resté sans profil et sans rattachement (élève de moins de 15 ans refusé à la bienvenue) :
 * ses sessions d'abord (clé étrangère), puis la ligne `comptes`. Les liens de connexion de l'adresse restent
 * (ils expirent) ; un nouveau lien recrée un compte vierge. `false` si le compte a un profil, un rattachement,
 * ou n'existe plus : rien n'est effacé.
 */
export async function supprimerCompteSansProfil(db: Base, compteId: string): Promise<boolean> {
  const supprimable = `select 1 from comptes c where c.id = ?1 and c.profil is null
    and not exists (select 1 from rattachements r where r.compte = c.id)`;
  await db.prepare(`delete from sessions where compte = ?1 and exists (${supprimable})`).bind(compteId).run();
  const { meta } = await db.prepare(`delete from comptes where id = ?1 and exists (${supprimable})`).bind(compteId).run();
  return meta.changes === 1;
}
