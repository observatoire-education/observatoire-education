// Cookie de session : nom, attributs et lecture. Le jeton du cookie n'est jamais stocké, seul son haché l'est.
import type { Base } from "../serveur/base";
import { compteDeSession, type Compte } from "./depot-comptes";

export const COOKIE_SESSION = "__Host-session";

/** Forme d'un jeton émis par `jetonAleatoire` : 32 octets en base64url sans remplissage. */
export const FORME_JETON_SESSION = /^[A-Za-z0-9_-]{43}$/;

export type EtatSession =
  | { etat: "sans" } // pas de cookie, ou cookie mal formé : ignoré, aucune requête
  | { etat: "perimee" } // jeton inconnu ou session expirée : effacer le cookie
  | { etat: "ouverte"; compte: Compte; prolongee: Date | null }; // `prolongee` : nouvelle échéance du cookie

export async function lireSession(db: Base, valeur: string | undefined, maintenant: Date): Promise<EtatSession> {
  if (valeur === undefined || !FORME_JETON_SESSION.test(valeur)) return { etat: "sans" };
  const session = await compteDeSession(db, valeur, maintenant);
  return session ? { etat: "ouverte", ...session } : { etat: "perimee" };
}

/** Attributs imposés par le préfixe `__Host-` (Secure, Path=/, sans Domain), plus HttpOnly et SameSite=Lax. */
export function optionsCookieSession(expire: Date) {
  return { ...optionsSuppressionCookie(), expires: expire } as const;
}

/** Attributs pour effacer le cookie : les mêmes, sans échéance (Astro pose une date passée). */
export function optionsSuppressionCookie() {
  return { path: "/", secure: true, httpOnly: true, sameSite: "lax" } as const;
}

/**
 * Une réponse qui écrit ou efface le cookie de session ne doit jamais être mise en cache partagé : sinon un cache
 * qui honore `public` pourrait servir le `Set-Cookie` (et le jeton) à d'autres. On impose alors `private, no-store`,
 * quoi qu'ait posé la page. Sans écriture de cookie, les en-têtes ne changent pas.
 */
export function protegerReponse(reponse: Response, cookieEcrit: boolean): Response {
  if (!cookieEcrit) return reponse;
  try {
    reponse.headers.set("Cache-Control", "private, no-store");
    return reponse;
  } catch {
    // En-têtes immuables (ex. `Response.redirect`) : on recopie la réponse.
    const copie = new Response(reponse.body, reponse);
    copie.headers.set("Cache-Control", "private, no-store");
    return copie;
  }
}
