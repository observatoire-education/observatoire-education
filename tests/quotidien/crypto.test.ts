import { describe, expect, test } from "bun:test";
import { chiffrer, dechiffrer, empreinte, hacherJeton, jetonAleatoire } from "@obs/quotidien/comptes/crypto";

function cle(octets = 32, valeur = 7): string {
  return btoa(String.fromCharCode(...new Uint8Array(octets).fill(valeur)));
}
const CLE_A = cle(32, 1);
const CLE_B = cle(32, 2);

describe("chiffrer / dechiffrer", () => {
  test("aller-retour sur une adresse accentuée", async () => {
    const adresse = "élodie.dupré@exemple.fr";
    const c = await chiffrer(adresse, CLE_A);
    expect(c.startsWith("v1:")).toBe(true);
    expect(c).not.toContain("dupr");
    expect(await dechiffrer(c, CLE_A)).toBe(adresse);
  });
  test("deux chiffrements du même texte diffèrent", async () => {
    expect(await chiffrer("a@b.fr", CLE_A)).not.toBe(await chiffrer("a@b.fr", CLE_A));
  });
  test("un octet modifié fait lever une erreur", async () => {
    const c = await chiffrer("a@b.fr", CLE_A);
    const octets = Uint8Array.from(atob(c.slice(3)), (x) => x.charCodeAt(0));
    octets[octets.length - 1] = (octets[octets.length - 1] ?? 0) ^ 1;
    const altere = "v1:" + btoa(String.fromCharCode(...octets));
    await expect(dechiffrer(altere, CLE_A)).rejects.toThrow();
  });
  test("une autre clé fait lever une erreur", async () => {
    const c = await chiffrer("a@b.fr", CLE_A);
    await expect(dechiffrer(c, CLE_B)).rejects.toThrow();
  });
  test("un préfixe inconnu fait lever une erreur", async () => {
    const c = await chiffrer("a@b.fr", CLE_A);
    await expect(dechiffrer("v2:" + c.slice(3), CLE_A)).rejects.toThrow();
    await expect(dechiffrer("n'importe quoi", CLE_A)).rejects.toThrow();
  });
  test("les erreurs ne contiennent ni clé ni contenu", async () => {
    const c = await chiffrer("secret@b.fr", CLE_A);
    for (const essai of [() => dechiffrer(c, CLE_B), () => dechiffrer("v1:!!!", CLE_A)]) {
      const e = await essai().then(() => new Error("pas d'erreur"), (x: Error) => x);
      expect(e).toBeInstanceOf(Error);
      expect(e.message).not.toContain(CLE_A);
      expect(e.message).not.toContain(CLE_B);
      expect(e.message).not.toContain("secret");
      expect(e.message).not.toContain(c.slice(3));
    }
  });
});

describe("clé", () => {
  test("une clé de 16 octets est refusée", async () => {
    const courte = cle(16);
    await expect(chiffrer("a", courte)).rejects.toThrow("Clé invalide");
    await expect(dechiffrer("v1:AAAA", courte)).rejects.toThrow("Clé invalide");
    await expect(empreinte("a", courte)).rejects.toThrow("Clé invalide");
    const e = await chiffrer("a", courte).then(() => new Error("pas d'erreur"), (x: Error) => x);
    expect(e.message).not.toContain(courte);
  });
  test("une clé qui n'est pas du base64 est refusée", async () => {
    await expect(empreinte("a", "***pas du base64***")).rejects.toThrow("Clé invalide");
  });
});

describe("empreinte", () => {
  test("stable pour une même clé, différente avec une autre clé", async () => {
    const a = await empreinte("a@b.fr", CLE_A);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await empreinte("a@b.fr", CLE_A)).toBe(a);
    expect(await empreinte("a@b.fr", CLE_B)).not.toBe(a);
    expect(await empreinte("c@b.fr", CLE_A)).not.toBe(a);
  });
});

describe("jetons", () => {
  test("jetonAleatoire : 43 caractères base64url, différents à chaque appel", () => {
    const a = jetonAleatoire();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(jetonAleatoire()).not.toBe(a);
  });
  test("hacherJeton : SHA-256 hexadécimal", async () => {
    expect(await hacherJeton("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
