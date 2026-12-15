// Fusion des déclarations d'un constat : confirmation par recoupement, quantité minorée.
import { estCaseCochable, type ContexteCalendrier } from "./calendrier.ts";
import { typeConstat, type Degre } from "./types-constat.ts";

export interface Declaration {
  compte: string;
  /** Compte personnel vérifié pour cet établissement (calculé en amont). */
  personnel: boolean;
  cases: string[];
  quantite?: number;
}

export interface Constat {
  id: string;
  type: string;
  degre: Degre;
  classe?: string;
  declarations: Declaration[];
}

export interface ConstatRetenu {
  id: string;
  type: string;
  classe?: string;
  /** Cases confirmées, triées. */
  cases: string[];
  quantite: number | null;
}

const HEURES_PAR_JOUR = 6;
const TRAJETS_PAR_JOUR = 2;

interface Declarant {
  personnel: boolean;
  cases: Set<string>;
  quantite: number | undefined;
}

const valide = (q: number | undefined): q is number => typeof q === "number" && Number.isFinite(q) && q > 0;
const temperatureValide = (q: number | undefined): q is number => typeof q === "number" && Number.isFinite(q) && q >= -30 && q <= 60;

function sansQuantite(c: Constat, cases: string[]): ConstatRetenu {
  return { id: c.id, type: c.type, ...(c.classe === undefined ? {} : { classe: c.classe }), cases, quantite: null };
}

export function fusionner(constat: Constat, ctx: ContexteCalendrier): ConstatRetenu {
  const def = typeConstat(constat.type);
  if (!def) return sansQuantite(constat, []);
  const granularite = def.granularite(constat.degre);
  const genre = def.quantite(constat.degre);
  // Même sens de minoration dans un compte et entre comptes : « plus-haute » (froid) garde la plus haute valeur, le reste la plus basse.
  const froid = def.sens === "plus-haute";

  // Un déclarant par compte : union des cases cochables, quantité minorée (voir `froid`).
  const parCompte = new Map<string, Declarant>();
  for (const decl of constat.declarations) {
    const cur = parCompte.get(decl.compte) ?? { personnel: false, cases: new Set<string>(), quantite: undefined };
    cur.personnel ||= decl.personnel;
    for (const c of decl.cases) if (estCaseCochable(c, granularite, ctx)) cur.cases.add(c);
    const ok = genre === "temperature" ? temperatureValide(decl.quantite) : valide(decl.quantite);
    if (ok && (cur.quantite === undefined || (froid ? decl.quantite! > cur.quantite : decl.quantite! < cur.quantite))) cur.quantite = decl.quantite;
    parCompte.set(decl.compte, cur);
  }
  const declarants = [...parCompte.values()];

  const votes = new Map<string, { comptes: number; personnel: boolean }>();
  for (const dc of declarants)
    for (const c of dc.cases) {
      const v = votes.get(c) ?? { comptes: 0, personnel: false };
      v.comptes += 1;
      v.personnel ||= dc.personnel;
      votes.set(c, v);
    }
  const cases = [...votes].filter(([, v]) => v.comptes >= 2 || v.personnel).map(([c]) => c).sort();
  if (cases.length === 0 || genre === null) return sansQuantite(constat, cases);

  const confirmees = new Set(cases);
  const actifs = declarants.filter((dc) => [...dc.cases].some((c) => confirmees.has(c)));
  const valeurs = actifs.map((dc) => dc.quantite).filter((q): q is number => q !== undefined);
  if (valeurs.length === 0) return sansQuantite(constat, cases);

  let quantite: number;
  if (genre === "temperature") {
    quantite = froid ? Math.max(...valeurs) : Math.min(...valeurs);
  } else {
    // Chaque déclarant est proratisé aux cases confirmées qu'il a cochées : sa quantité couvrait toutes ses cases.
    const parts = actifs
      .filter((dc) => dc.quantite !== undefined)
      .map((dc) => (dc.quantite! * [...dc.cases].filter((c) => confirmees.has(c)).length) / dc.cases.size);
    const plafond = (genre === "heures" ? HEURES_PAR_JOUR : TRAJETS_PAR_JOUR) * cases.length;
    const retenue = Math.min(Math.min(...parts), plafond);
    // Arrondi vers le bas : 0,5 h pour les heures, l'unité pour les trajets.
    quantite = genre === "heures" ? Math.floor(retenue * 2) / 2 : Math.floor(retenue);
  }
  return { ...sansQuantite(constat, cases), quantite };
}
