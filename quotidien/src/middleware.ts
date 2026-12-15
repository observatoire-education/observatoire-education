// Session : lit le cookie `__Host-session` et place le compte dans `Astro.locals.compte`.
// Sans cookie (ou cookie mal formé), la base n'est pas interrogée.
import { env } from "cloudflare:workers";
import { defineMiddleware } from "astro:middleware";
import { COOKIE_SESSION, lireSession, optionsCookieSession } from "./comptes/session";

export const onRequest = defineMiddleware(async ({ cookies, locals, isPrerendered }, next) => {
  locals.compte = null;
  if (isPrerendered) return next(); // pages construites d'avance : ni cookie ni base
  const jeton = cookies.get(COOKIE_SESSION)?.value;
  const session = await lireSession(env.DB, jeton, new Date());
  if (session.etat === "perimee") {
    cookies.delete(COOKIE_SESSION, { path: "/", secure: true, httpOnly: true, sameSite: "lax" });
  } else if (session.etat === "ouverte") {
    locals.compte = session.compte;
    if (session.prolongee) cookies.set(COOKIE_SESSION, jeton!, optionsCookieSession(session.prolongee));
  }
  return next();
});
