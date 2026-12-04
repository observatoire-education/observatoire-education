# Synthèse des moyens de la commune — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En haut de la page commune, deux cases en chiffres bruts (dépenses de la commune pour ses écoles, public + privé ; élèves des écoles, public + privé), et dans l'onglet Moyens un tableau récapitulatif de tous les chiffres.

**Architecture:** Le pipeline ajoute les élèves des écoles par secteur et par rentrée aux données budget de la commune (`elevesEcoles`). Une fonction pure du site (`resumeMoyensCommune`) assemble le dernier exercice (public, versé, total, élèves) ; la Synthèse et un nouveau bloc de l'onglet Moyens l'affichent. Les libellés de l'encart des contributions et la méthode présentent le 6558 comme le forfait du privé.

**Tech Stack:** Bun, TypeScript, DuckDB (pipeline), Astro (site), `bun test`, `bun run typecheck`.

**Spec:** `docs/superpowers/specs/2026-12-04-synthese-moyens-commune-design.md`

## Global Constraints

- Français avec accents ; apostrophes droites `'` dans les libellés (convention de `shared/src/libelles.ts`).
- Ne jamais `git add` `docs/marseille/demandes-ville-de-marseille.md` ni `archives/` ; ajouter les fichiers par leur nom.
- Aucune collecte ; si une génération de données est nécessaire : `OBS_DEPOT=local bun run data` uniquement.
- `budget_postes` et les montants par élève existants ne changent pas ; `elevesParCollectivite` n'est pas modifiée.
- Exercice N ↔ élèves de la rentrée N − 1.
- Privé = `prive_sous_contrat` seulement (hors contrat exclu).
- Montants de la synthèse et du tableau : `euros()` de `shared/src/format.ts` ; montants par élève : même format que `BlocBudget` (`entier(v)` + `${FINE}€`).
- Pas de montant par élève pour le versé (6558).
- Libellés exacts, dans `shared/src/libelles.ts` :

```ts
export const LIBELLES_MOYENS_COMMUNE = {
  depenses: "Dépenses de la commune pour ses écoles",
  public: "écoles publiques",
  publicHorsPersonnel: "écoles publiques, hors personnel",
  prive: "écoles privées sous contrat",
  notePrive: "dont une petite part de frais de scolarité versés à d'autres communes",
  autresCommunes: "élèves scolarisés dans d'autres communes",
  priveNonRattache: "forfait du privé non rattaché aux écoles dans ses comptes",
  eleves: "Élèves des écoles",
  rentree: (r: number): string => `rentrée ${r}`,
  elevesDetail: (pub: string, priv: string): string => `${pub} public · ${priv} privé s. c.`,
  resume: (n: number, r: number): string => `En résumé · exercice ${n} (élèves de la rentrée ${r})`,
  colonnes: ["Total", "Par élève"],
  lignes: {
    elevesPublic: "Élèves des écoles publiques",
    elevesPrive: "Élèves des écoles privées sous contrat",
    avecPersonnel: "Fonctionnement des écoles publiques, personnel compris",
    horsPersonnel: "dont hors personnel",
    investissement: "Investissement des écoles publiques",
    versePrive: "Versé aux écoles privées sous contrat (compte 6558)",
    verseAutresCommunes: "Versé pour des élèves scolarisés dans d'autres communes (compte 6558)",
    recu: "Reçu d'autres communes",
    total: "Dépenses de fonctionnement pour les écoles, public et privé",
  },
} as const;
```

- Dans `LIBELLES_CONTRIBUTIONS`, remplacer exactement :
  - `verse: "Écoles privées sous contrat (compte 6558)"`
  - `note: "Versé : surtout le forfait des écoles privées sous contrat ; une petite part correspond aux frais de scolarité versés à d'autres communes pour des enfants de la commune (de l'ordre de 8 % au niveau national en 2025), que les comptes ne séparent pas. Reçu : participations d'autres communes, en général pour des enfants scolarisés ici."`

## Review Focus

1. Commune dont le public est `personnel_non_rattache` : la synthèse doit dire « hors personnel », jamais additionner un montant absent.
2. Commune sans école privée (`sansEcolePrivee`) qui verse : la ligne parle d'autres communes, pas du privé.
3. Commune sans aucun versé mais avec des élèves du privé : pas de ligne privé, note `priveNonRattache` ; total = public seul.
4. Commune avec `motif` (budget non publié) ou exercice fusionné : la case garde l'absence actuelle, pas de « 0 € ».
5. Élèves : la rentrée affichée est N − 1 de l'exercice affiché, pas la rentrée de la page.

---

### Task 1: Élèves des écoles par secteur dans les données commune

**Files:**
- Modify: `shared/src/donnees.ts` (type), `pipeline/src/budget-eleves.ts` (calcul, champ de `Budgets`), `pipeline/src/territoires.ts` (`budgetCommune`, ~l. 724)
- Test: `tests/budget-eleves.test.ts`, `tests/territoires.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface ElevesEcolesRentree { rentree: number; public: number | null; prive: number | null }
  // BudgetTerritoire.elevesEcoles?: ElevesEcolesRentree[]   (croissant par rentrée)
  export function elevesDesEcoles(fiches: Fiche[], rentrees: number[], communeDe?: CommuneDe): Map<string, ElevesEcolesRentree[]>  // clé : code commune actuel
  // Budgets.elevesEcoles?: Map<string, ElevesEcolesRentree[]>
  ```
- Règle : écoles (`estEcole`), `localisee`, secteur `public` ou `prive_sous_contrat`, valeur de l'indicateur `eleves` pour la rentrée, commune via `communeDuBudget(f.codeCommune, communeDe)` (comme `elevesParCollectivite`). Secteur sans aucune valeur → `null`. Rentrées = exercice − 1 de chaque exercice du budget.

- [ ] **Step 1: Tests** dans `tests/budget-eleves.test.ts`, `describe("elevesDesEcoles")` :
  - deux écoles publiques (120, 80) et une privée sous contrat (50) de la même commune, rentrée 2024 → `[{ rentree: 2024, public: 200, prive: 50 }]`
  - une école hors contrat (secteur hors contrat du projet) de 30 élèves n'est pas comptée
  - commune sans école privée → `prive: null` ; rentrée sans valeur pour aucune école → `public: null, prive: null`
  - collège de la même commune non compté
  - dans `tests/territoires.test.ts` : `budgetCommune` porte `elevesEcoles` quand la map en a une entrée, et ne porte pas la clé sinon.
- [ ] **Step 2:** `bun test tests/budget-eleves.test.ts tests/territoires.test.ts` → FAIL (fonction absente).
- [ ] **Step 3:** Implémenter ; brancher dans l'étape qui construit `Budgets` (là où `contributionsDesCommunes` est appelée, ~l. 254) et dans les trois branches de `budgetCommune` (même schéma que `contributions`).
- [ ] **Step 4:** Tests → PASS ; `bun run typecheck`.
- [ ] **Step 5:** Commit `feat(moyens-commune): élèves des écoles par secteur dans les données commune`.

### Task 2: Résumé des moyens de la commune (fonction pure + libellés)

**Files:**
- Create: `site/src/lib/moyens-commune.ts`
- Modify: `shared/src/libelles.ts` (ajout de `LIBELLES_MOYENS_COMMUNE`, textes exacts ci-dessus)
- Test: `tests/moyens-commune.test.ts`

**Interfaces:**
- Consumes: `BudgetTerritoire` (`collectivites` niveau `ecoles`, `contributions`, `elevesEcoles`).
- Produces:
  ```ts
  export interface ResumeMoyensCommune {
    exercice: number; rentree: number;            // rentree = exercice - 1
    public: { montant: number; horsPersonnel: boolean } | null;
    absencePublic: string | null;                 // texte d'absence si public null (absenceBudget / absence du statut)
    verse: { montant: number; vers: "prive" | "autres_communes" } | null;
    priveNonRattache: boolean;
    recu: number | null;
    total: number | null;                         // public + verse ; null si public null
    eleves: { public: number | null; prive: number | null; total: number | null } | null;
    exerciceBudget: ExerciceBudget;               // pour le tableau (totaux et par élève)
  }
  export function resumeMoyensCommune(b: BudgetTerritoire): ResumeMoyensCommune | null
  ```
- Règles : dernier exercice du budget `ecoles` ; null si aucun. Public = `avecPersonnel` si `ok`, sinon `horsPersonnel` si `ok` (`horsPersonnel: true`), sinon null. Versé = `verse` des contributions du même exercice s'il est > 0 ; `vers` = `autres_communes` si `sansEcolePrivee`, sinon `prive`. `priveNonRattache` = pas de versé et élèves du privé > 0. Élèves = entrée `elevesEcoles` de la rentrée ; `total` = somme des non-null, null si les deux sont null ; `eleves` null si entrée absente.

- [ ] **Step 1: Tests** (`tests/moyens-commune.test.ts`), avec des littéraux `BudgetTerritoire` :
  - public `avecPersonnel` ok 61 000 000, versé 6 800 000, élèves 19 800 / 8 300 → total 67 800 000, `vers: "prive"`, `eleves.total` 28 100, `rentree` = exercice − 1
  - `avecPersonnel` statut `personnel_non_rattache`, `horsPersonnel` ok 4 000 000 → `public.horsPersonnel === true`, total 4 000 000 + versé
  - `sansEcolePrivee: true` → `vers: "autres_communes"`
  - versé null, élèves privé 273 → `verse` null, `priveNonRattache` true, total = public
  - versé null, élèves privé null → `priveNonRattache` false
  - public non ok (`commune_fusionnee_apres_exercice`) → `public` null, `total` null, `absencePublic` non vide
  - pas de budget écoles → null
- [ ] **Step 2:** `bun test tests/moyens-commune.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** PASS ; `bun run typecheck`.
- [ ] **Step 5:** Commit `feat(moyens-commune): résumé des moyens de la commune`.

### Task 3: Cases de la Synthèse et tableau récapitulatif de l'onglet Moyens

**Files:**
- Modify: `site/src/components/SyntheseTerritoire.astro` (case Moyens de la commune remplacée)
- Create: `site/src/components/BlocResumeMoyensCommune.astro`
- Modify: `site/src/components/Territoire.astro` (bloc en tête de l'onglet Moyens de la commune, avant `BlocBudget`)
- Test: `tests/site-territoires.test.ts`, `tests/site-budget.test.ts`

**Interfaces:** Consumes `resumeMoyensCommune` (Task 2), `LIBELLES_MOYENS_COMMUNE`.

- Synthèse, niveau commune seulement (département, région, France inchangés) :
  - case des dépenses : garde la classe `moyens-synthese` (et son lien vers `o-moyens-commune`) ; titre `depenses · exercice N` (`LIBELLES_BUDGET.interface.exercice`) ; `.v` = `euros(total)` ; lignes `.c` : `euros(public) public|publicHorsPersonnel`, `euros(verse) prive¹|autresCommunes`, note `¹ notePrive` seulement pour `prive`, `priveNonRattache` le cas échéant. Public null → absence actuelle (inchangée).
  - case des élèves : classe `eleves-ecoles` ; titre `eleves · rentree(r)` ; `.v` = `entier(total)` ; `.c` = `elevesDetail` (« — » pour un secteur null). Absente si `eleves` null ou `total` null.
- Onglet Moyens : `section#resume-moyens-commune`, titre `resume(N, r)`, tableau à deux colonnes de valeurs (`colonnes`), lignes dans l'ordre de `lignes` ; `th scope="col"` / `th scope="row"` ; libellé versé selon `vers` ; ligne versé et ligne reçu sans montant par élève (« — ») ; cellule sans valeur : `absence` du statut ou « — ». Ligne `horsPersonnel` affichée même si `avecPersonnel` est absent.

- [ ] **Step 1: Tests de page** (build de test existant) :
  - `commune/44109` : `#o-synthese .moyens-synthese .v` contient « M€ » ; `#o-synthese .eleves-ecoles` existe et contient « public » et « privé s. c. » ; `#o-moyens-commune #resume-moyens-commune` existe, est avant `#moyens-commune`, et la ligne « Versé aux écoles privées sous contrat » contient le même montant que `euros` du versé de l'encart pour le même exercice.
  - une commune de la fixture sans versé : pas de ligne privé dans la case.
  - `departement/44` : pas de `.eleves-ecoles` ; les tests existants de `.moyens-synthese` (département, académie, France) restent verts.
  - mettre à jour le test « commune : moyens de la commune dans leur onglet… » si l'ordre des sections change.
- [ ] **Step 2:** Lancer ces fichiers de test → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** PASS ; `bun run typecheck`.
- [ ] **Step 5:** Commit `feat(moyens-commune): dépenses et élèves des écoles dans la synthèse, résumé dans l'onglet Moyens`.

### Task 4: Textes de l'encart et de la méthode

**Files:**
- Modify: `shared/src/libelles.ts` (`LIBELLES_CONTRIBUTIONS.verse` et `.note`, textes exacts ci-dessus)
- Modify: `site/src/pages/methode.astro` (section `contributions-scolaires`)
- Test: `tests/contributions.test.ts` / `tests/site-budget.test.ts` (libellés), `tests/site-pages.test.ts`

- Méthode : ajouter, dans la section `contributions-scolaires`, une phrase qui dit que le 6558 est présenté comme le forfait des écoles privées sous contrat parce que les frais de scolarité entre communes en sont une petite part : en 2025, les 284 communes sans école privée versent 4,7 M€ au 6558 en tout, contre 341,7 M€ pour les 1 137 qui en ont une ; les communes déclarent recevoir 26,5 M€ d'autres communes, contre 346,3 M€ versés, soit de l'ordre de 8 %. Et une phrase sur la synthèse : total = fonctionnement des écoles publiques (personnel compris, sinon hors personnel) + versé ; élèves de la rentrée N − 1 ; enseignants et AESH payés par l'État, restauration scolaire non comptée.
- [ ] **Step 1:** Tests : les pages ont le nouveau libellé « Écoles privées sous contrat (compte 6558) » et plus l'ancien « Versé (compte 6558) » ; la section méthode contient « 284 » et « 8 % ».
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** PASS ; suite complète `bun test` ; `bun run typecheck`.
- [ ] **Step 5:** Commit `docs(moyens-commune): le 6558 présenté comme forfait du privé, méthode de la synthèse`.

### Étape finale (contrôleur)

`OBS_DEPOT=local bun run data`, `bun run --cwd site astro build`, vérification visuelle de `commune/44109`, `75056`, `79329`, `68269` (synthèse et onglet Moyens), capture.
