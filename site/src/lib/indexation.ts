// Pages de communes proposées aux moteurs de recherche.
// Constat de la Search Console du 2026-12-18 : les 23 000 pages de communes n'obtenaient presque aucune
// impression et diluaient l'exploration du site. Elles sont en noindex et hors du plan du site, sauf les
// villes-centres des 22 métropoles (art. L5217-1 du CGCT), dont Paris et Marseille, qui ont un contenu propre.

/** Code INSEE des villes-centres des métropoles. */
export const COMMUNES_INDEXABLES: ReadonlySet<string> = new Set([
  "75056", // Paris
  "13055", // Marseille
  "69123", // Lyon
  "31555", // Toulouse
  "06088", // Nice
  "44109", // Nantes
  "34172", // Montpellier
  "67482", // Strasbourg
  "33063", // Bordeaux
  "59350", // Lille
  "35238", // Rennes
  "38185", // Grenoble
  "76540", // Rouen
  "83137", // Toulon
  "42218", // Saint-Étienne
  "37261", // Tours
  "45234", // Orléans
  "21231", // Dijon
  "63113", // Clermont-Ferrand
  "57463", // Metz
  "29019", // Brest
  "54395", // Nancy
]);

export const communeIndexable = (code: string): boolean => COMMUNES_INDEXABLES.has(code);
