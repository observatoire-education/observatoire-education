// Audit technique des écoles de Marseille (2019) : lecture de la sortie `pdftotext -layout` des synthèses.
// Deux prestataires, une grille commune de postes notés de 1 (dégradation critique) à 5 (parfait), SO = sans objet.
// - second prestataire (arrondissements 2 à 5 et 13 à 16) : synthèse exportée d'Excel, notes en texte ;
// - Qualiconsult (arrondissements 1 et 6 à 12) : synthèse en graphiques (images), seule la page 2 est lisible.

export type FamillePoste = "upep" | "locaux" | "equipement";

export interface Poste {
  code: string;
  famille: FamillePoste;
  /** null = sans objet (SO). Moyenne décimale pour les locaux du second prestataire. */
  note: number | null;
}

/** Les 35 postes de la grille, dans l'ordre de la synthèse. */
export const CODES_POSTES = [
  "02A", "02B", "03", "04",
  "05A", "05B", "05C", "05D", "07B", "07C", "07D", "08A", "08B", "08C", "08D",
  "06A", "06B", "06C", "06D", "09A", "09B", "09C", "09D", "09E", "10A", "10B", "10C", "10D", "10E", "11", "12", "13A", "13B", "14A", "14B",
];

export class NoteInvalide extends Error {}

export function famillePoste(code: string): FamillePoste {
  if (["02A", "02B", "03", "04"].includes(code)) return "upep";
  if (/^0[578]/.test(code)) return "locaux";
  return "equipement";
}

// Libellé (commence par une lettre, sans chiffre), au moins deux espaces, code, note : la première occurrence d'un
// code fait foi (les étiquettes du graphique, à droite, reprennent les codes avec des graduations).
const LIGNE_POSTE = /^\s*[A-Za-zÀ-ÿ][^\d\n]*?\s{2,}(\d{2}[A-E]?)\s+(SO|\d+(?:,\d+)?)(?=\s|$)/;

export function lireSyntheseSecondFormat(texte: string): { equipement: string; postes: Poste[] } {
  const equipement = /Numéro d'équipement\s*:\s*(\d+)/.exec(texte)?.[1];
  if (!equipement) throw new NoteInvalide("synthèse sans numéro d'équipement");
  const notes = new Map<string, number | null>();
  for (const ligne of texte.split("\n")) {
    const m = LIGNE_POSTE.exec(ligne);
    if (!m) continue;
    const [, code, brut] = m as unknown as [string, string, string];
    if (!CODES_POSTES.includes(code) || notes.has(code)) continue;
    const note = brut === "SO" ? null : Number(brut.replace(",", "."));
    if (note !== null && !(note >= 1 && note <= 5)) throw new NoteInvalide(`équipement ${equipement}, poste ${code} : note ${brut} hors de 1 à 5`);
    notes.set(code, note);
  }
  const postes = CODES_POSTES.filter((c) => notes.has(c)).map((code) => ({ code, famille: famillePoste(code), note: notes.get(code)! }));
  return { equipement, postes };
}

export function lireSyntheseQualiconsult(texte: string): { equipement: string; categorie: number | null; effectif: number | null; dateVisite: string | null } {
  const equipement = /^\s*(\d+)-[^\n]*–\s*\d{2}\/\d{2}\/\d{4}/m.exec(texte)?.[1] ?? /^\s*(\d+)-/m.exec(texte)?.[1];
  if (!equipement) throw new NoteInvalide("synthèse sans numéro d'équipement");
  const entier = (re: RegExp) => {
    const v = re.exec(texte)?.[1];
    return v === undefined ? null : Number(v);
  };
  const date = /Date de la visite\s+(\d{2})\/(\d{2})\/(\d{4})/.exec(texte);
  return {
    equipement,
    categorie: entier(/Catégorie de l'établissement\s+(\d+)/),
    effectif: entier(/Effectifs de l.établissement\s+(\d+)/),
    dateVisite: date ? `${date[3]}-${date[2]}-${date[1]}` : null,
  };
}

/** D'après le nom du fichier dans l'index : synthèses et rapports Qualiconsult, synthèses du second prestataire. */
export function prestataireDuFichier(nom: string): "qualiconsult" | "second" | null {
  if (/\.zip$/i.test(nom)) return null;
  if (/^rapport_/i.test(nom)) return "qualiconsult";
  if (/^\d+[_-]Synthese[_-]/i.test(nom)) return "second";
  return null;
}
