import { describe, expect, test } from "bun:test";
import { consommerLien, demanderLien, ouvrirSession, type Cles } from "@obs/quotidien/comptes/depot-comptes";
import { COOKIE_SESSION, lireSession, optionsCookieSession } from "@obs/quotidien/comptes/session";
import type { Base } from "@obs/quotidien/serveur/base";
import { baseDeTest } from "./aide-base";

const cle = (v: number) => btoa(String.fromCharCode(...new Uint8Array(32).fill(v)));
const CLES: Cles = { chiffrement: cle(1), empreinte: cle(2) };
const T0 = new Date("2026-12-15T10:00:00.000Z");
const JOUR = 24 * 60 * 60_000;
const apres = (ms: number) => new Date(T0.getTime() + ms);

async function compteConnecte(db: Base) {
  const lien = await demanderLien(db, CLES, "marie@orange.fr", null, T0);
  if (!("jeton" in lien)) throw new Error("pas de jeton");
  const r = await consommerLien(db, CLES, lien.jeton, T0);
  if (!r || !("compte" in r)) throw new Error("connexion refusée");
  return r.compte;
}

/** Base qui échoue à la moindre requête : prouve qu'aucune requête n'est faite. */
const baseInterdite: Base = {
  prepare() {
    throw new Error("requête interdite");
  },
};

describe("lireSession", () => {
  test("sans cookie : aucune requête", async () => {
    expect(await lireSession(baseInterdite, undefined, T0)).toEqual({ etat: "sans" });
  });

  test("cookie mal formé : ignoré sans requête", async () => {
    for (const v of ["", "abc", "a".repeat(42), "a".repeat(44), "+".repeat(43), "a".repeat(42) + "="]) {
      expect(await lireSession(baseInterdite, v, T0)).toEqual({ etat: "sans" });
    }
  });

  test("session ouverte, puis prolongée sous 90 jours restants", async () => {
    const db = baseDeTest();
    const compte = await compteConnecte(db);
    const { jeton } = await ouvrirSession(db, compte.id, T0);
    expect(jeton).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await lireSession(db, jeton, apres(JOUR))).toEqual({ etat: "ouverte", compte, prolongee: null });
    expect(await lireSession(db, jeton, apres(91 * JOUR))).toEqual({ etat: "ouverte", compte, prolongee: apres(271 * JOUR) });
  });

  test("jeton inconnu ou session expirée : périmée (le cookie sera effacé)", async () => {
    const db = baseDeTest();
    const compte = await compteConnecte(db);
    const { jeton } = await ouvrirSession(db, compte.id, T0);
    expect(await lireSession(db, "b".repeat(43), T0)).toEqual({ etat: "perimee" });
    expect(await lireSession(db, jeton, apres(181 * JOUR))).toEqual({ etat: "perimee" });
  });
});

describe("cookie de session", () => {
  test("nom et attributs", () => {
    expect(COOKIE_SESSION).toBe("__Host-session");
    const expire = apres(180 * JOUR);
    expect(optionsCookieSession(expire)).toEqual({ path: "/", secure: true, httpOnly: true, sameSite: "lax", expires: expire });
  });
});
