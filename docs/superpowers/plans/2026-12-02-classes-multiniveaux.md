# Classes multiniveaux — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** afficher la part de classes élémentaires multiniveaux (rentrée 2025) sur les pages commune, département, académie, région et France, avec le contexte qui évite les contresens (écoles concernées, taille d'école, secteur).

**Architecture :** une fonction pure `syntheseMultiniveaux` (nouveau `pipeline/src/multiniveaux.ts`) calcule la synthèse à partir de `Fiche.classes.types`, déjà présent. `territoires.ts` l'appelle pour chaque territoire, la range dans `SynthesePremierDegre`, `EcolesCommune` et `LigneTerritoire`, et ajoute la part du territoire parent le plus proche. Côté site, un composant `BlocMultiniveaux.astro` est inséré dans `BlocPremierDegre` et `BlocEcolesCommune`, avec une colonne de plus dans `ListeTerritoires` et le CSV des sous-territoires, et une section dans la page méthode.

**Tech Stack :** Bun, TypeScript, DuckDB (inchangé), Astro, `bun test`.

**Spec :** `docs/superpowers/specs/2026-12-02-observatoire-classes-multiniveaux-design.md`

## Global Constraints

- Classe élémentaire : tout type sauf `Preel` exact. Classe multiniveaux : `TypeClasses.niveaux >= 2` (`Preel-CP` compte).
- Agrégation Σ classes multiniveaux ÷ Σ classes élémentaires, × 100, arrondie à 0,1 (`Math.round(x * 10) / 10`).
- Tranches de taille d'école = nombre de classes élémentaires de l'école : `"1-3"`, `"4-6"`, `"7-10"`, `"11+"`, toujours les quatre, dans cet ordre.
- Seules comptent les écoles ouvertes ayant une fiche (`estEcole(f.famille) && f.disparuLe === null`), comme le reste du premier degré.
- Part null (jamais 0) quand il n'y a aucune classe élémentaire ; l'affichage montre alors `LIBELLES.nonDisponible`.
- Ton descriptif : pas de couleur d'alerte, pas de classement.
- Note affichée, mot pour mot : « Classes élémentaires seulement : la maternelle n'est publiée que d'un bloc. Rentrée {rentrée}, seule rentrée publiée. »
- Libellés dans `shared/src/libelles.ts`, jamais en dur dans les composants.

## Review Focus

1. École maternelle seule (types `Preel` uniquement) : elle ne doit compter ni parmi les écoles élémentaires ni parmi les écoles sans typologie. Test dans la tâche 1.
2. École ouverte sans typologie publiée (`classes` null ou `types` null) : comptée dans `sansTypologie`, absente des sommes. Tests dans les tâches 1 et 2.
3. Territoire sans aucune classe élémentaire (commune n'ayant qu'une maternelle, commune sans école ouverte) : `multiniveaux` null, pas d'encart. Tests dans les tâches 1 et 3.
4. Typologie d'une autre rentrée que la plus récente du territoire : ignorée (une seule rentrée publiée aujourd'hui, mais les archives en accumuleront). Test dans la tâche 1.
5. Tranche vide : part null, affichée en tiret et pas en « 0 % ». Tests dans les tâches 1 et 3.

---

### Task 1 : calcul pur et types partagés

**Files :**
- Create : `pipeline/src/multiniveaux.ts`
- Modify : `shared/src/donnees.ts` (nouveaux types, près de `SynthesePremierDegre`)
- Test : `tests/multiniveaux.test.ts`

**Interfaces :**
- Produces (dans `shared/src/donnees.ts`) :
  ```ts
  export interface CompteMultiniveaux { classes: number; multiniveaux: number; part: number | null }
  export type TrancheTaille = "1-3" | "4-6" | "7-10" | "11+";
  export interface SyntheseMultiniveaux {
    rentree: number;
    ensemble: CompteMultiniveaux; public: CompteMultiniveaux; prive: CompteMultiniveaux;
    ecoles: { elementaires: number; avecMultiniveaux: number; sansTypologie: number };
    tailles: { tranche: TrancheTaille; classes: number; part: number | null }[];
    /** Part du territoire parent le plus proche ; null pour la France. Rempli par territoires.ts. */
    comparaison: { ref: RefTerritoire; part: number | null } | null;
  }
  ```
- Produces (dans `pipeline/src/multiniveaux.ts`) :
  `export function syntheseMultiniveaux(ecoles: Pick<Fiche, "secteur" | "classes">[]): SyntheseMultiniveaux | null`
  Retourne `comparaison: null` ; null s'il n'y a aucune classe élémentaire.

- [ ] **Step 1 : écrire les tests qui échouent.** Fabriquer des écoles minimales `{ secteur, classes: { rentree, total, historique: [], types, source: [] } }` avec un petit utilitaire local `ecole(secteur, rentree, types: [libelle, classes][])` (`niveaux` = nombre de segments séparés par `-`). Tests :
  - `"maternelle seule : rien"` → `syntheseMultiniveaux([ecole("public", 2025, [["Preel", 4]])])` vaut `null`.
  - `"Loire-Atlantique de test"` avec A = public `[["Preel",4]]`, B = public `[["CP",2],["CE1",2],["CE2",1],["CM1",2],["CM2",1]]`, C = privé `[["Preel",1],["Preel-CP",1],["CE1",3],["CM1-CM2",2]]`, D = public `[["CP-CE1-CE2-CM1-CM2",1]]`, E = public `classes: null` :
    `ensemble` `{ classes: 15, multiniveaux: 4, part: 26.7 }` ; `public` `{ classes: 9, multiniveaux: 1, part: 11.1 }` ; `prive` `{ classes: 6, multiniveaux: 3, part: 50 }` ; `ecoles` `{ elementaires: 3, avecMultiniveaux: 2, sansTypologie: 1 }` ; `tailles` `[{ tranche: "1-3", classes: 1, part: 100 }, { tranche: "4-6", classes: 6, part: 50 }, { tranche: "7-10", classes: 8, part: 0 }, { tranche: "11+", classes: 0, part: null }]` ; `rentree` 2025 ; `comparaison` null.
  - `"rentrée la plus récente seulement"` : une école 2024 `[["CP-CE1",1]]` et une école 2025 `[["CP",1]]` donnent `rentree` 2025, `ensemble.classes` 1, `ensemble.part` 0, et `ecoles.sansTypologie` 1 (l'école de 2024 n'a pas la typologie de la rentrée retenue).
  - `"secteur sans classe élémentaire : part null"` : seulement des écoles publiques, donc `prive` vaut `{ classes: 0, multiniveaux: 0, part: null }`.
- [ ] **Step 2 :** `bun test tests/multiniveaux.test.ts`. Attendu : échec, le module est introuvable.
- [ ] **Step 3 : écrire les types dans `shared/src/donnees.ts` et `syntheseMultiniveaux` dans `pipeline/src/multiniveaux.ts`.** Rentrée retenue = max de `classes.rentree` sur les écoles dont `classes.types` n'est pas null. Une école ouverte sans typologie à cette rentrée, mais qui n'est pas une maternelle seule, compte dans `sansTypologie`. Pour une école sans typologie, la nature (maternelle seule ou non) est inconnue : la compter dans `sansTypologie`. Commentaire d'en-tête en français, dans le style des autres modules.
- [ ] **Step 4 :** `bun test tests/multiniveaux.test.ts` → PASS ; `bun run typecheck` → aucune erreur.
- [ ] **Step 5 : commit** `feat(multiniveaux): calcul de la part de classes élémentaires multiniveaux`.

### Task 2 : intégration aux données des territoires

**Files :**
- Modify : `shared/src/donnees.ts` (`SynthesePremierDegre`, `EcolesCommune`, `LigneTerritoire`)
- Modify : `pipeline/src/territoires.ts` (`synthesesPremierDegre` ~l. 387, `ecolesDesCommunes` ~l. 211, `ligne` ~l. 607, écriture des pages commune, département, académie, région et France)
- Test : `tests/territoires.test.ts`

**Interfaces :**
- Consumes : `syntheseMultiniveaux` (tâche 1).
- Produces : `SynthesePremierDegre.multiniveaux: SyntheseMultiniveaux | null` ; `EcolesCommune.multiniveaux: SyntheseMultiniveaux | null` ; `LigneTerritoire.partMultiniveaux: number | null` (= `ensemble.part`).

- [ ] **Step 1 : tests qui échouent** dans `tests/territoires.test.ts` (fixture `tests/fixtures/classes_ecoles.csv` inchangée) :
  - `"multiniveaux : Loire-Atlantique"` → `dep.premierDegre!.multiniveaux` a `ensemble` `{ classes: 15, multiniveaux: 4, part: 26.7 }` et `ecoles` `{ elementaires: 3, avecMultiniveaux: 2, sansTypologie: 2 }` (0440105E et 0440108H n'ont pas de typologie), et sa `comparaison.ref` est le dernier élément de `dep.parents`.
  - `"multiniveaux : communes"` → Nantes (44109) : `ensemble.part` 21.4 (14 classes, 3 multiniveaux), `comparaison.part` 26.7 (département) ; Saint-Aubin (44150) : `ensemble.part` 100, `ecoles.sansTypologie` 1.
  - `"multiniveaux : France sans comparaison"` → `france.premierDegre!.multiniveaux!.comparaison` vaut null.
  - `"multiniveaux : colonne des sous-territoires"` → la ligne de l'académie de Nantes dans `france.enfants` a `partMultiniveaux` 26.7.
- [ ] **Step 2 :** `bun test tests/territoires.test.ts`. Attendu : échec sur les quatre tests.
- [ ] **Step 3 : implémenter.** Calculer d'abord une `Map` des parts par territoire (`` `${niveau}|${code}` ``) pour les départements, académies, régions et France. Remplir ensuite `comparaison` avec le parent le plus proche, `parents.at(-1)` (commune → département, département → son dernier parent), et laisser null pour la France. Les écoles prises en compte sont celles déjà utilisées par chaque calcul : les fiches ouvertes de `synthesesPremierDegre`, et les écoles ouvertes de la commune dans `ecolesDesCommunes`.
- [ ] **Step 4 :** `bun test tests/territoires.test.ts` → PASS ; `bun run typecheck` → OK.
- [ ] **Step 5 : commit** `feat(multiniveaux): synthèse dans les données des territoires et des communes`.

### Task 3 : affichage, liste, CSV et méthode

**Files :**
- Create : `site/src/components/BlocMultiniveaux.astro`
- Modify : `site/src/components/BlocPremierDegre.astro`, `site/src/components/BlocEcolesCommune.astro`, `site/src/components/ListeTerritoires.astro`, `site/src/lib/territoire.ts` (`COLONNES_CSV_ENFANTS` l. 68 et `csvTerritoire` l. 80), `site/src/pages/methode.astro` (nouvelle section après `#premier-degre-territoires`), `shared/src/libelles.ts` (nouveau `LIBELLES_MULTINIVEAUX`)
- Test : `tests/site-territoires.test.ts`

**Interfaces :**
- Consumes : les champs `multiniveaux` et `partMultiniveaux` (tâche 2).
- Produces : `BlocMultiniveaux` avec les props `{ m: SyntheseMultiniveaux }` ; colonne CSV `part_multiniveaux` ajoutée en dernier ; ancre méthode `#classes-multiniveaux`.

Libellés (`LIBELLES_MULTINIVEAUX`) : titre « Classes multiniveaux » ; chiffre « des classes élémentaires sont multiniveaux » ; comparaison `(libelle) => \`${libelle} : \`` ; écoles `(n, m) => \`${n} écoles sur ${m} ont au moins une classe multiniveaux\`` (singulier pour 1) ; table « Taille de l'école (classes élémentaires) », « Classes élémentaires », « Part multiniveaux » ; tranches « 1 à 3 », « 4 à 6 », « 7 à 10 », « 11 et plus » ; secteurs comme ailleurs ; note (voir Global Constraints) ; colonne de liste « Classes multiniveaux » ; `sansTypologie` sur le modèle de `LIBELLES_PREMIER_DEGRE.sansClasses`.

- [ ] **Step 1 : tests qui échouent** dans `tests/site-territoires.test.ts` (même mécanique que les tests « Élèves par classe » existants, l. 134 et 175) :
  - la page département 44 contient « Classes multiniveaux », « 26,7 % » et « 2 écoles sur 3 », ainsi que la note mot pour mot avec « Rentrée 2025 » ;
  - la page commune de Nantes contient « 21,4 % » et le libellé de comparaison avec le nom du département ;
  - la ligne « 11 et plus » de la table des tailles affiche le tiret de `LIBELLES.nonDisponible`, pas « 0 % » ;
  - la page commune d'une commune sans classe élémentaire (une commune de la fixture n'ayant qu'une école fermée ou une maternelle) n'a pas l'encart ;
  - le CSV `france/academies.csv` a `part_multiniveaux` en dernière colonne d'en-tête ;
  - la page méthode contient l'ancre `id="classes-multiniveaux"`.
- [ ] **Step 2 :** `bun test tests/site-territoires.test.ts`. Attendu : échec (la construction du site de test prend environ 3 minutes).
- [ ] **Step 3 : implémenter** le composant, en réutilisant `part`, `entier` et `Cellule` comme `ListeTerritoires`. L'insérer dans les deux blocs, seulement si `multiniveaux` n'est pas null. Ajouter la colonne triable (`data-tri="nombre"`), la colonne CSV et la section méthode : définition (type à tiret), maternelle exclue, Σ/Σ, tranches, rentrée unique, parent de comparaison.
- [ ] **Step 4 :** `bun test` (suite complète) → PASS ; `bun run typecheck` → OK.
- [ ] **Step 5 : vérification visuelle.** Construire le site, ouvrir une page département et une page commune en largeur mobile (375 px), puis contrôler qu'il n'y a pas de défilement horizontal et que la table est lisible.
- [ ] **Step 6 : commit** `feat(multiniveaux): encart, colonne des listes, CSV et méthode`.
