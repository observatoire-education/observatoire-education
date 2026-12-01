# Heures d'enseignement financées et taille des groupes : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Afficher sur les fiches du second degré et les pages département, académie, région et France les indicateurs H/E et E/S de la DEPP, par niveau de formation, avec des moyennes Σ / Σ.

**Architecture:** Deux nouvelles sources (`moyens_public`, `moyens_prive`) normalisées dans une étape SQL `10_moyens.sql` (lignes par UAI × niveau, sommes par territoire, totaux de la DEPP pour contrôle). Un module `pipeline/src/moyens.ts`, sur le modèle de `resultats.ts`, construit le bloc de chaque fiche, les tableaux de territoire et le contrôle. Deux composants Astro affichent le bloc de la fiche (onglet « Moyens ») et la section des onglets « Collèges » et « Lycées » des territoires.

**Tech Stack:** Bun + TypeScript, DuckDB (`@duckdb/node-api`), Astro, `bun test`.

**Spec:** `docs/superpowers/specs/2026-12-01-observatoire-moyens-enseignement-design.md`

## Global Constraints

- Moyennes : Σ numérateurs / Σ dénominateurs, jamais une moyenne de ratios. H/E = Σ `heures` / Σ `eleves` ; E/S = Σ `eleves_ponderes` / Σ `heures_structures`.
- Une moyenne ne compte que les UAI de `fiches_etab`, dont la ligne n'est pas « ns » et dont le dénominateur est > 0.
- Valeur vide → null, jamais 0. `ns` → null avec le statut `non_significatif`.
- Lignes dont `niveau` commence par « Total » : exclues des mesures, gardées pour le contrôle.
- Seuils du contrôle des totaux : **0,05** pour H/E, **0,5** pour E/S ; avertissement dans la sortie de `bun run data`, jamais d'échec.
- Rentrée affichée : la dernière rentrée du jeu, par secteur ; une UAI absente de cette rentrée → « non publié ».
- Décimales affichées : H/E **2**, E/S **1**.
- Aucun rang, aucune couleur sur les écarts, aucun mot « sous-doté », « sur-doté », « favorisé ».
- Libellés dans `shared/src/libelles.ts`, textes exacts :
  - titre : « Heures d'enseignement financées par l'État »
  - H/E : « Heures de cours par élève et par semaine » (sigle « H/E »)
  - E/S : « Élèves par classe ou groupe, en moyenne » (sigle « E/S »)
  - absences : « non significatif », « non publié »
  - note : « Un petit établissement et les formations professionnelles ont mécaniquement plus d'heures par élève. Les cours en demi-groupe font baisser le nombre d'élèves par groupe sans changer le nombre d'élèves par classe. »
  - différence : « « Élèves par ETP enseignant » (onglet Enseignants) compte des personnes ; ce tableau compte des heures de cours financées. »
  - niveaux : Collège · SEGPA · Lycée général et technologique · Lycée professionnel · Prépa seconde · BTS (STS) · Classes prépa (CPGE) · EREA
- Ordre des niveaux, partout : `college`, `segpa`, `lgt`, `lp`, `prepa_seconde`, `sts`, `cpge`, `erea`.
- Ni fiche A4, ni synthèse de la fiche, ni page commune.

## Review Focus

1. **Établissement présent dans une rentrée ancienne mais absent de la dernière** : la fiche doit dire « non publié » pour la dernière rentrée, pas afficher l'ancienne valeur sans le dire. Testé en tâche 2 (`0350002B`).
2. **Dénominateur nul ou valeur vide (pas « ns »)** : pas de division par zéro, l'UAI sort de la moyenne et la fiche affiche « non publié ». Testé en tâche 2 (`0350003C`).
3. **Niveau inattendu pour une famille** (un lycée pro avec une ligne « Collège », vu dans les vraies données) : le groupe s'affiche, comparé à la moyenne `college`. Testé en tâche 4 (`0440006F`).
4. **Libellé de niveau inconnu** (la DEPP ajoute « ULIS » demain) : `bun run data` échoue avec un message qui nomme le libellé, au lieu de l'ignorer. Testé en tâche 1.
5. **Établissement privé** : ses comparaisons privées s'affichent, et son bloc cite `moyens_prive`, pas `moyens_public`. Testé en tâche 4 (`0440002B`).

---

### Task 1: Sources, jeu d'essai et normalisation

**Files:**
- Modify: `shared/src/types.ts` (union `SourceId`, et `SourceCollectee` si elle est distincte ; nouveau type `NiveauFormation`)
- Modify: `pipeline/src/sources.ts` (deux entrées dans `SOURCES`)
- Create: `pipeline/sql/10_moyens.sql` (première partie : `moyens_lignes`, `moyens`, `moyens_totaux_depp`)
- Modify: `pipeline/src/db.ts` (`ETAPES` : `"10_moyens.sql"` juste après `"06_resultats.sql"`)
- Create: `tests/fixtures/moyens_public.csv`, `tests/fixtures/moyens_prive.csv`
- Test: `tests/moyens.test.ts`

**Interfaces:**
- Produces:
  - `type NiveauFormation = "college" | "segpa" | "lgt" | "lp" | "prepa_seconde" | "sts" | "cpge" | "erea"` dans `shared/src/types.ts`
  - `SourceId` gagne `"moyens_public" | "moyens_prive"`
  - Table `moyens_lignes(source, secteur, rentree INTEGER, uai, dep_libelle, niveau NiveauFormation, heures, eleves, eleves_ponderes, heures_structures, h_e DOUBLE, e_s DOUBLE, statut_h_e, statut_e_s)` : toutes les lignes d'établissement des deux jeux, fiche ou non. `statut_*` ∈ `'ok' | 'non_significatif' | 'non_publie'`.
  - Table `moyens` : les lignes de `moyens_lignes` dont l'UAI est dans `fiches_etab`.
  - Table `moyens_totaux_depp(secteur, rentree, dep_libelle, h_e, e_s)` : les lignes « Total Département … » (`dep_libelle` = le texte après « Total Département »).

- [ ] **Step 1: Écrire les deux fixtures**

En-tête des deux fichiers (colonnes du jeu réel) :
`annee,periode_observation,uai,nom_etablissement,academie,code_departement,libelle_departement,niveau,numerateur_h_e_nb_heures_enseignement_hebdo_devant_eleves,denominateur_h_e_somme_eleves_en_division,h_e,numerateur_e_s_nb_eleves_structure_pondere_nb_heures_enseignement_structure,denominateur_e_s_nb_heures_enseignement_hebdo_devant_eleves,e_s`

`moyens_public.csv` (uai, niveau, annee → heures, eleves, h_e, eleves_ponderes, heures_structures, e_s) ; département LOIRE-ATLANTIQUE / 044 pour les 044, ILLE-ET-VILAINE / 035 pour les 035 :

| uai | niveau | annee | num H/E | den H/E | h_e | num E/S | den E/S | e_s |
|---|---|---|---|---|---|---|---|---|
| 0440001A | Collège | 2025-01-01 | 600 | 500 | 1.2 | 12000 | 600 | 20 |
| 0440001A | Segpa | 2025-01-01 | 130 | 60 | 2.17 | 1560 | 130 | 12 |
| 0440001A | Collège | 2024-01-01 | 590 | 495 | 1.19 | 11800 | 590 | 20 |
| 0440005E | Collège | 2025-01-01 | 300 | 200 | 1.5 | 7200 | 300 | 24 |
| 0440003C | Lycée général et technologique | 2025-01-01 | 1300 | 1000 | 1.3 | 33800 | 1300 | 26 |
| 0440103C | Lycée général et technologique | 2025-01-01 | 400 | 300 | 1.33 | 10000 | 400 | 25 |
| 0440103C | Lycée professionnel | 2025-01-01 | 500 | 250 | 2 | 8000 | 500 | 16 |
| 0440103C | STS | 2025-01-01 | 200 | 100 | 2 | 4000 | 200 | 20 |
| 0440006F | Lycée professionnel | 2025-01-01 | | | ns | | | ns |
| 0440006F | Collège | 2025-01-01 | 90 | 60 | 1.5 | 1800 | 90 | 20 |
| 0440200E | Établissement régional d'enseignement adapté | 2025-01-01 | 150 | 50 | 3 | 1500 | 150 | 10 |
| 0449999X | Collège | 2025-01-01 | 100 | 100 | 1 | 2500 | 100 | 25 |
| 0350001A | Collège | 2025-01-01 | 400 | 400 | 1 | 10400 | 400 | 26 |
| 0350002B | Collège | 2024-01-01 | 400 | 380 | 1.05 | 10000 | 400 | 25 |
| 0350003C | Collège | 2025-01-01 | 0 | 0 | | 0 | 0 | |
| Total Département LOIRE-ATLANTIQUE (dans toutes les colonnes de texte) | Total Département LOIRE-ATLANTIQUE | 2025-01-01 | 3770 | 2620 | 1.44 | 82360 | 3770 | 21.85 |

`moyens_prive.csv` :

| uai | niveau | annee | num H/E | den H/E | h_e | num E/S | den E/S | e_s |
|---|---|---|---|---|---|---|---|---|
| 0440002B | Collège | 2025-01-01 | 400 | 350 | 1.14 | 9600 | 400 | 24 |
| 0440007G | Collège | 2025-01-01 | 200 | 150 | 1.33 | 5000 | 200 | 25 |
| Total Département LOIRE-ATLANTIQUE | (idem) | 2025-01-01 | 600 | 500 | 1.2 | 14600 | 600 | 24.33 |

Le total public 2025 de Loire-Atlantique additionne toutes ses lignes non « ns », `0449999X` compris : la DEPP compte aussi les établissements sans fiche.

- [ ] **Step 2: Écrire les tests de normalisation qui échouent**

Dans `tests/moyens.test.ts` (modèle : `tests/resultats.test.ts`, `dbTest()` de `tests/aide.ts`) :

```ts
describe("normalisation des moyens", () => {
  test("ligne d'établissement lue et codée", async () => {
    expect(await un("select * from moyens where uai = '0440001A' and niveau = 'segpa' and rentree = 2025")).toMatchObject({
      source: "moyens_public", secteur: "public", heures: 130, eleves: 60, h_e: 2.17, eleves_ponderes: 1560,
      heures_structures: 130, e_s: 12, statut_h_e: "ok", statut_e_s: "ok",
    });
  });
  test("ns : null et non significatif", async () => {
    expect(await un("select heures, h_e, e_s, statut_h_e, statut_e_s from moyens where uai = '0440006F' and niveau = 'lp'")).toEqual({
      heures: null, h_e: null, e_s: null, statut_h_e: "non_significatif", statut_e_s: "non_significatif",
    });
  });
  test("valeur vide : null et non publié, jamais 0", async () => {
    expect(await un("select h_e, statut_h_e from moyens where uai = '0350003C'")).toEqual({ h_e: null, statut_h_e: "non_publie" });
  });
  test("lignes Total exclues des mesures, gardées pour le contrôle", async () => {
    expect(await un("select count(*)::int as n from moyens_lignes where uai like 'Total%'")).toEqual({ n: 0 });
    expect(await (await dbTest()).sql("select secteur, rentree, dep_libelle, h_e, e_s from moyens_totaux_depp order by secteur")).toEqual([
      { secteur: "prive_sous_contrat", rentree: 2025, dep_libelle: "LOIRE-ATLANTIQUE", h_e: 1.2, e_s: 24.33 },
      { secteur: "public", rentree: 2025, dep_libelle: "LOIRE-ATLANTIQUE", h_e: 1.44, e_s: 21.85 },
    ]);
  });
  test("UAI sans fiche : dans moyens_lignes, pas dans moyens", async () => {
    expect(await un("select count(*)::int as n from moyens where uai = '0449999X'")).toEqual({ n: 0 });
    expect(await un("select count(*)::int as n from moyens_lignes where uai = '0449999X'")).toEqual({ n: 1 });
  });
  test("libellé de niveau inconnu : échec qui le nomme", async () => {
    // Ouvre une base sur les fixtures dont moyens_prive porte une ligne de niveau « ULIS » (CSV temporaire écrit par le test).
    await expect(ouvrirAvecNiveau("ULIS")).rejects.toThrow(/niveau de formation inconnu : ULIS/);
  });
});
```

`un` est l'aide locale de `tests/resultats.test.ts`, à recopier. `ouvrirAvecNiveau(libelle: string): Promise<Db>` est une aide locale au fichier : elle copie les chemins de `cheminsFixtures`, réécrit `moyens_prive.parquet` avec une ligne de plus (`niveau = libelle`), puis appelle `ouvrir()` de `pipeline/src/db.ts`.

- [ ] **Step 3: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/moyens.test.ts`
Expected: FAIL. Une erreur de fixture absente ou de table `moyens` inconnue.

- [ ] **Step 4: Déclarer les sources et écrire `10_moyens.sql`**

Dans `pipeline/src/sources.ts`, avec `source()` :
- `moyens_public` : `fr-en-moyens_enseignants_2d_public`, titre « Indicateurs d'encadrement H/E et E/S à la rentrée dans le secteur public » ;
- `moyens_prive` : `fr-en-moyens_enseignants_2d_prive`, titre « Indicateurs d'encadrement H/E et E/S à la rentrée dans le secteur privé sous contrat » ;
- `colonnesRequises` : `annee, uai, niveau`, les quatre colonnes numérateur et dénominateur, `h_e, e_s` ;
- `millesime` : `{ colonne: "annee", cles: ["uai", "niveau"] }`.

Dans `10_moyens.sql` :
- lecture de `src_moyens_public` et `src_moyens_prive` ;
- `rentree = year(try_cast(annee as date))` ;
- conversion avec la macro SQL `nombre` ;
- statut : `'non_significatif'` si `lower(trim(h_e)) = 'ns'` (même chose pour `e_s`), sinon `'non_publie'` si la valeur convertie est nulle, sinon `'ok'` ;
- correspondance des libellés : `Collège→college`, `Segpa→segpa`, `Lycée général et technologique→lgt`, `Lycée professionnel→lp`, `Prépa seconde→prepa_seconde`, `STS→sts`, `CPGE→cpge`, `Établissement régional d'enseignement adapté→erea` ;
- un libellé hors de cette liste et ne commençant pas par « Total » appelle `error('niveau de formation inconnu : ' || niveau)` ;
- `upper(trim(uai))` ;
- `dep_libelle` = `libelle_departement` pour les lignes d'établissement, `trim(replace(niveau, 'Total Département', ''))` pour les totaux ; les lignes « Total Académie » sont ignorées.

- [ ] **Step 5: Lancer les tests et vérifier qu'ils passent**

Run: `bun test tests/moyens.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 6: Lancer toute la suite**

Run: `bun test && bun run typecheck`
Expected: PASS. Un test qui compte les sources ou les étapes peut casser : mettre à jour sa valeur attendue, pas le code.

- [ ] **Step 7: Commit**

```bash
git add shared/src/types.ts pipeline/src/sources.ts pipeline/src/db.ts pipeline/sql/10_moyens.sql tests/fixtures/moyens_public.csv tests/fixtures/moyens_prive.csv tests/moyens.test.ts
git commit -m "feat(moyens): collecte et normalisation des indicateurs H/E et E/S de la DEPP"
```

---

### Task 2: Moyennes Σ / Σ et bloc de chaque fiche

**Files:**
- Modify: `pipeline/sql/10_moyens.sql` (table `sommes_moyens`)
- Modify: `shared/src/types.ts` (types du bloc)
- Create: `pipeline/src/moyens.ts`
- Test: `tests/moyens.test.ts`

**Interfaces:**
- Consumes: table `moyens` (tâche 1), `fiches_etab(uai, famille, secteur, dep, aca)`.
- Produces :
  - Table `sommes_moyens(niveau_formation, secteur, niveau, territoire, rentree, heures, eleves, eleves_ponderes, heures_structures, n_h_e, n_e_s)`, avec `niveau` ∈ `departement | academie | france`, `territoire` = code département, code académie ou `'FR'`. Les sommes H/E ne prennent que les lignes `statut_h_e = 'ok'` avec `eleves > 0` ; les sommes E/S, `statut_e_s = 'ok'` avec `heures_structures > 0`. `n_h_e` et `n_e_s` comptent les établissements retenus dans chacune.
  - Dans `shared/src/types.ts` :
    ```ts
    export type CodeMoyens = "h_e" | "e_s";
    export type StatutMoyens = "ok" | "non_significatif" | "non_publie";
    export interface ReferenceMoyens { niveau: Niveau; public: number | null; prive: number | null; n: { public: number; prive: number } }
    export interface ValeurMoyens { code: CodeMoyens; valeur: number | null; statut: StatutMoyens; comparaisons: ReferenceMoyens[] }
    export interface MoyensNiveau { niveau: NiveauFormation; valeurs: ValeurMoyens[] } // valeurs : h_e puis e_s
    export interface MoyensEnseignement { source: SourceId; rentree: number; niveaux: MoyensNiveau[] }
    ```
  - `export const NIVEAUX_FORMATION: NiveauFormation[]` (ordre des Global Constraints) dans `pipeline/src/moyens.ts`.
  - `export async function calculerMoyens(db: Db): Promise<Map<string, MoyensEnseignement | null>>` : une entrée par UAI du second degré de `fiches_etab`. `null` si l'UAI n'a aucune ligne dans la dernière rentrée de la source de son secteur. Les comparaisons portent sur `departement`, `academie`, `france`, dans cet ordre.

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
describe("moyennes Σ / Σ", () => {
  test("département, collège public : Σ heures / Σ élèves, sans l'UAI sans fiche ni la ligne vide", async () => {
    const r = await un("select * from sommes_moyens where niveau_formation = 'college' and secteur = 'public' and niveau = 'departement' and territoire = '44' and rentree = 2025");
    expect(r).toMatchObject({ heures: 990, eleves: 760, n_h_e: 3 }); // 0440001A, 0440005E, 0440006F
  });
  test("France, collège public", async () => {
    const r = await un("select heures, eleves, n_h_e from sommes_moyens where niveau_formation = 'college' and secteur = 'public' and niveau = 'france' and rentree = 2025");
    expect(r).toEqual({ heures: 1390, eleves: 1160, n_h_e: 4 }); // + 0350001A ; 0350003C (dénominateur 0) exclu
  });
  test("ns exclu : lycée pro du département = le seul 0440103C", async () => {
    expect(await un("select heures, eleves, n_h_e from sommes_moyens where niveau_formation = 'lp' and niveau = 'departement' and territoire = '44' and rentree = 2025"))
      .toEqual({ heures: 500, eleves: 250, n_h_e: 1 });
  });
});

describe("bloc de la fiche", () => {
  test("collège avec SEGPA : deux niveaux, dans l'ordre", async () => {
    const m = (await calculerMoyens(await dbTest())).get("0440001A")!;
    expect(m.source).toBe("moyens_public");
    expect(m.rentree).toBe(2025);
    expect(m.niveaux.map((n) => n.niveau)).toEqual(["college", "segpa"]);
    const he = m.niveaux[0]!.valeurs[0]!;
    expect(he).toMatchObject({ code: "h_e", valeur: 1.2, statut: "ok" });
    const dep = he.comparaisons.find((c) => c.niveau === "departement")!;
    expect(dep.public).toBeCloseTo(990 / 760, 10);
    expect(dep.n).toEqual({ public: 3, prive: 2 });
    expect(dep.prive).toBeCloseTo(600 / 500, 10);
  });
  test("E/S : Σ élèves pondérés / Σ heures de structure", async () => {
    const es = (await calculerMoyens(await dbTest())).get("0440001A")!.niveaux[0]!.valeurs[1]!;
    expect(es.comparaisons.find((c) => c.niveau === "departement")!.public).toBeCloseTo((12000 + 7200 + 1800) / (600 + 300 + 90), 10);
  });
  test("LPO : lgt, lp, sts", async () => {
    expect((await calculerMoyens(await dbTest())).get("0440103C")!.niveaux.map((n) => n.niveau)).toEqual(["lgt", "lp", "sts"]);
  });
  test("privé : source moyens_prive", async () => {
    expect((await calculerMoyens(await dbTest())).get("0440002B")!.source).toBe("moyens_prive");
  });
  test("absent de la dernière rentrée : null, même avec une rentrée plus ancienne", async () => {
    expect((await calculerMoyens(await dbTest())).get("0350002B")).toBeNull();
  });
  test("dénominateur nul : valeur non publiée", async () => {
    expect((await calculerMoyens(await dbTest())).get("0350003C")!.niveaux[0]!.valeurs[0]).toMatchObject({ valeur: null, statut: "non_publie" });
  });
  test("école : pas d'entrée", async () => {
    expect((await calculerMoyens(await dbTest())).has("0440104D")).toBe(false);
  });
});
```

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/moyens.test.ts`
Expected: FAIL (`sommes_moyens` inconnue, `calculerMoyens` absente).

- [ ] **Step 3: Écrire `sommes_moyens` dans `10_moyens.sql`, les types et `calculerMoyens` dans `pipeline/src/moyens.ts`**

Le département et l'académie viennent de `fiches_etab`, joint sur l'UAI. La moyenne d'une comparaison vaut `heures / eleves` (ou `eleves_ponderes / heures_structures`), et `null` quand le compte vaut 0. La dernière rentrée se calcule par source : `max(rentree)` de `moyens_lignes` pour cette source.

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `bun test tests/moyens.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pipeline/sql/10_moyens.sql shared/src/types.ts pipeline/src/moyens.ts tests/moyens.test.ts
git commit -m "feat(moyens): moyennes Σ / Σ par niveau de formation et bloc de chaque fiche"
```

---

### Task 3: Contrôle par les totaux de la DEPP

**Files:**
- Modify: `pipeline/sql/10_moyens.sql` (table `moyens_totaux_calcules`)
- Modify: `pipeline/src/moyens.ts`
- Modify: `pipeline/src/cli.ts` (commande `data`, après la ligne « résultats ignorés »)
- Test: `tests/moyens.test.ts`

**Interfaces:**
- Consumes: `moyens_lignes`, `moyens_totaux_depp` (tâche 1).
- Produces :
  - Table `moyens_totaux_calcules(secteur, rentree, dep_libelle, h_e, e_s)` : Σ / Σ sur **toutes** les lignes de `moyens_lignes` (UAI sans fiche comprises), tous niveaux, mêmes exclusions que `sommes_moyens`.
  - `export const SEUILS_CONTROLE: Record<CodeMoyens, number> = { h_e: 0.05, e_s: 0.5 }`
  - `export interface EcartTotal { secteur: Secteur; rentree: number; departement: string; code: CodeMoyens; publie: number; calcule: number }`
  - `export function ecartsTotaux(publies: TotalMoyens[], calcules: TotalMoyens[], seuils = SEUILS_CONTROLE): EcartTotal[]`, avec `TotalMoyens = { secteur: Secteur; rentree: number; dep_libelle: string; h_e: number | null; e_s: number | null }`. Fonction pure. Un total sans calcul correspondant, ou l'inverse, est ignoré.
  - `export async function controlerTotaux(db: Db): Promise<EcartTotal[]>` : lit les deux tables et appelle `ecartsTotaux`.

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
describe("contrôle des totaux", () => {
  const t = (h_e: number, e_s: number) => ({ secteur: "public" as const, rentree: 2025, dep_libelle: "LOIRE-ATLANTIQUE", h_e, e_s });
  test("fixtures : aucun écart", async () => {
    expect(await controlerTotaux(await dbTest())).toEqual([]);
  });
  test("écart au-delà du seuil H/E signalé", () => {
    expect(ecartsTotaux([t(1.5, 21.85)], [t(1.44, 21.85)])).toEqual([
      { secteur: "public", rentree: 2025, departement: "LOIRE-ATLANTIQUE", code: "h_e", publie: 1.5, calcule: 1.44 },
    ]);
  });
  test("écart sous le seuil : rien", () => {
    expect(ecartsTotaux([t(1.47, 22.3)], [t(1.44, 21.85)])).toEqual([]);
  });
});
```

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/moyens.test.ts -t "contrôle"`
Expected: FAIL (`controlerTotaux` absente).

- [ ] **Step 3: Écrire `moyens_totaux_calcules`, `ecartsTotaux` et `controlerTotaux`, et brancher l'affichage dans `cli.ts`**

Sortie dans la commande `data` :
- s'il n'y a aucun écart : `  contrôle des moyens (totaux DEPP) : aucun écart` ;
- sinon : `  contrôle des moyens (totaux DEPP) : {n} écart(s)`, puis une ligne par écart : `    {secteur} {rentree} {departement} {code} publié {publie} calculé {calcule}`.

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `bun test tests/moyens.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pipeline/sql/10_moyens.sql pipeline/src/moyens.ts pipeline/src/cli.ts tests/moyens.test.ts
git commit -m "feat(moyens): contrôle des moyennes par les totaux départementaux de la DEPP"
```

---

### Task 4: Bloc de la fiche, onglet « Moyens »

**Files:**
- Modify: `shared/src/types.ts` (`Fiche.moyensEnseignement?: MoyensEnseignement | null`)
- Modify: `pipeline/src/fiches.ts` (`assemblerFiches`, `sourcesUtilisees`, `millesimesAffiches`)
- Modify: `shared/src/libelles.ts` (`LIBELLES_MOYENS`)
- Create: `site/src/lib/moyens.ts`
- Create: `site/src/components/BlocMoyensEnseignement.astro`
- Modify: `site/src/components/FicheSecondDegre.astro` (onglet `o-moyens`, avant la section `#moyens`)
- Test: `tests/site-moyens.test.ts`, `tests/fiches.test.ts`

**Interfaces:**
- Consumes: `calculerMoyens` (tâche 2).
- Produces :
  - Champ `moyensEnseignement` présent (éventuellement `null`) sur chaque fiche du second degré, absent sur une école.
  - `LIBELLES_MOYENS` : `{ titre, codes: Record<CodeMoyens, string>, sigles: Record<CodeMoyens, string>, niveaux: Record<NiveauFormation, string>, nonSignificatif, nonPublie, note, difference }` (textes des Global Constraints).
  - Dans `site/src/lib/moyens.ts` :
    - `export const DECIMALES_MOYENS: Record<CodeMoyens, number> = { h_e: 2, e_s: 1 }` ;
    - `export function valeurMoyens(v: ValeurMoyens): string` : la valeur formatée, ou l'absence selon le statut ;
    - `export function celluleMoyens(v: ValeurMoyens, ref: number | null): string` : `ecart()` de `shared/src/format.ts` quand les deux valeurs existent ; « (moyenne) » quand la valeur manque ; « non disponible » quand la référence manque (même logique que `comparaison()` dans `site/src/lib/affichage.ts`).
  - Section `<section id="heures">` : `<h2>` = titre ; un tableau avec un groupe par niveau (ligne de titre = libellé du niveau, puis une ligne par code) ; colonnes « Établ. », puis les quatre colonnes de `COLONNES` de `FicheSecondDegre.astro` ; puis la note, la phrase de différence et `<LigneSource>` de la source du bloc avec le complément « moyennes Σ / Σ sur les établissements du même niveau ». Bloc `null` : `<Absence>` « non publié » et la ligne de source de la source du secteur.

- [ ] **Step 1: Écrire les tests qui échouent**

Dans `tests/site-moyens.test.ts` (modèle : `tests/site-resultats.test.ts`, `siteTest()`, `doc()`) :

```ts
const heures = (uai: string) => norm(doc(`etablissement/${uai}/index.html`).querySelector("#heures")?.textContent?.replace(/\s+/g, " ") ?? "");

describe("fiche : heures d'enseignement", () => {
  test("format", () => {
    const v = (valeur: number | null, statut: StatutMoyens = "ok") => ({ code: "h_e" as const, valeur, statut, comparaisons: [] });
    expect(celluleMoyens(v(1.2), 990 / 760)).toBe(ecart(1.2, 990 / 760, 2)); // ecart() de shared/src/format.ts
    expect(celluleMoyens(v(1.2), 990 / 760)).toContain("(1,30)");
    expect(celluleMoyens(v(null, "non_significatif"), 1.3)).toBe("(1,30)");
    expect(valeurMoyens(v(null, "non_significatif"))).toBe("non significatif");
  });
  test("collège avec SEGPA : deux groupes, dans l'onglet Moyens, avant le budget", () => {
    const t = heures("0440001A");
    expect(t).toContain("Heures d'enseignement financées par l'État");
    expect(t.indexOf("Collège")).toBeLessThan(t.indexOf("SEGPA"));
    expect(t).toContain("Heures de cours par élève et par semaine");
    expect(t).toContain("1,20");
    const d = doc("etablissement/0440001A/index.html");
    expect(d.querySelector("#o-moyens #heures")).not.toBeNull();
    expect(d.querySelector("#o-moyens")!.innerHTML.indexOf('id="heures"')).toBeLessThan(d.querySelector("#o-moyens")!.innerHTML.indexOf('id="moyens"'));
  });
  test("LPO : trois niveaux", () => {
    const t = heures("0440103C");
    for (const n of ["Lycée général et technologique", "Lycée professionnel", "BTS (STS)"]) expect(t).toContain(n);
  });
  test("lycée pro avec une ligne Collège : le groupe s'affiche, la voie pro dit non significatif", () => {
    const t = heures("0440006F");
    expect(t).toContain("Collège");
    expect(t).toContain("non significatif");
  });
  test("privé : source du privé", () => {
    expect(heures("0440002B")).toContain("secteur privé sous contrat");
  });
  test("absent de la dernière rentrée : non publié", () => {
    expect(heures("0350002B")).toContain("non publié");
  });
  test("poids : la section d'un LPO pèse moins de 2 Ko", () => {
    expect(doc("etablissement/0440103C/index.html").querySelector("#heures")!.outerHTML.length).toBeLessThan(2048);
  });
  test("pas de mot de jugement", () => {
    for (const uai of ["0440001A", "0440103C"]) expect(heures(uai)).not.toMatch(/sous-doté|sur-doté|favoris/i);
  });
});
```

Dans `tests/fiches.test.ts`, ajouter :
- la fiche `0440001A` cite `moyens_public` dans `sources`, avec `rentree: 2025` ;
- `millesimesAffiches` de cette fiche contient `moyens_public → {2025}` ;
- une fiche d'école n'a pas de clé `moyensEnseignement`.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/site-moyens.test.ts tests/fiches.test.ts`
Expected: FAIL (section `#heures` absente, `celluleMoyens` absente).

- [ ] **Step 3: Brancher `calculerMoyens` dans `assemblerFiches`**

- Dans l'objet `secondDegre` de `fiche()` : `moyensEnseignement: moyens.get(uai) ?? null`.
- `sourcesUtilisees` reçoit l'option `moyens?: MoyensEnseignement | null`. Elle note `(source, rentree)` du bloc ; pour un bloc `null`, elle ne note rien. Passer l'option aux **deux** appels (la construction de la fiche, puis la boucle « Sources connues seulement maintenant »).
- `millesimesAffiches` note `(f.moyensEnseignement.source, f.moyensEnseignement.rentree)`.

- [ ] **Step 4: Écrire `LIBELLES_MOYENS`, `site/src/lib/moyens.ts` et `BlocMoyensEnseignement.astro`, puis l'insérer dans `FicheSecondDegre.astro`**

- [ ] **Step 5: Lancer les tests et vérifier qu'ils passent**

Run: `bun test tests/site-moyens.test.ts tests/fiches.test.ts`
Expected: PASS.

- [ ] **Step 6: Lancer toute la suite**

Run: `bun test && bun run typecheck`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add shared/src/types.ts shared/src/libelles.ts pipeline/src/fiches.ts site/src/lib/moyens.ts site/src/components/BlocMoyensEnseignement.astro site/src/components/FicheSecondDegre.astro tests/site-moyens.test.ts tests/fiches.test.ts
git commit -m "feat(moyens): heures d'enseignement financées sur la fiche, onglet Moyens"
```

---

### Task 5: Pages département, académie, région et France

**Files:**
- Modify: `shared/src/donnees.ts` (`DonneesTerritoire.moyensEnseignement?: MoyensTerritoire`)
- Modify: `pipeline/src/moyens.ts`
- Modify: `pipeline/src/territoires.ts` (`exporterTerritoires` : départements, académies, régions, France ; pas les communes)
- Create: `site/src/components/BlocMoyensTerritoire.astro`
- Modify: `site/src/components/Territoire.astro` (fin des panneaux `o-colleges` et `o-lycees`)
- Test: `tests/moyens.test.ts`, `tests/site-moyens.test.ts`

**Interfaces:**
- Consumes: `sommes_moyens` (tâche 2), `REGIONS` de `@obs/shared/collectivites`.
- Produces :
  - Dans `shared/src/donnees.ts` :
    ```ts
    export interface LigneMoyensTerritoire {
      niveau: NiveauFormation; code: CodeMoyens;
      public: number | null; prive: number | null; n: { public: number; prive: number };
      /** Référence France ; absente sur la page France. */
      france?: { public: number | null; prive: number | null };
    }
    export interface MoyensTerritoire { rentree: number; lignes: LigneMoyensTerritoire[] }
    ```
  - `export async function moyensTerritoire(db: Db): Promise<(niveau: "departement" | "academie" | "region" | "france", code: string) => MoyensTerritoire | null>`. La région additionne les **sommes** (`heures`, `eleves`, …) de ses départements, puis divise : ce n'est pas une moyenne des moyennes départementales. La rentrée est la dernière de `sommes_moyens`. Le résultat est `null` s'il n'y a aucune ligne. Les lignes suivent l'ordre des niveaux, puis `h_e` avant `e_s`.
  - `BlocMoyensTerritoire.astro`, props `{ m: MoyensTerritoire; niveaux: NiveauFormation[]; id: string }`. Il affiche une section `<section id={id}>` avec le titre, un tableau (lignes : niveau puis code ; colonnes : Public, Privé s. c., et France public, France privé quand `france` est présent), la note et la ligne de source. Il n'affiche rien si aucune ligne ne correspond à `niveaux`.
  - Identifiants de section : `heures-colleges` (niveaux `college`, `segpa`) et `heures-lycees` (niveaux `lgt`, `lp`, `prepa_seconde`, `sts`, `cpge`, `erea`).

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
describe("moyennes de territoire", () => {
  test("département 44, collège public", async () => {
    const m = (await moyensTerritoire(await dbTest()))("departement", "44")!;
    const l = m.lignes.find((x) => x.niveau === "college" && x.code === "h_e")!;
    expect(l.public).toBeCloseTo(990 / 760, 10);
    expect(l.prive).toBeCloseTo(600 / 500, 10);
    expect(l.france!.public).toBeCloseTo(1390 / 1160, 10);
  });
  test("région Bretagne : sommes de ses départements, pas moyenne de moyennes", async () => {
    const l = (await moyensTerritoire(await dbTest()))("region", "53")!.lignes.find((x) => x.niveau === "college" && x.code === "h_e")!;
    expect(l.public).toBeCloseTo(400 / 400, 10);
  });
  test("France : pas de référence France", async () => {
    expect((await moyensTerritoire(await dbTest()))("france", "FR")!.lignes.every((l) => l.france === undefined)).toBe(true);
  });
});
```

Dans `tests/site-moyens.test.ts` :
- la page `departement/44/index.html` a `#o-colleges #heures-colleges`, qui contient « 1,30 » (H/E public collège) et « SEGPA » ;
- elle a `#o-lycees #heures-lycees`, qui contient « Lycée professionnel » ;
- la page France a `#heures-colleges` sans colonne « France public » ;
- aucune page commune n'a de `#heures-colleges`.

Les codes et les chemins des pages viennent de `tests/site-territoires.test.ts`. Vérifier le code de région de la Bretagne dans `REGIONS` (`53`) et l'adapter s'il diffère.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/moyens.test.ts tests/site-moyens.test.ts`
Expected: FAIL (`moyensTerritoire` absente, sections absentes).

- [ ] **Step 3: Écrire `moyensTerritoire`, l'exporter dans `exporterTerritoires` et l'afficher**

Dans `exporterTerritoires`, ajouter `...(m ? { moyensEnseignement: m } : {})` aux données de chaque département, académie, région et de la France. Dans `Territoire.astro`, insérer `<BlocMoyensTerritoire>` à la fin du panneau `o-colleges` (`heures-colleges`) et du panneau `o-lycees` (`heures-lycees`) quand `d.moyensEnseignement` existe. Le bloc doit apparaître une seule fois par onglet, pas à chaque famille : même procédé que `premierLycee` pour le budget des régions.

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `bun test tests/moyens.test.ts tests/site-moyens.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/src/donnees.ts pipeline/src/moyens.ts pipeline/src/territoires.ts site/src/components/BlocMoyensTerritoire.astro site/src/components/Territoire.astro tests/moyens.test.ts tests/site-moyens.test.ts
git commit -m "feat(moyens): heures d'enseignement financées sur les pages de territoire"
```

---

### Task 6: Page `/methode/` et vérification d'ensemble

**Files:**
- Modify: `site/src/pages/methode.astro`
- Modify: `README.md` (paragraphe « Sources »)
- Modify: `docs/superpowers/specs/2026-12-01-observatoire-moyens-enseignement-design.md` (statut, section « Écarts constatés à la livraison » si besoin)
- Test: `tests/site-moyens.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

```ts
test("méthode : H/E et E/S expliqués", () => {
  const t = norm(texte("methode/index.html"));
  expect(t).toContain("Heures de cours par élève et par semaine");
  expect(t).toContain("par niveau de formation");
  expect(t).toContain("non significatif");
});
```

- [ ] **Step 2: Lancer le test et vérifier qu'il échoue**

Run: `bun test tests/site-moyens.test.ts -t "méthode"`
Expected: FAIL.

- [ ] **Step 3: Écrire le paragraphe**

Il couvre :
- la définition des deux indicateurs, reprise de la notice de la DEPP ;
- la rentrée affichée ;
- le calcul Σ / Σ par niveau de formation, sur les établissements qui ont une fiche ;
- l'exclusion des valeurs « non significatif » ;
- le contrôle par les totaux départementaux de la DEPP ;
- la note sur les petits établissements.

Ajouter aussi les deux jeux à la liste des sources du README.

- [ ] **Step 4: Lancer toute la suite et le typecheck**

Run: `bun test && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Essai sur les vraies données**

Run: `OBS_DEPOT=local bun run collect && OBS_DEPOT=local bun run build`
Expected :
- le build passe les garde-fous ;
- la sortie de `data` affiche « contrôle des moyens (totaux DEPP) » avec au plus quelques écarts, sur une centaine de départements par secteur et par rentrée ;
- la fiche d'un collège avec SEGPA de `dist/` montre deux groupes.

Noter les écarts dans la spec (section « Écarts constatés à la livraison »). Ne pas commiter `archives/` produit par l'essai local.

- [ ] **Step 6: Commit**

```bash
git add site/src/pages/methode.astro README.md docs/superpowers/specs/2026-12-01-observatoire-moyens-enseignement-design.md tests/site-moyens.test.ts
git commit -m "docs(moyens): méthode des indicateurs H/E et E/S"
```
