// Décisions des pages de connexion et de compte : textes, adresses de redirection, lien envoyé, ouverture.
import { clesDepuisEnv } from "./cles";
import type { Compte, Profil } from "./depot-comptes";
import { retourSur } from "./retour";

/** En-tête de toutes les pages de compte, redirections et erreurs comprises. */
export const CACHE_PRIVE = "private, no-store";

export const MOINS_DE_15_ANS = "Au premier degré et au collège, ce sont les parents qui déclarent.";

/** Connexion ouverte : sitekey et secret Turnstile, et les deux clés présents. Sinon « La connexion ouvrira bientôt ». */
export function connexionOuverte(env: {
  TURNSTILE_SITEKEY?: string;
  TURNSTILE_SECRET?: string;
  CLE_CHIFFREMENT?: string;
  CLE_EMPREINTE?: string;
}): boolean {
  return Boolean(env.TURNSTILE_SITEKEY) && Boolean(env.TURNSTILE_SECRET) && clesDepuisEnv(env) !== null;
}

/** Redirection 303 (après un POST, le navigateur suit en GET), jamais mise en cache. */
export function redirection(adresse: string): Response {
  return new Response(null, { status: 303, headers: { Location: adresse, "Cache-Control": CACHE_PRIVE } });
}

/** Lien envoyé par e-mail ; le retour n'y figure que s'il existe. Le jeton est le seul secret : jamais journalisé. */
export function lienConnexion(siteUrl: string, jeton: string, retour: string | null): string {
  const base = `${siteUrl.replace(/\/+$/, "")}/connexion/verifier/?j=${encodeURIComponent(jeton)}`;
  return retour ? `${base}&r=${encodeURIComponent(retour)}` : base;
}

/** Après connexion : la page de bienvenue tant que le profil manque (elle garde le retour), sinon le retour sûr. */
export function adresseApresConnexion(compte: Compte, retour: string | null): string {
  const sur = retourSur(retour);
  return compte.profil === null ? `/bienvenue/?retour=${encodeURIComponent(sur)}` : sur;
}

export type ResultatAction =
  | "ajoute"
  | "ajoute-personnel-possible"
  | "retire"
  | "deja" | "plein" | "inconnu" | "personnel-refuse" | "absent" | "preferences";

/**
 * Résultat d'un ajout de rattachement. `personnelPossibleAvant` : l'ajout vient de la fiche (sans la case
 * « J'y travaille ») alors que le compte aurait pu marquer cet établissement comme personnel ; le message
 * explique alors comment corriger la marque, qui ne se change pas après coup.
 */
export function resultatAjout(
  r: "ok" | "deja" | "plein" | "inconnu" | "personnel-refuse",
  personnelPossibleAvant: boolean,
): ResultatAction {
  if (r !== "ok") return r;
  return personnelPossibleAvant ? "ajoute-personnel-possible" : "ajoute";
}

/** `/compte/` avec le résultat d'une action en paramètre (`le` : date du prochain retrait possible). */
export function adresseApresAction(r: ResultatAction | { resultat: ResultatAction } | { resultat: "trop-tot"; possibleLe: string }): string {
  if (typeof r === "string") return `/compte/?r=${r}`;
  if (r.resultat === "trop-tot" && "possibleLe" in r) return `/compte/?r=trop-tot&le=${encodeURIComponent(r.possibleLe)}`;
  return `/compte/?r=${r.resultat}`;
}

const enLettres = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });

/** `AAAA-MM-JJ` → « 20 décembre 2027 » (jour civil lu à Paris) ; `null` si la forme ou la date est invalide. */
export function dateEnLettres(jour: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(jour);
  if (!m) return null;
  const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // Midi UTC : le même jour civil à Paris, quelle que soit l'heure d'été.
  const d = new Date(Date.UTC(a, mo - 1, j, 12));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== j) return null;
  return enLettres.format(d);
}

const MESSAGES: Readonly<Record<string, string>> = {
  ajoute: "Établissement ajouté.",
  "ajoute-personnel-possible":
    "Établissement ajouté. Si vous travaillez dans cet établissement, retirez-le dans les 24 heures puis ajoutez-le depuis cette page en cochant « J'y travaille ».",
  retire: "Établissement retiré.",
  preferences: "Vos préférences sont enregistrées.",
  deja: "Cet établissement est déjà dans votre compte.",
  absent: "Cet établissement ne fait pas partie de vos établissements.",
  inconnu: "Aucune école ni aucun établissement ne porte ce code.",
  plein: "Vous avez déjà 5 écoles ou établissements. Retirez-en un pour en ajouter un autre.",
  "personnel-refuse": "Le statut de personnel vaut pour 2 établissements au plus, dans l'académie de votre adresse.",
};

/** Texte affiché sur `/compte/` après une action (`?r=…&le=…`) ; `null` pour une valeur inconnue. */
export function messageResultat(r: string | null, le: string | null): string | null {
  if (r === null) return null;
  if (r === "trop-tot") {
    const date = le === null ? null : dateEnLettres(le);
    const debut = "Vous avez déjà retiré un établissement cette année.";
    return date ? `${debut} Prochain retrait possible le ${date}.` : debut;
  }
  return Object.hasOwn(MESSAGES, r) ? MESSAGES[r]! : null;
}

const PROFILS: readonly Profil[] = ["parent", "eleve", "personnel"];

/** Choix du formulaire de bienvenue ; une case non cochée est absente du formulaire. `null` sans profil valide. */
export function lireChoixProfil(
  form: FormData,
): { profil: Profil; quinzeAnsOuPlus: boolean; relances: boolean; lettre: boolean } | null {
  const profil = form.get("profil");
  if (typeof profil !== "string" || !(PROFILS as readonly string[]).includes(profil)) return null;
  return {
    profil: profil as Profil,
    quinzeAnsOuPlus: form.has("quinze"),
    relances: form.has("relances"),
    lettre: form.has("lettre"),
  };
}
