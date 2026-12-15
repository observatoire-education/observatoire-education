// Cookie de session : nom, attributs et lecture. Le jeton du cookie n'est jamais stocké, seul son haché l'est.
import type { Base } from "../serveur/base";
import { compteDeSession, type Compte } from "./depot-comptes";

export const COOKIE_SESSION = "__Host-session";

/** Forme d'un jeton émis par `jetonAleatoire` : 32 octets en base64url sans remplissage. */
const FORME_JETON = /^[A-Za-z0-9_-]{43}$/;

export type EtatSession =
  | { etat: "sans" } // pas de cookie, ou cookie mal formé : ignoré, aucune requête
  | { etat: "perimee" } // jeton inconnu ou session expirée : effacer le cookie
  | { etat: "ouverte"; compte: Compte; prolongee: Date | null }; // `prolongee` : nouvelle échéance du cookie

export async function lireSession(db: Base, valeur: string | undefined, maintenant: Date): Promise<EtatSession> {
  if (valeur === undefined || !FORME_JETON.test(valeur)) return { etat: "sans" };
  const session = await compteDeSession(db, valeur, maintenant);
  return session ? { etat: "ouverte", ...session } : { etat: "perimee" };
}

/** Attributs imposés par le préfixe `__Host-` (Secure, Path=/, sans Domain), plus HttpOnly et SameSite=Lax. */
export function optionsCookieSession(expire: Date) {
  return { path: "/", secure: true, httpOnly: true, sameSite: "lax", expires: expire } as const;
}
