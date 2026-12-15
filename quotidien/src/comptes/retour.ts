// Redirection après connexion : seulement un chemin local, jamais une autre origine.

const PAR_DEFAUT = "/compte/";
const LONGUEUR_MAX = 200;

/**
 * Chemin local sûr, ou `/compte/`. Un chemin commence par `/` mais pas par `//` ni `/\` (que les navigateurs lisent
 * comme une autre origine). Les caractères de contrôle sont refusés : un navigateur retire tabulations et sauts de
 * ligne, si bien que `/\t/exemple.org` deviendrait `//exemple.org`. Au-delà de 200 caractères, `/compte/`.
 */
export function retourSur(brut: string | null | undefined): string {
  if (typeof brut !== "string" || brut.length > LONGUEUR_MAX) return PAR_DEFAUT;
  if (!brut.startsWith("/") || brut.startsWith("//") || brut.startsWith("/\\")) return PAR_DEFAUT;
  if (/[\u0000-\u001f\u007f]/.test(brut)) return PAR_DEFAUT;
  return brut;
}
