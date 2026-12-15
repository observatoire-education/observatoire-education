// Chiffrement des adresses (AES-GCM), empreintes (HMAC-SHA256) et jetons.
// Web Crypto uniquement : identique sous Bun (tests) et Cloudflare Workers.

const PREFIXE = "v1:";
const TAILLE_CLE = 32;
const TAILLE_IV = 12;
const encodeur = new TextEncoder();
const decodeur = new TextDecoder("utf-8", { fatal: true });

function versBase64(octets: Uint8Array): string {
  let s = "";
  for (const o of octets) s += String.fromCharCode(o);
  return btoa(s);
}

function depuisBase64(texte: string): Uint8Array<ArrayBuffer> {
  const s = atob(texte);
  const octets = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) octets[i] = s.charCodeAt(i);
  return octets;
}

function versHex(octets: ArrayBuffer): string {
  return [...new Uint8Array(octets)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

function octetsDeCle(cleBase64: string): Uint8Array<ArrayBuffer> {
  let octets: Uint8Array<ArrayBuffer>;
  try {
    octets = depuisBase64(cleBase64);
  } catch {
    throw new Error("Clé invalide");
  }
  if (octets.length !== TAILLE_CLE) throw new Error("Clé invalide");
  return octets;
}

async function cleAes(cleBase64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", octetsDeCle(cleBase64), "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function chiffrer(texte: string, cleBase64: string): Promise<string> {
  const cle = await cleAes(cleBase64);
  const iv = crypto.getRandomValues(new Uint8Array(TAILLE_IV));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, encodeur.encode(texte)));
  const tout = new Uint8Array(iv.length + chiffre.length);
  tout.set(iv);
  tout.set(chiffre, iv.length);
  return PREFIXE + versBase64(tout);
}

export async function dechiffrer(chiffre: string, cleBase64: string): Promise<string> {
  const cle = await cleAes(cleBase64);
  if (!chiffre.startsWith(PREFIXE)) throw new Error("Format de chiffrement inconnu");
  try {
    const tout = depuisBase64(chiffre.slice(PREFIXE.length));
    if (tout.length <= TAILLE_IV) throw new Error();
    const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: tout.slice(0, TAILLE_IV) }, cle, tout.slice(TAILLE_IV));
    return decodeur.decode(clair);
  } catch {
    throw new Error("Déchiffrement impossible");
  }
}

export async function empreinte(texte: string, cleBase64: string): Promise<string> {
  const cle = await crypto.subtle.importKey("raw", octetsDeCle(cleBase64), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return versHex(await crypto.subtle.sign("HMAC", cle, encodeur.encode(texte)));
}

export function jetonAleatoire(): string {
  return versBase64(crypto.getRandomValues(new Uint8Array(32)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function hacherJeton(jeton: string): Promise<string> {
  return versHex(await crypto.subtle.digest("SHA-256", encodeur.encode(jeton)));
}
