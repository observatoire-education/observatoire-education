// Clés des comptes lues dans l'environnement du Worker (secrets CLE_CHIFFREMENT et CLE_EMPREINTE).
import type { Cles } from "./depot-comptes";

/** Les deux clés, ou `null` si l'une manque : les pages affichent alors « connexion pas encore ouverte ». */
export function clesDepuisEnv(env: { CLE_CHIFFREMENT?: string; CLE_EMPREINTE?: string }): Cles | null {
  if (!env.CLE_CHIFFREMENT || !env.CLE_EMPREINTE) return null;
  return { chiffrement: env.CLE_CHIFFREMENT, empreinte: env.CLE_EMPREINTE };
}
