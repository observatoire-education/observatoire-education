// Session : lit le cookie `__Host-session` et place le compte dans `Astro.locals.compte`.
// Sans cookie (ou cookie mal formé), la base n'est pas interrogée.
import { env } from "cloudflare:workers";
import { defineMiddleware } from "astro:middleware";
import {
  COOKIE_SESSION,
  lireSession,
  optionsCookieSession,
  optionsSuppressionCookie,
  protegerReponse,
  type EtatSession,
} from "./comptes/session";

export const onRequest = defineMiddleware(async ({ cookies, locals, isPrerendered }, next) => {
  locals.compte = null;
  if (isPrerendered) return next(); // pages construites d'avance : ni cookie ni base
  const jeton = cookies.get(COOKIE_SESSION)?.value;
  let session: EtatSession = { etat: "sans" };
  try {
    session = await lireSession(env.DB, jeton, new Date());
  } catch {
    console.error("Session illisible : base indisponible"); // jamais le jeton
  }
  let cookieEcrit = false;
  if (session.etat === "perimee") {
    cookies.delete(COOKIE_SESSION, optionsSuppressionCookie());
    cookieEcrit = true;
  } else if (session.etat === "ouverte") {
    locals.compte = session.compte;
    if (session.prolongee && jeton) {
      cookies.set(COOKIE_SESSION, jeton, optionsCookieSession(session.prolongee));
      cookieEcrit = true;
    }
  }
  return protegerReponse(await next(), cookieEcrit);
});
