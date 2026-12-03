# Contributions scolaires des communes : plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** afficher, sur la page commune (onglet « Moyens de la commune »), le total versé au compte 6558 et le total reçu d'autres communes (74741, 74748) dans les fonctions 21x, 20 et 201, de 2020 à 2025, avec la mention de ce qu'ils mêlent, ou une phrase d'absence qui renvoie vers la mairie.

**Architecture :** la collecte des balances s'élargit aux fonctions 20x pour trois comptes. Une table SQL `budget_contributions` s'ajoute aux tables du budget. `calculerBudgets` produit une `ContributionsCommune` par commune, que `budgetCommune` (pages commune) attache à `BudgetTerritoire`. Un nouveau composant Astro l'affiche sous le bloc des écoles publiques.

**Tech Stack :** Bun, TypeScript, DuckDB, Astro ; tests `bun test`.

**Spec :** `docs/superpowers/specs/2026-12-03-observatoire-contributions-scolaires-communes-design.md`

## Global Constraints

- Comptes exacts : `6558` (versé), `74741` et `74748` (reçu), sans sous-comptes.
- Fonctions : 21x et 20x, seules ou précédées d'un chapitre 90 à 94 (`^(9[0-4])?21[0-9]*$`, `^(9[0-4])?20[0-9]*$`). `020` (administration générale) est exclu.
- Collectivités : communes (`com-…`) et Ville de Paris (`paris` → `com-75056`) ; syndicats et intercommunalités exclus.
- Montant = dépense réelle (`depenseReelle`, `pipeline/src/budget.ts`) ; reçu = son opposé.
- Aucun montant par élève, aucune moyenne France, aucun écart.
- Les montants par élève des écoles publiques ne changent pas : `budget_postes` reste identique.
- Exercice d'une commune fusionnée après le 1er janvier de l'exercice : marqué, non affiché (même règle que le budget des écoles).
- Pas de changement de la fiche école, pas de CSV (aucun CSV budget par commune n'existe).
- Collecte réelle : toujours `OBS_DEPOT=local` (sans cette variable, la collecte publie sur GitHub).
- Textes exacts (dans `shared/src/libelles.ts`) :
  - titre : « Contributions scolaires entre collectivités »
  - ligne versé : « Versé (compte 6558) » ; ligne reçu : « Reçu d'autres communes »
  - note : « Versé : forfait des écoles privées sous contrat et frais de scolarité versés à d'autres communes pour des enfants de la commune ; les comptes ne séparent pas ces deux dépenses. Reçu : participations d'autres communes, en général pour des enfants scolarisés ici. »
  - sans privé : « Aucune école privée sous contrat dans la commune depuis 2020 : le montant versé concerne des enfants scolarisés dans d'autres communes, dans le public ou le privé. »
  - absence : « Les comptes de la commune ne rattachent ni forfait des écoles privées sous contrat ni frais de scolarité à l'enseignement. Elle peut les classer dans une autre rubrique, comme l'administration générale, où ils ne se distinguent pas d'autres dépenses. Ces montants sont connus de la mairie : vous pouvez lui demander le détail (délibération fixant le forfait, compte administratif). »

## Review Focus

1. **Paris** : son 6558 est en `93213` et sa collectivité est `paris`. La page `commune/75056` doit montrer le versé, sans jamais compter le 6558 des collèges (`93221`). Testé en tâche 2 et en tâche 4.
2. **Fonction `020`** : un 6558 en `020` ne doit apparaître nulle part (cas de Thouars). Testé en tâche 1 (`fonctionNormalisee("020")`) et en tâche 2.
3. **Commune présente sans aucun des trois comptes sur tous les exercices** : phrase d'absence, sans table. Commune absente des balances : pas d'encart. Testé en tâche 3 (données) et en tâche 4 (choix du rendu).
4. **Commune avec contributions mais sans ligne 21x** : l'onglet apparaît, avec le message d'absence du bloc des écoles publiques et l'encart en dessous. Testé en tâche 3 (`budgetCommune`).
5. **École privée fermée en 2021** : la phrase « sans privé » ne doit pas s'afficher. Testé en tâche 3.

---

### Task 1 : Collecte et normalisation des fonctions 20x

**Files :**
- Modify : `pipeline/src/sources.ts` (`FILTRE_BUDGET`, vers la ligne 585)
- Modify : `pipeline/src/budget.ts` (`fonctionNormalisee`, `fonctionSql`, vers les lignes 100-121)
- Test : `tests/ods.test.ts`, `tests/budget.test.ts`

**Interfaces :**
- Produces : `fonctionNormalisee(code): "221" | "222" | "223" | "22" | "24" | "21" | "20" | null` ; `budget_lignes.fonction` vaut `'20'` pour les lignes 20x collectées.

- [ ] **Step 1 : Write the failing tests**

Dans `tests/ods.test.ts`, à la suite du test du filtre :
```ts
test("communes et Paris : fonctions 20x limitées aux comptes des contributions", () => {
  expect(FILTRE_BUDGET).toContain('categ in ("Commune","PARIS") and compte in ("6558","74741","74748")');
  for (const p of ["20", "9020", "9120", "9220", "9320", "9420"]) expect(FILTRE_BUDGET).toContain(`startswith(fonction, "${p}")`);
  expect(FILTRE_BUDGET).not.toContain('startswith(fonction, "020")');
});
```
Dans `tests/budget.test.ts`, remplacer la ligne « Services communs (20, 201)… » du test « écoles : 21 et ses sous-fonctions » par :
```ts
// Services communs de l'enseignement (20, 201), seuls ou préfixés : « 20 ». Administration générale (020) : rien.
for (const f of ["20", "201", "9020", "93201"]) expect(fonctionNormalisee(f)).toBe("20");
for (const f of ["2", "020", "920", "251", "252", "281", "93281", "2210"]) expect(fonctionNormalisee(f)).toBeNull();
```

- [ ] **Step 2 : Run tests to verify they fail**

Run : `bun test tests/ods.test.ts tests/budget.test.ts`
Expected : FAIL sur les deux nouveaux blocs.

- [ ] **Step 3 : Implement**

`FILTRE_BUDGET` : ajouter une troisième alternative `(categ in ("Commune","PARIS") and compte in ("6558","74741","74748") and (startswith(fonction, "20") or … "9420"))`. Préfixes construits comme `PREFIXES_ECOLES` (`PREFIXES_COMMUNS`). `budget.ts` : `RE_COMMUNS = "^(9[0-4])?20[0-9]*$"`, branche `"20"` dans `fonctionNormalisee` et `fonctionSql`, après `RE_ECOLES`. Commentaire de tête mis à jour (20 n'est plus « hors des écoles » pour la collecte, mais il reste hors de `budget_postes`).

- [ ] **Step 4 : Run the whole budget test suite**

Run : `bun test tests/ods.test.ts tests/budget.test.ts tests/budget-eleves.test.ts tests/corrections.test.ts`
Expected : PASS, totaux de `budget_postes` inchangés.

- [ ] **Step 5 : Commit**

```bash
git add pipeline/src/sources.ts pipeline/src/budget.ts tests/ods.test.ts tests/budget.test.ts
git commit -m "feat(contributions): collecte des comptes 6558, 74741, 74748 en fonctions 20x"
```

### Task 2 : Table `budget_contributions`

**Files :**
- Modify : `pipeline/src/budget.ts` (`sqlBudget`)
- Modify : `tests/fixtures/budget_2024.csv`
- Test : `tests/budget.test.ts`

**Interfaces :**
- Consumes : `budget_lignes` (tâche 1).
- Produces : table `budget_contributions (exercice integer, collectivite varchar, verse double, recu double)`. Une ligne par commune et par exercice où la commune a au moins une ligne en fonction `21` ou `20`. `verse` = somme du 6558 ; `recu` = opposé de la somme des 74741 et 74748 ; `null` s'il n'y a aucune ligne de ces comptes. `paris` devient `com-75056`.

- [ ] **Step 1 : Add fixture lines** (exercice 2024, à la fin de `budget_2024.csv`)

```
2024-01-01,21440109400010,214401094,NANTES,Commune,044,052,1,M57,201,6558,20000,0,0,0,109
2024-01-01,21440109400010,214401094,NANTES,Commune,044,052,1,M57,212,74748,0,40000,0,0,109
2024-01-01,21440109400010,214401094,NANTES,Commune,044,052,1,M57,020,6558,777777,0,0,0,109
2024-01-01,75000000100,217500000,VILLE DE PARIS,PARIS,075,011,1,M57,93213,6558,500000,0,0,0,
```
La fixture n'est pas filtrée par `FILTRE_BUDGET` : la ligne `020` vérifie que la normalisation l'écarte. Nantes garde son 6558 de 300 000 en `212`.

- [ ] **Step 2 : Write the failing tests**

```ts
describe("budget_contributions", () => {
  const ligne = async (collectivite: string, exercice: number) => {
    const db = await dbTest();
    return (await db.sql<{ verse: number | null; recu: number | null }>(
      "select verse, recu from budget_contributions where collectivite = ? and exercice = ?", [collectivite, exercice]))[0];
  };
  test("Nantes 2024 : 6558 en 212 et 201, 74748 reçu ; 6558 en 020 ignoré", async () => {
    expect(await ligne("com-44109", 2024)).toEqual({ verse: 320_000, recu: 40_000 });
  });
  test("Nantes 2023 : présente, sans ces comptes", async () => {
    expect(await ligne("com-44109", 2023)).toEqual({ verse: null, recu: null });
  });
  test("Paris : 93213 rattaché à la commune 75056, collèges (93221) exclus", async () => {
    expect(await ligne("com-75056", 2024)).toEqual({ verse: 500_000, recu: null });
    expect(await ligne("paris", 2024)).toBeUndefined();
  });
  test("syndicats et départements : aucune ligne", async () => {
    const db = await dbTest();
    expect(await db.sql("select 1 from budget_contributions where collectivite not like 'com-%'")).toEqual([]);
  });
});
```
Vérifier aussi que les tests existants de `budget_postes` sur Nantes 2024 passent toujours : le 6558 en `201` ne doit pas entrer dans le fonctionnement des écoles publiques.

- [ ] **Step 3 : Run to verify failure**

Run : `bun test tests/budget.test.ts`
Expected : FAIL, table `budget_contributions` inexistante.

- [ ] **Step 4 : Implement** la table dans `sqlBudget`

Elle se construit à partir de `budget_lignes`, avec `where fonction in ('21', '20') and (collectivite like 'com-%' or collectivite = 'paris')`, en groupant par exercice et par commune. On utilise `sum(montant) filter (where compte = '6558')` et `-sum(montant) filter (where compte in ('74741', '74748'))`.

- [ ] **Step 5 : Run tests**

Run : `bun test tests/budget.test.ts tests/budget-eleves.test.ts tests/corrections.test.ts`
Expected : PASS.

- [ ] **Step 6 : Commit**

```bash
git add pipeline/src/budget.ts tests/fixtures/budget_2024.csv tests/budget.test.ts
git commit -m "feat(contributions): table budget_contributions par commune et exercice"
```

### Task 3 : Contributions dans les données des pages commune

**Files :**
- Modify : `shared/src/donnees.ts` (types, `BudgetTerritoire` vers la ligne 512)
- Modify : `pipeline/src/budget-eleves.ts` (`calculerBudgets`, interface `Budgets`)
- Modify : `pipeline/src/territoires.ts` (`budgetCommune`, vers la ligne 724)
- Test : `tests/budget-eleves.test.ts`, `tests/territoires.test.ts`

**Interfaces :**
- Consumes : table `budget_contributions` (tâche 2).
- Produces :
```ts
export interface ExerciceContributions {
  exercice: number;
  /** publie : la commune a des lignes 21x ou 20x ; non_publie : aucune ; fusionnee : commune fusionnée après l'exercice. */
  statut: "publie" | "non_publie" | "fusionnee";
  verse: number | null; // null : aucune ligne 6558 (ou statut autre que publie)
  recu: number | null;
}
export interface ContributionsCommune {
  exercices: ExerciceContributions[]; // mêmes exercices que le budget, croissants
  /** Aucune école privée sous contrat de la commune ouverte à un moment depuis le 1er janvier 2020. */
  sansEcolePrivee: boolean;
}
// BudgetTerritoire : + contributions?: ContributionsCommune
// Budgets : + contributions: Map<string, ContributionsCommune> (clé = code commune d'aujourd'hui, « 75056 » pour Paris)
```

- [ ] **Step 1 : Write the failing tests** (`tests/budget-eleves.test.ts`, en créant `budget_contributions` à la main comme `budget_postes`)

- `contributions.get("44109")` : exercices 2023 `{ statut: "publie", verse: null, recu: null }` et 2024 `{ statut: "publie", verse: 320000, recu: 40000 }`.
- Commune sans ligne pour un exercice : `statut: "non_publie"`.
- Commune absente de `budget_contributions` pour tous les exercices : pas d'entrée dans la `Map`.
- Commune fusionnée après le 1er janvier 2024 (mouvement COG, comme le test existant des fusions) : 2024 `statut: "fusionnee"`, montants `null`.
- `sansEcolePrivee` :
  - `false` pour une commune avec une école `prive_sous_contrat` ouverte ;
  - `false` avec une école privée de `fermeLe: "2021-06-30"` ;
  - `true` avec une école privée de `fermeLe: "2019-07-05"` ;
  - `true` sans école privée.
  - Une école privée de `disparuLe` postérieur au 1er janvier 2020 compte comme ouverte à un moment.

Dans `tests/territoires.test.ts` (ou le test qui couvre `budgetCommune`) :
- commune avec contributions et budget : `budget.contributions` présent ;
- commune avec contributions sans ligne 21x mais avec une école publique : `collectivites: []`, `motif: "budget_communal_non_publie"`, `contributions` présent ;
- commune sans contributions : pas de clé `contributions`.

- [ ] **Step 2 : Run to verify failure**

Run : `bun test tests/budget-eleves.test.ts tests/territoires.test.ts`
Expected : FAIL.

- [ ] **Step 3 : Implement**

Dans `calculerBudgets` :
- lire `budget_contributions` (`exercice >= EXERCICE_MIN`) si la table existe ;
- clé `communeDuBudget(id.slice(4))`, en réutilisant `fusions` pour le statut ;
- `sansEcolePrivee` se calcule sur `fiches` : `estEcole(f.famille) && f.secteur === "prive_sous_contrat"`, même commune (`communeDuBudget(f.codeCommune, communeDe)`), et `(f.fermeLe ?? f.disparuLe ?? "9999") >= "2020-01-01"`.

Dans `budgetCommune` : ajouter `contributions` quand `budgets.contributions` a la commune, dans les trois branches.

- [ ] **Step 4 : Run tests**

Run : `bun test`
Expected : PASS (toute la suite : les JSON de territoire changent de forme).

- [ ] **Step 5 : Commit**

```bash
git add shared/src/donnees.ts pipeline/src/budget-eleves.ts pipeline/src/territoires.ts tests/budget-eleves.test.ts tests/territoires.test.ts
git commit -m "feat(contributions): contributions des communes dans les données des pages commune"
```

### Task 4 : Encart sur la page commune

**Files :**
- Create : `site/src/components/BlocContributions.astro`
- Create : `site/src/lib/contributions.ts`
- Modify : `site/src/components/Territoire.astro` (lignes 58-59 et 421-428)
- Modify : `shared/src/libelles.ts` (`LIBELLES_CONTRIBUTIONS`, textes exacts des contraintes globales)
- Test : `tests/site-budget.test.ts`, `tests/contributions.test.ts`

**Interfaces :**
- Consumes : `BudgetTerritoire.contributions` (tâche 3).
- Produces : `formeContributions(c: ContributionsCommune): "table" | "absence"`. Renvoie `"absence"` si aucun exercice `publie` n'a de `verse` ni de `recu` non nul, `"table"` sinon. Plus `montantContribution(v: number | null, statut): string` : un montant arrondi à l'euro avec `entier` et « € » ; un tiret pour `publie` et `null` ; l'absence habituelle (`absence("non_publie")`, ou le libellé de fusion existant du budget) pour les autres statuts.

- [ ] **Step 1 : Write the failing tests**

`tests/contributions.test.ts` (fonctions pures) : `formeContributions` vaut `"absence"` si tout est `null` ; `"table"` dès qu'un `recu` existe ; `montantContribution(null, "publie")` donne un tiret ; `montantContribution(320000, "publie")` donne `${entier(320000)} €`.

`tests/site-budget.test.ts` :
```ts
describe("page commune : contributions scolaires", () => {
  const encart = (code: string) => doc(`commune/${code}`).querySelector("section#contributions")?.textContent?.replace(/\s+/g, " ") ?? "";
  test("Nantes : versé 320 000, reçu 40 000, note, après le bloc des écoles publiques", () => {
    const t = encart("44109");
    expect(t).toContain(LC.titre);
    expect(t).toContain(entier(320_000));
    expect(t).toContain(entier(40_000));
    expect(t).toContain(LC.note);
    expect(t).not.toContain(entier(777_777));
    const ids = [...doc("commune/44109").querySelectorAll("#o-moyens-commune section[id]")].map((s) => s.id);
    expect(ids.indexOf("contributions")).toBe(ids.length - 1);
  });
  test("Paris : versé 500 000", () => expect(encart("75056")).toContain(entier(500_000)));
});
```
Si une école privée de Nantes existe dans les fixtures, vérifier l'absence de `LC.sansPrive`. Sinon, vérifier sa présence.

- [ ] **Step 2 : Run to verify failure**

Run : `bun test tests/contributions.test.ts tests/site-budget.test.ts`
Expected : FAIL.

- [ ] **Step 3 : Implement**

- `BlocContributions.astro` : `<section id="contributions">`, titre ; puis soit la table (exercices en colonnes, lignes versé et reçu), la note et la précision `sansPrive` si `sansEcolePrivee`, soit le seul paragraphe `absence`. Ligne de source : « DGFiP, balances comptables », avec un lien vers `/methode/#contributions-scolaires`. Classes CSS existantes (`card wide`, `table-wrap`, `mini-t`, `src`).
- `Territoire.astro` : `avecBudgetCommune` devient vrai aussi si `d.budget.contributions` existe. `BlocBudget` n'est rendu que si `budgetCommune || d.budget.motif`. `BlocContributions` vient après lui, dans le même panneau.

- [ ] **Step 4 : Run tests and typecheck**

Run : `bun test && bun run typecheck`
Expected : PASS.

- [ ] **Step 5 : Commit**

```bash
git add site/src/components/BlocContributions.astro site/src/lib/contributions.ts site/src/components/Territoire.astro shared/src/libelles.ts tests/contributions.test.ts tests/site-budget.test.ts
git commit -m "feat(contributions): encart des contributions scolaires sur la page commune"
```

### Task 5 : Méthode, recollecte et contrôles sur les vraies données

**Files :**
- Modify : `site/src/pages/methode.astro` (section du budget des écoles, vers les lignes 130-140)
- Modify : `docs/budget-controles.md` (section 9)
- Test : `tests/site-pages.test.ts` (méthode)

- [ ] **Step 1 : Failing test** : la page `/methode/` contient l'ancre `id="contributions-scolaires"` et les mots « 6558 », « 74748 », « 020 ».

- [ ] **Step 2 : Méthode**

Ajouter un paragraphe avec `id="contributions-scolaires"`. Il dit :
- quels comptes et quelles fonctions sont retenus ;
- que le 6558 mêle le forfait du privé et les frais de scolarité ;
- pourquoi il n'y a pas de montant par élève ;
- pourquoi la fonction 020 n'est pas reprise ;
- qu'aucune source ouverte ne sépare les deux dépenses ;
- le recoupement de Paris : forfait de 1 109 € par élève de maternelle et 954 € par élève d'élémentaire depuis novembre 2020, environ 35,8 M€ pour la rentrée 2020, contre 35,5 M€ dans les comptes.

Lancer `bun test tests/site-pages.test.ts` : PASS.

- [ ] **Step 3 : Recollecte** (longue, en arrière-plan)

Run : `OBS_DEPOT=local bun run collect`
Expected : nouvelles versions de `budget_2020` à `budget_2025`, sans rejet au journal.

- [ ] **Step 4 : Contrôles** (DuckDB sur la base produite par `bun run data`)

- Paris 2020 à 2025 : versé 35,52 / 35,35 / 34,73 / 34,49 / 34,21 / 33,91 M€, rien de reçu.
- Thouars (79329) : présente, tous les montants `null`, donc l'encart montre la phrase d'absence.
- Communes en 2025 : nombre avec un versé, total ; nombre avec un reçu, total ; décompte des communes avec contributions et sans ligne 21x (le relevé de la conception donnait 9, sans les fonctions préfixées).
- `budget_postes` : totaux des écoles par exercice identiques à ceux d'avant la recollecte.

Reporter ces chiffres dans `docs/budget-controles.md`, section 9 : « Contributions scolaires ».

- [ ] **Step 5 : Build et vérification visuelle**

Run : `bun run build`
Expected : build et garde-fous OK. Ouvrir `commune/75056`, `commune/79329` et `commune/44109` dans l'aperçu, puis faire une capture de l'onglet « Moyens de la commune ».

- [ ] **Step 6 : Commit**

```bash
git add site/src/pages/methode.astro docs/budget-controles.md tests/site-pages.test.ts
git commit -m "docs(contributions): méthode et contrôles des contributions scolaires"
```
