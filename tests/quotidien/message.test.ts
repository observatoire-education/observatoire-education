import { describe, expect, test } from "bun:test";
import { clesDepuisEnv } from "@obs/quotidien/comptes/cles";
import { messageConnexion } from "@obs/quotidien/comptes/message";
import { retourSur } from "@obs/quotidien/comptes/retour";

describe("retourSur", () => {
  test("garde un chemin local", () => {
    expect(retourSur("/e/0440001A/")).toBe("/e/0440001A/");
    expect(retourSur("/compte/?onglet=1")).toBe("/compte/?onglet=1");
  });

  test("renvoie /compte/ pour tout ce qui n'est pas un chemin local sûr", () => {
    for (const brut of ["//exemple.org", "https://exemple.org", "/\\exemple.org", "javascript:alert(1)", "", null, undefined, "e/0440001A/"]) {
      expect(retourSur(brut)).toBe("/compte/");
    }
  });

  test("refuse les caractères de contrôle (un navigateur retire tabulations et sauts de ligne)", () => {
    expect(retourSur("/\t/exemple.org")).toBe("/compte/");
    expect(retourSur("/e/\n")).toBe("/compte/");
    expect(retourSur("/e/\u007f")).toBe("/compte/");
  });

  test("plafonne la longueur à 200 caractères", () => {
    const ok = "/" + "a".repeat(199);
    expect(retourSur(ok)).toBe(ok);
    expect(retourSur(ok + "a")).toBe("/compte/");
  });
});

describe("messageConnexion", () => {
  const lien = "https://quotidien.observatoireeducation.fr/connexion/verifier/?j=abc&r=%2F";

  test("sujet, lien tel quel, durée et consigne", () => {
    const m = messageConnexion(lien);
    expect(m.sujet).toBe("Votre lien de connexion à Quotidien");
    expect(m.texte).toContain(lien);
    expect(m.texte).toContain("15 minutes");
    expect(m.texte).toContain("Si vous n'avez rien demandé, ignorez ce message");
  });

  test("le HTML échappe le lien", () => {
    const m = messageConnexion(lien);
    expect(m.html).toContain("&amp;r=");
    expect(m.html).not.toContain("&r=");
    expect(m.html).not.toContain("<script");
    expect(messageConnexion('https://x/?a="><script>alert(1)</script>').html).not.toContain("<script");
  });
});

describe("clesDepuisEnv", () => {
  test("renvoie les deux clés si elles sont posées", () => {
    expect(clesDepuisEnv({ CLE_CHIFFREMENT: "a", CLE_EMPREINTE: "b" })).toEqual({ chiffrement: "a", empreinte: "b" });
  });

  test("null si l'une manque ou est vide", () => {
    expect(clesDepuisEnv({ CLE_CHIFFREMENT: "a" })).toBeNull();
    expect(clesDepuisEnv({ CLE_EMPREINTE: "b" })).toBeNull();
    expect(clesDepuisEnv({ CLE_CHIFFREMENT: "", CLE_EMPREINTE: "b" })).toBeNull();
    expect(clesDepuisEnv({})).toBeNull();
  });
});
