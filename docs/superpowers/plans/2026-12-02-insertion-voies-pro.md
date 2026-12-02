# Insertion des voies professionnelles, lycées agricoles et maisons familiales rurales : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Afficher l'insertion des sortants (Inserjeunes) sur les fiches et dans les listes territoriales. Dire « agricole » sur les fiches des lycées agricoles. Créer des fiches réduites pour les maisons familiales rurales (MFR) et les IREO à partir du répertoire RefEA.

**Architecture:**
- Trois nouvelles sources : `inserjeunes_pro`, `inserjeunes_agri` et `refea`.
- RefEA ajoute à la table `etablissements` (`01_normaliser.sql`) des lignes de la nouvelle famille `mfr`, et une colonne `tutelle` pour toutes les lignes.
- Une étape SQL `11_insertion.sql` et un module `pipeline/src/insertion.ts`, sur le modèle de `resultats.ts`, construisent le bloc Insertion de chaque fiche et le résumé des listes.
- Côté site : un composant `BlocInsertion` dans l'onglet Résultats, un gabarit `FicheMfr` sans onglets, des colonnes de plus dans `ListeEtablissements`, et une liste et un compte des MFR sur les territoires.

**Tech Stack:** Bun + TypeScript, DuckDB (`@duckdb/node-api`), Astro, `bun test`.

**Spec:** `docs/superpowers/specs/2026-12-02-observatoire-insertion-voies-pro-design.md`

## Global Constraints

- Inserjeunes ne publie que des taux. **Aucune moyenne d'insertion** n'est calculée nulle part : ni pondérée, ni médiane, ni par famille.
- Une valeur vide reste `null`, jamais 0. Un libellé `dont_apprentis_eple` inconnu fait échouer `bun run data` avec un message qui le nomme.
- Correspondance de `dont_apprentis_eple` :
  - `ensemble` → `ensemble` ;
  - `dont élèves en voie pro sco` et `dont élèves en voie pro sco agri` → `scolaires` ;
  - `dont apprentis` → `apprentis`.
- Cumul : `annee` vaut « cumul 2023-2024 ». Le libellé affiché est « 2023-2024 ». Le **millésime** (manifest, corrections) est l'année de début (2023). L'ordre des cumuls suit ce millésime.
- Cumul affiché : le dernier cumul **de la source** (`max` du millésime par source). Une UAI absente de ce cumul, mais présente dans un cumul plus ancien, est « non publiée pour ce cumul ».
- Famille `mfr` : nature RefEA `MFREO` ou `IREO`, UAI Éducation nationale absente de l'Annuaire, `uai_fin_validite` vide, département hors `98x`. Secteur `prive_sous_contrat`. Contrat `SOUS CONTRAT ETABLISSEMENT AGRICOLE`, la chaîne de l'Annuaire, déjà traduite dans `libelles.ts`.
- `tutelle = 'agriculture'` si la nature de l'Annuaire est `LYCEE ENS GENERAL TECHNO PROF AGRICOLE`, ou si le contrat est `SOUS CONTRAT ETABLISSEMENT AGRICOLE`, ou si la famille est `mfr`. Sinon, `tutelle = 'education'`. Une UAI présente dans l'Annuaire et dans RefEA garde la ligne de l'Annuaire.
- La famille `mfr` n'entre dans aucun de ces calculs :
  - les synthèses par famille des territoires (`familles()`) ;
  - les totaux du privé sous contrat ;
  - les compteurs de l'accueil ;
  - les indicateurs et leurs moyennes ;
  - le budget par élève ;
  - les moyens H/E et E/S ;
  - les voisins ;
  - les nuages et l'historique d'IPS.
- Contrôle au build : nombre d'UAI agricoles d'Inserjeunes sans fiche. Avertissement au-delà de **40**, sans échec. Sur les vraies données, on en attend environ 24.
- Aucun rang, aucune couleur sur les taux, aucun mot « bon » ou « mauvais ». Les listes restent triées par nom par défaut.
- Ni fiche A4, ni synthèse de la fiche, ni courbe d'évolution, ni détail par diplôme.
- Textes exacts (dans `shared/src/libelles.ts`, objet `LIBELLES_INSERTION`, sauf mention contraire) :
  - titre du bloc : « Insertion des sortants »
  - en-tête : « Inserjeunes, cumul {cumul} »
  - colonnes : « Poursuite d'études » · « Emploi à 6 mois » · « Valeur ajoutée » · « Emploi à 12 mois » · « Emploi à 18 mois » · « Emploi à 24 mois »
  - lignes : « Ensemble » · « Élèves (voie scolaire) » · « Apprentis »
  - phrase sur la valeur ajoutée : « Valeur ajoutée : écart entre le taux d'emploi observé et le taux attendu compte tenu du profil des sortants et du territoire. »
  - note : « Les taux portent sur tous les sortants de l'établissement, du CAP au BTS, cumulés sur deux années. Ils ne se comparent pas d'un établissement à l'autre sans tenir compte des formations proposées. »
  - absence : « non publiée pour ce cumul » ; aucune donnée : « pas de données d'insertion publiées pour cet établissement »
  - agricole (`LIBELLES.agricole`) : « Les effectifs, l'origine sociale des élèves, les enseignants et les moyens ne sont pas publiés pour l'enseignement agricole. »
  - famille (`FAMILLES`, `FAMILLES_PLURIEL`) : `mfr` → « Maison familiale rurale », « Maisons familiales rurales »
  - en-tête d'un lycée agricole : « Lycée agricole » à la place du libellé de famille
  - contrat d'une MFR : « privé sous contrat (Agriculture) »
  - publics : « Accueille : {élèves, apprentis, adultes} » ; réseau : « Réseau {UNMFREO} »
  - compte territorial : « {n} maisons familiales rurales » ; avec n = 1 : « 1 maison familiale rurale »
  - colonnes des listes : « Poursuite d'études » · « Emploi à 6 mois » · « VA emploi »
  - note de cumuls mêlés : « Cumuls différents selon la source : {cumul} (Éducation nationale), {cumul} (Agriculture). »

## Review Focus

1. **UAI absente du dernier cumul, présente dans un ancien** : la fiche dit « non publiée pour ce cumul » et n'affiche pas l'ancienne valeur. La liste laisse la case vide. Testé en tâche 3 (`0440401D`).
2. **Valeur secrète** (taux d'emploi vide, poursuite publiée) : la case dit « non publiée », jamais 0. Le tri la place en dernier. Testé en tâche 3 (`0440103C`) et en tâche 6.
3. **MFR dont le code commune est absent du COG, ou sans coordonnées** : `exporter()` refuse toute fiche sans commune. La MFR prend alors le nom de commune de RefEA tel quel. Sans coordonnées, pas de carte. Testé en tâche 2 (`0440404G`).
4. **UAI présente dans l'Annuaire et dans RefEA** : une seule fiche, celle de l'Annuaire, avec `tutelle = 'agriculture'` et sa famille d'origine (`lpo`). Testé en tâche 2 (`0440300A`).
5. **Libellé `dont_apprentis_eple` inconnu** : échec qui nomme le libellé. Testé en tâche 1.

---

### Task 1: Sources Inserjeunes, jeu d'essai et normalisation

**Files:**
- Modify: `shared/src/types.ts` (union `SourceId`)
- Modify: `pipeline/src/sources.ts` (deux entrées dans `SOURCES`)
- Modify: `pipeline/src/corrections.ts:45` (millésime : premier groupe de quatre chiffres, n'importe où dans la valeur)
- Create: `pipeline/sql/11_insertion.sql` (première partie)
- Modify: `pipeline/src/db.ts` (`ETAPES` : `"11_insertion.sql"` juste après `"10_moyens.sql"`)
- Create: `tests/fixtures/inserjeunes_pro.csv`, `tests/fixtures/inserjeunes_agri.csv`
- Test: `tests/insertion.test.ts`

**Interfaces:**
- Produces:
  - `SourceId` gagne `"inserjeunes_pro" | "inserjeunes_agri"`.
  - Table `insertion_lignes(source, uai, millesime INTEGER, cumul VARCHAR, public VARCHAR, part_poursuite, part_emploi_6, part_autres, poursuite, emploi_6, emploi_6_attendu, va_emploi_6, emploi_12, emploi_18, emploi_24 DOUBLE)` : toutes les lignes des deux jeux, fiche ou non.
    - `cumul` vaut « 2023-2024 ».
    - `public` vaut `'ensemble'`, `'scolaires'` ou `'apprentis'`.

- [ ] **Step 1: Écrire les deux fixtures**

En-tête (colonnes du jeu réel) : `annee,uai,libelle,region,dont_apprentis_eple,part_en_poursuite_d_etudes,part_en_emploi_6_mois_apres_la_sortie,part_des_autres_situations,taux_poursuite_etudes,taux_emploi_6_mois,taux_emploi_6_mois_attendu,va_emploi_6_mois,taux_emploi_12_mois,taux_emploi_18_mois,taux_emploi_24_mois`

`inserjeunes_pro.csv` :

| annee | uai | dont_apprentis_eple | poursuite | emploi 6 | attendu | VA | 12 | 18 | 24 | parts (pours., emploi, autres) |
|---|---|---|---|---|---|---|---|---|---|---|
| cumul 2023-2024 | 0440006F | ensemble | 38 | 52 | 49 | 3 | 60 | 64 | | 38, 32, 30 |
| cumul 2023-2024 | 0440006F | dont élèves en voie pro sco | 42 | 47 | 46 | 1 | 55 | 60 | | 42, 27, 31 |
| cumul 2023-2024 | 0440006F | dont apprentis | 20 | 71 | 65 | 6 | 78 | 80 | | 20, 57, 23 |
| cumul 2022-2023 | 0440006F | ensemble | 35 | 50 | 50 | 0 | 58 | 63 | 66 | 35, 32, 33 |
| cumul 2023-2024 | 0440103C | ensemble | 45 | | | | | | | 45, , |
| cumul 2023-2024 | 0440003C | ensemble | 60 | 70 | 68 | 2 | 75 | 78 | | 60, 28, 12 |
| cumul 2023-2024 | 0449999Z | ensemble | 30 | 55 | 50 | 5 | | | | 30, 38, 32 |

`inserjeunes_agri.csv` :

| annee | uai | dont_apprentis_eple | poursuite | emploi 6 | attendu | VA |
|---|---|---|---|---|---|---|
| cumul 2023-2024 | 0440300A | ensemble | 50 | 62 | 60 | 2 |
| cumul 2023-2024 | 0440400C | ensemble | 41 | 58 | 54 | 4 |
| cumul 2022-2023 | 0440401D | ensemble | 39 | 55 | 55 | 0 |
| cumul 2023-2024 | 0019999X | ensemble | 33 | 60 | 58 | 2 |

`libelle` : le nom de l'établissement de l'Annuaire, ou « Maison Familiale Rurale de Saint-Aubin » pour 0440400C, « IREO des Marais » pour 0440401D. `region` : « Pays de la Loire ».

- [ ] **Step 2: Écrire les tests de normalisation qui échouent**

Dans `tests/insertion.test.ts` (modèle : `tests/moyens.test.ts`, avec ses aides `un` et `ouvrirAvecNiveau`) :

```ts
describe("normalisation de l'insertion", () => {
  test("ligne lue, cumul et public codés", async () => {
    expect(await un("select * from insertion_lignes where uai = '0440006F' and public = 'apprentis'")).toMatchObject({
      source: "inserjeunes_pro", millesime: 2023, cumul: "2023-2024", poursuite: 20, emploi_6: 71, va_emploi_6: 6, emploi_24: null,
    });
  });
  test("variante agricole du libellé scolaire", async () => { /* ligne temporaire « dont élèves en voie pro sco agri » → public = 'scolaires' */ });
  test("valeur vide : null, jamais 0", async () => {
    expect(await un("select emploi_6, va_emploi_6, poursuite from insertion_lignes where uai = '0440103C'")).toEqual({ emploi_6: null, va_emploi_6: null, poursuite: 45 });
  });
  test("libellé de public inconnu : échec qui le nomme", async () => {
    await expect(ouvrirAvecPublic("dont stagiaires")).rejects.toThrow(/public Inserjeunes inconnu : dont stagiaires/);
  });
});
```

`ouvrirAvecPublic(libelle: string): Promise<Db>` est l'équivalent local de `ouvrirAvecNiveau` de `tests/moyens.test.ts`. Elle réécrit `inserjeunes_agri.parquet` avec une ligne de plus. Le test « variante agricole » l'utilise de la même façon, avec un libellé valide.

- [ ] **Step 3: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/insertion.test.ts`
Expected: FAIL (fixture inconnue du registre, ou table `insertion_lignes` absente).

- [ ] **Step 4: Déclarer les sources, corriger le millésime, écrire `11_insertion.sql`**

- `sources.ts`, avec `source()` :
  - `inserjeunes_pro` : `fr-en-inserjeunes-lycee_pro`, titre « Insertion des sortants des lycées professionnels (Inserjeunes) » ;
  - `inserjeunes_agri` : `fr-en-inserjeunes-lycee_pro_agri`, titre « Insertion des sortants des lycées professionnels agricoles (Inserjeunes) » ;
  - `colonnesRequises` : les quinze colonnes de l'en-tête sauf `libelle` et `region` ;
  - `millesime` : `{ colonne: "annee", cles: ["uai", "dont_apprentis_eple"] }`.
- `corrections.ts:45` : la rentrée est le premier groupe `[0-9]{4}` de la valeur, plus seulement en début de chaîne. Les valeurs qui commencent déjà par l'année gardent la même rentrée.
- `11_insertion.sql` :
  - union de `src_inserjeunes_pro` et `src_inserjeunes_agri` ;
  - `upper(trim(uai))` ;
  - conversion avec la macro `nombre` ;
  - `cumul = regexp_extract(annee, '[0-9]{4}-[0-9]{4}')` et `millesime = left(cumul, 4)::integer` ;
  - correspondance des publics (Global Constraints), et tout autre libellé appelle `error('public Inserjeunes inconnu : ' || dont_apprentis_eple)`.

- [ ] **Step 5: Lancer les tests et vérifier qu'ils passent**

Run: `bun test tests/insertion.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 6: Lancer toute la suite**

Run: `bun test && bun run typecheck`
Expected: PASS. Un test qui compte les sources ou les étapes peut casser : mettre à jour sa valeur attendue, pas le code. Un test de `corrections` qui casse sur une valeur commençant par l'année est un vrai défaut du Step 4.

- [ ] **Step 7: Commit**

```bash
git add shared/src/types.ts pipeline/src/sources.ts pipeline/src/corrections.ts pipeline/src/db.ts pipeline/sql/11_insertion.sql tests/fixtures/inserjeunes_pro.csv tests/fixtures/inserjeunes_agri.csv tests/insertion.test.ts
git commit -m "feat(insertion): collecte et normalisation d'Inserjeunes (lycées pro et agricoles)"
```

---

### Task 2: RefEA, tutelle et famille `mfr`

**Files:**
- Modify: `shared/src/types.ts` (`FamilleMfr`, `Famille`, `Identite.tutelle`, `Identite.mfr`, `SourceId` gagne `"refea"`)
- Modify: `shared/src/libelles.ts` (`FAMILLES`, `FAMILLES_PLURIEL`, `estMfr`, tout `Record<Famille, …>` signalé par le compilateur)
- Modify: `pipeline/src/sources.ts` (`API_AGRI`, `JEU_REFEA`, `sourceRefea()`, entrée `refea`)
- Modify: `pipeline/src/collect.ts` (`millesimePerime` : rappel RefEA)
- Modify: `pipeline/sql/01_normaliser.sql` (`refea_n`, lignes `mfr`, colonne `tutelle`, table `mfr_details`)
- Modify: `pipeline/src/fiches.ts` (identité : `tutelle`, `mfr`)
- Modify: `tests/fixtures/annuaire.csv` (deux lycées agricoles)
- Create: `tests/fixtures/refea.csv`
- Test: `tests/mfr.test.ts`

**Interfaces:**
- Consumes: Task 1 (`inserjeunes_agri`, pour le nom des MFR).
- Produces:
  - `type FamilleMfr = "mfr"` ; `type Famille = FamilleSecondDegre | FamilleEcole | FamilleMfr`. `mfr` n'est **pas** dans `FAMILLES_SECOND_DEGRE`.
  - `estMfr(f: Famille): f is FamilleMfr` dans `libelles.ts`. `estSecondDegre("mfr")` reste `false`.
  - `type Tutelle = "education" | "agriculture"` ; `Identite.tutelle: Tutelle`.
  - `Identite.mfr?: { reseau: string | null; publics: { eleves: boolean; apprentis: boolean; adultes: boolean } }`, présent seulement pour la famille `mfr`.
  - Colonne `tutelle` dans `etablissements` et dans la vue `fiches_etab`.
  - Table `mfr_details(uai, reseau, eleves BOOLEAN, apprentis BOOLEAN, adultes BOOLEAN)`.

- [ ] **Step 1: Écrire les fixtures**

- `annuaire.csv` : deux lignes de plus, commune Nantes 44109, `etat` OUVERT.
  - `0440300A` « Lycée agricole Jules-Rieffel », Lycée, Public, SANS OBJET, `LYCEE ENS GENERAL TECHNO PROF AGRICOLE` ;
  - `0440301B` « Lycée professionnel privé rural de la Loire », Lycée, Privé, `SOUS CONTRAT ETABLISSEMENT AGRICOLE`, `LYCEE PROFESSIONNEL`.
- `refea.csv`. Colonnes : `annee_scolaire,uai_code_educnationale,uai_libelle_communication,uai_libelle_administratif,uai_nature,uai_secteur,uaiprive_orgaffiliation,uai_fin_validite,uai_eleve,uai_apprenti,uai_adulte,uai_code_commune,uai_commune,uai_code_departement,adressegeographique_ligne4,adressegeographique_ligne6,internat,coordonnees_geo_`. Toutes les lignes ont `annee_scolaire` « 2026-2027 ».

| uai | nature | réseau | fin | publics (é/a/ad) | commune | coord. | rôle dans les tests |
|---|---|---|---|---|---|---|---|
| 0440400C | MFREO | UNMFREO | | Oui/Oui/Non | 44150 SAINT AUBIN | POINT (-1.6 47.25) | MFR nominale |
| 0440401D | IREO | UNMFREO | | Oui/Non/Oui | 44109 NANTES | POINT (-1.55 47.22) | IREO, insertion ancienne seulement |
| 0440402E | MFREO | UNMFREO | 2025-08-31 | Oui/Oui/Non | 44109 | | fermée : pas de fiche |
| 0440403F | CFA | | | Non/Oui/Oui | 44109 | | nature hors périmètre |
| 0440404G | MFREO | UNMFREO | | Oui/Non/Non | 44999 « LA COMMUNE INCONNUE » | (vide) | commune absente du COG, sans coordonnées |
| 0440300A | LEGTPA | | | Oui/Oui/Oui | 44109 | | déjà dans l'Annuaire |

`uai_libelle_communication` en majuscules (« MFR SAINT AUBIN »…), `adressegeographique_ligne4` « 3 rue des Champs », `adressegeographique_ligne6` « 44150 SAINT AUBIN ».

- [ ] **Step 2: Écrire les tests qui échouent**

Dans `tests/mfr.test.ts` :

```ts
describe("famille mfr et tutelle", () => {
  test("MFR : fiche, nom d'Inserjeunes, commune du COG, publics", async () => {
    expect(await un("select famille, secteur, contrat, tutelle, nom, commune, code_postal, dep, aca, lat, lon from etablissements where uai = '0440400C'")).toEqual({
      famille: "mfr", secteur: "prive_sous_contrat", contrat: "SOUS CONTRAT ETABLISSEMENT AGRICOLE", tutelle: "agriculture",
      nom: "Maison Familiale Rurale de Saint-Aubin", commune: "Saint-Aubin", code_postal: "44150", dep: "44", aca: "17", lat: 47.25, lon: -1.6,
    });
    expect(await un("select * from mfr_details where uai = '0440400C'")).toEqual({ uai: "0440400C", reseau: "UNMFREO", eleves: true, apprentis: true, adultes: false });
  });
  test("IREO dans la famille mfr", async () => { /* 0440401D : famille mfr */ });
  test("fermée ou hors nature : pas de fiche", async () => { /* 0440402E, 0440403F absents de etablissements */ });
  test("commune hors COG, sans coordonnées : nom de RefEA, pas de carte", async () => {
    expect(await un("select commune, lat, lon, nom from etablissements where uai = '0440404G'")).toEqual({ commune: "LA COMMUNE INCONNUE", lat: null, lon: null, nom: "MFR LA COMMUNE INCONNUE" });
  });
  test("UAI dans l'Annuaire et dans RefEA : une ligne, celle de l'Annuaire, tutelle agriculture", async () => {
    expect(await (await dbTest()).sql("select famille, tutelle from etablissements where uai = '0440300A'")).toEqual([{ famille: "lpo", tutelle: "agriculture" }]);
  });
  test("lycée privé sous contrat agricole : tutelle agriculture ; collège : education", async () => { /* 0440301B agriculture, 0440001A education */ });
  test("identité de fiche : tutelle et mfr", async () => { /* assemblerFiches : 0440400C.mfr = { reseau: "UNMFREO", publics: {…} } ; 0440006F n'a pas de champ mfr */ });
});
```

- [ ] **Step 3: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/mfr.test.ts`
Expected: FAIL.

- [ ] **Step 4: Déclarer la source RefEA**

- `API_AGRI = "https://enseignement-agricole.opendatasoft.com/api/explore/v2.1/catalog/datasets"`.
- `JEU_REFEA = { annee: "2026-2027", datasetId: "refea-liste-des-etablissements-proposant-des-formations-agricoles-2026-2027" }`.
- `sourceRefea()`, sur le modèle de `sourceIdf()` :
  - producteur « Ministère de l'Agriculture (DGER) » ;
  - `referentiel: true` ;
  - `filtre: "uai_code_educnationale is not null"` ;
  - `colonnesRequises` : les colonnes de la fixture.
- `millesimePerime` (dans `collect.ts`) renvoie aussi, pour `refea`, « RefEA {annee} périmé : passer au jeu de l'année suivante dans pipeline/src/sources.ts ». Il le fait à partir du 1er octobre de l'année de fin de `JEU_REFEA.annee`.
- *Écart à la conception (section 6.1)* : le jeu de l'année suivante n'est pas découvert au catalogue. On suit le modèle du COG : un identifiant épinglé, et un rappel dans le journal. C'est plus simple, et une erreur de découverte ne peut pas changer le périmètre des fiches sans qu'on le voie.

- [ ] **Step 5: Normaliser dans `01_normaliser.sql`**

- `refea_n` : lecture de `src_refea`.
  - `upper(trim(uai_code_educnationale))`.
  - Coordonnées : `regexp_extract(coordonnees_geo_::varchar, 'POINT \(([-0-9.]+) ([-0-9.]+)\)', [...])`. On ne suppose aucune extension spatiale.
  - Code postal : les cinq premiers chiffres de `adressegeographique_ligne6`.
  - Booléens : `uai_eleve = 'Oui'`, etc.
- Lignes `mfr`, ajoutées à `etablissements` avec le même jeu de colonnes, après le filtre `motif is null` :
  - périmètre : celui des Global Constraints ;
  - nom : le `libelle` Inserjeunes agricole du dernier cumul, à défaut `uai_libelle_communication`, à défaut `uai_libelle_administratif` ;
  - commune : le libellé du COG (`src_cog_communes`, `typecom = 'COM'`), à défaut `uai_commune` ;
  - `dep` : `dep_canonique(uai_code_departement)` ;
  - `aca`, `aca_libelle` et `dep_libelle` : ceux des lignes de l'Annuaire du même `dep` ;
  - `adresse = adressegeographique_ligne4` ;
  - `internat = internat = 'Oui'` ;
  - champs propres à l'Éducation nationale (EP, SEGPA, ULIS, PIAL, circonscription, RPI) : nuls ou `false`.
- `tutelle` : règle des Global Constraints, calculée pour toutes les lignes.
- `fiches_etab` (`05_fermes.sql`) expose `tutelle`. Pour les disparus, on applique la même règle si `disparus` porte la nature ou le contrat. Sinon, ils valent `'education'`, et un commentaire le dit.
- `mfr_details` : réseau (`uaiprive_orgaffiliation`) et publics des lignes `mfr`.

- [ ] **Step 6: Types, libellés, identité**

- Ajouter `FamilleMfr`, `Tutelle`, `estMfr` et les libellés de famille.
- Compléter chaque `Record<Famille, …>` signalé par `bun run typecheck`, sans changer `FAMILLES_SECOND_DEGRE`.
- `identitesActives` (`fiches.ts`) lit `tutelle` et, pour `mfr`, `mfr_details`.

- [ ] **Step 7: Lancer les tests et vérifier qu'ils passent**

Run: `bun test tests/mfr.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 8: Lancer toute la suite**

Run: `bun test && bun run typecheck`
Expected: PASS. Les deux lycées ajoutés à l'Annuaire peuvent changer des comptes attendus dans d'autres tests (territoire, liste, accueil). Mettre à jour la valeur attendue **seulement** si le changement vient de ces deux lycées. Un compte qui inclut une MFR est un défaut de la tâche 4, à noter, pas à masquer.

- [ ] **Step 9: Commit**

```bash
git add shared/src/types.ts shared/src/libelles.ts pipeline/src/sources.ts pipeline/src/collect.ts pipeline/sql/01_normaliser.sql pipeline/sql/05_fermes.sql pipeline/src/fiches.ts tests/fixtures/annuaire.csv tests/fixtures/refea.csv tests/mfr.test.ts
git commit -m "feat(mfr): fiches des maisons familiales rurales depuis RefEA, tutelle agricole"
```

---

### Task 3: Bloc Insertion de chaque fiche

**Files:**
- Modify: `pipeline/sql/11_insertion.sql` (tables `insertion`, `insertion_ignores`)
- Modify: `shared/src/types.ts` (types du bloc, `Fiche.insertion`)
- Create: `pipeline/src/insertion.ts`
- Modify: `pipeline/src/fiches.ts` (`assemblerFiches`, `sourcesUtilisees`)
- Modify: `pipeline/src/cli.ts` (ligne « insertion ignorée » et avertissement après « résultats ignorés »)
- Test: `tests/insertion.test.ts`

**Interfaces:**
- Consumes: `insertion_lignes` (Task 1), `fiches_etab` avec `tutelle` (Task 2).
- Produces (dans `shared/src/types.ts`) :

```ts
export type PublicInsertion = "ensemble" | "scolaires" | "apprentis";
export interface TauxInsertion {
  poursuite: number | null; emploi6: number | null; vaEmploi6: number | null;
  emploi12: number | null; emploi18: number | null; emploi24: number | null;
  parts: { poursuite: number | null; emploi6: number | null; autres: number | null };
}
export interface LigneInsertion { public: PublicInsertion; taux: TauxInsertion }
/** Insertion d'un établissement au dernier cumul de sa source ; `lignes` vide si l'UAI n'y figure pas. */
export interface InsertionEtab { source: "inserjeunes_pro" | "inserjeunes_agri"; cumul: string; millesime: number; lignes: LigneInsertion[] }
/** Résumé pour les listes : la ligne « ensemble » du dernier cumul. */
export interface ResumeInsertion { source: InsertionEtab["source"]; cumul: string; poursuite: number | null; emploi6: number | null; vaEmploi6: number | null }
```

  - `Fiche.insertion: InsertionEtab[]`. Le tableau est vide si l'UAI ne figure dans aucun cumul. Il a un élément par source où elle figure, dans l'ordre `inserjeunes_pro`, `inserjeunes_agri`.
  - `calculerInsertion(db: Db): Promise<Map<string, InsertionEtab[]>>` et `resumeInsertion(i: InsertionEtab[]): ResumeInsertion | null` dans `pipeline/src/insertion.ts`.
  - Table `insertion_ignores(source, n INTEGER)` : UAI distinctes du dernier cumul sans fiche.

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
describe("bloc insertion", () => {
  test("lycée pro : trois publics, dernier cumul", async () => {
    const [i] = (await insertionDe("0440006F"))!;
    expect(i).toMatchObject({ source: "inserjeunes_pro", cumul: "2023-2024", millesime: 2023 });
    expect(i!.lignes.map((l) => l.public)).toEqual(["ensemble", "scolaires", "apprentis"]);
    expect(i!.lignes[2]!.taux).toMatchObject({ emploi6: 71, vaEmploi6: 6, emploi24: null });
  });
  test("valeur secrète : null", async () => {
    expect((await insertionDe("0440103C"))![0]!.lignes[0]!.taux).toMatchObject({ poursuite: 45, emploi6: null, vaEmploi6: null });
  });
  test("absente du dernier cumul : bloc vide, pas l'ancienne valeur", async () => {
    expect(await insertionDe("0440401D")).toEqual([{ source: "inserjeunes_agri", cumul: "2023-2024", millesime: 2023, lignes: [] }]);
  });
  test("MFR et lycée agricole : source agricole", async () => { /* 0440400C, 0440300A : source inserjeunes_agri, emploi6 58 et 62 */ });
  test("sans donnée : tableau vide", async () => { expect(await insertionDe("0440001A")).toEqual([]); });
  test("UAI sans fiche : comptée comme ignorée", async () => {
    expect(await (await dbTest()).sql("select source, n from insertion_ignores order by source")).toEqual([
      { source: "inserjeunes_agri", n: 1 }, { source: "inserjeunes_pro", n: 1 },
    ]);
  });
  test("résumé : ligne ensemble", () => { /* resumeInsertion → { source, cumul, poursuite: 38, emploi6: 52, vaEmploi6: 3 } ; [] → null ; lignes vides → null */ });
  test("sources citées par la fiche", async () => { /* la fiche de 0440006F cite inserjeunes_pro, millésime 2023 */ });
});
```

`insertionDe(uai)` lit `calculerInsertion(await dbTest())` une fois par session.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/insertion.test.ts`
Expected: FAIL sur les nouveaux tests.

- [ ] **Step 3: Implémenter**

- `11_insertion.sql` :
  - `insertion` contient les lignes de `insertion_lignes` dont l'UAI est dans `fiches_etab` ;
  - `insertion_ignores` compte les UAI distinctes du dernier millésime de chaque source dont l'UAI n'a pas de fiche.
- `calculerInsertion` :
  - pour chaque source, le dernier millésime de la source ;
  - pour chaque UAI présente dans au moins un cumul de la source, un `InsertionEtab` dont les lignes viennent du dernier cumul seulement, dans l'ordre ensemble, scolaires, apprentis.
- `assemblerFiches` attache `insertion` à toutes les fiches.
- `sourcesUtilisees` reçoit l'option `insertion` et cite chaque source avec son millésime.
- `cli.ts` affiche « insertion ignorée (UAI sans fiche) : inserjeunes_agri n, inserjeunes_pro n ». Si `inserjeunes_agri` dépasse 40, il ajoute une ligne « avertissement : … UAI agricoles d'Inserjeunes sans fiche (attendu ≈ 24) : le périmètre RefEA a-t-il changé ? ».

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `bun test tests/insertion.test.ts && bun test && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pipeline/sql/11_insertion.sql shared/src/types.ts pipeline/src/insertion.ts pipeline/src/fiches.ts pipeline/src/cli.ts tests/insertion.test.ts
git commit -m "feat(insertion): bloc d'insertion des sortants sur chaque fiche"
```

---

### Task 4: Territoires : résumé d'insertion, liste et compte des MFR, exclusions

**Files:**
- Modify: `shared/src/donnees.ts` (`LigneListe.insertion`, `LigneMfr`, `DonneesTerritoire.mfr`)
- Modify: `pipeline/src/territoires.ts` (`ligneListe`, `familles()`, construction de `mfr` à chaque niveau)
- Modify: `site/src/pages/departement/[dep]/etablissements.csv.ts`, `site/src/pages/commune/[insee]/etablissements.csv.ts`
- Test: `tests/territoire.test.ts`, `tests/mfr-exclusions.test.ts`

**Interfaces:**
- Consumes: `resumeInsertion` (Task 3), `estMfr` et `Identite.mfr` (Task 2).
- Produces:
  - `LigneListe.insertion: ResumeInsertion | null`.
  - `interface LigneMfr { uai: string; nom: string; commune: string; codeCommune: string; publics: { eleves: boolean; apprentis: boolean; adultes: boolean }; insertion: ResumeInsertion | null }`.
  - `DonneesTerritoire.mfr?: { compte: number; liste: LigneMfr[] }`. La clé est absente quand le territoire n'a aucune MFR. `liste` est remplie sur les pages département et commune, vide ailleurs. La liste est triée par nom.
  - `DonneesTerritoire.familles` n'a jamais de clé `mfr`.

- [ ] **Step 1: Écrire les tests qui échouent**

`tests/territoire.test.ts` :
- département 44 :
  - `mfr` vaut `{ compte: 3, liste: [...] }` (0440400C, 0440401D, 0440404G) ;
  - `familles.mfr` est absent ;
  - la ligne de 0440006F dans `familles.lp.liste` a `insertion` égal à `{ source: "inserjeunes_pro", cumul: "2023-2024", poursuite: 38, emploi6: 52, vaEmploi6: 3 }` ;
  - la ligne de 0440003C (`legt`) a un `insertion` non nul ;
- académie, région et France : `mfr.compte` vaut 3 et `mfr.liste` vaut `[]` ;
- commune 44150 : `mfr.liste` contient 0440400C ;
- CSV du département : colonnes `poursuite_etudes`, `emploi_6_mois`, `va_emploi_6_mois`, `cumul_insertion`. Ligne MFR présente, avec la famille `mfr`.

`tests/mfr-exclusions.test.ts` : **non-régression**.
- On ouvre une seconde base sur les fixtures, avec un `refea.csv` réduit à son en-tête (aide locale `ouvrirSansRefea()`, sur le modèle de `ouvrirAvecNiveau`).
- On compare avec `dbTest()` :
  - pour chaque territoire, `familles` est identique sur les deux bases (comptes, élèves, moyennes, distributions, listes sauf le champ `insertion`) ;
  - `calculerBudgets` donne les mêmes montants par élève et les mêmes dénominateurs ;
  - `calculerMoyens` donne les mêmes moyennes ;
  - `calculerVoisins` ne renvoie jamais une UAI `mfr`, ni comme établissement ni comme voisin ;
  - `calculerIndicateurs` ne contient aucune UAI `mfr`, ou alors seulement des valeurs « non disponible » qui n'entrent dans aucune moyenne. Choisir l'un des deux et l'écrire dans le test.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/territoire.test.ts tests/mfr-exclusions.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implémenter**

- `familles()` ignore les fiches `mfr`.
- Le bloc `mfr` est construit à chaque niveau, à partir des fiches actives `mfr` du groupe.
- `ligneListe` reçoit le résumé d'insertion.
- Les deux CSV portent les quatre colonnes, plus les lignes `mfr` avec la famille `mfr`.
- Tout autre calcul que le test de non-régression montre affecté filtre explicitement `!estMfr(f.famille)`, avec un commentaire qui cite la conception.

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `bun test && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/src/donnees.ts pipeline/src/territoires.ts site/src/pages/departement site/src/pages/commune tests/territoire.test.ts tests/mfr-exclusions.test.ts
git commit -m "feat(insertion): résumé dans les listes, liste et compte des MFR, MFR hors des synthèses"
```

---

### Task 5: Site : bloc Insertion, lycées agricoles, fiche réduite MFR

**Files:**
- Modify: `shared/src/libelles.ts` (`LIBELLES_INSERTION`, `LIBELLES.agricole`, libellés MFR)
- Create: `site/src/components/BlocInsertion.astro`
- Modify: `site/src/components/FicheSecondDegre.astro` (bloc dans l'onglet Résultats ; phrase agricole)
- Modify: `site/src/components/Entete.astro` (« Lycée agricole » ; contrat et publics d'une MFR)
- Create: `site/src/components/FicheMfr.astro`
- Modify: `site/src/pages/etablissement/[uai].astro` (gabarit selon la famille)
- Test: `tests/site-pages.test.ts`

**Interfaces:**
- Consumes: `Fiche.insertion`, `Identite.tutelle`, `Identite.mfr`, `estMfr`.

- [ ] **Step 1: Écrire les tests de page qui échouent**

Dans `tests/site-pages.test.ts`, sur le modèle des tests existants, qui construisent le site sur les fixtures :
- `0440006F` : la page contient « Insertion des sortants », « Inserjeunes, cumul 2023-2024 », les lignes « Ensemble », « Élèves (voie scolaire) », « Apprentis », « +6 », la note exacte. Elle ne contient pas la colonne « Emploi à 24 mois », car aucune valeur n'est publiée.
- `0440103C` : la cellule « Emploi à 6 mois » dit « non publiée pour ce cumul ».
- `0440401D` : « non publiée pour ce cumul » une fois, sans tableau.
- `0440300A` : l'en-tête dit « Lycée agricole » et non « Lycée polyvalent ». La phrase agricole exacte est présente une fois.
- `0440400C` :
  - « Maison familiale rurale », « privé sous contrat (Agriculture) », « Accueille : élèves, apprentis », « Réseau UNMFREO » ;
  - le bloc Insertion ;
  - **aucun** des onglets « Composition sociale », « Enseignants », « Moyens » ;
  - pas de bouton de fiche A4.
- `0440404G` : la page existe et n'a pas de bouton « Afficher la carte ».
- `0440400C` figure dans `recherche.json` et dans le plan du site (`sitemap-*.xml`), comme toute fiche.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/site-pages.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implémenter**

- `BlocInsertion` (props `{ f: Fiche }`) :
  - un tableau par élément de `f.insertion`. La colonne « Valeur ajoutée » est signée par `vaSignee` de `site/src/lib/resultats.ts`, et les taux sont formatés par `tauxEntier` ;
  - une colonne à 12, 18 ou 24 mois n'apparaît que si une ligne de l'élément a une valeur ;
  - la phrase sur la valeur ajoutée et la note sous le tableau ;
  - la `LigneSource` de la source.
- `FicheSecondDegre` place `BlocInsertion` dans le panneau Résultats, après `BlocResultats`. L'onglet Résultats existe dès que `resultats` ou `insertion` n'est pas vide. Si `tutelle === "agriculture"`, la phrase agricole s'affiche en tête des onglets.
- `FicheMfr` : en-tête commun (`Entete`), puis Insertion et Sources, sans `Onglets`. La section Alentours n'est incluse que si son composant accepte la fiche sans code propre aux MFR. Sinon, on l'omet, et la vérification de la tâche 7 le note.
- `[uai].astro` choisit `FicheEcole`, `FicheMfr` ou `FicheSecondDegre`.

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `bun test && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/src/libelles.ts site/src/components site/src/pages/etablissement tests/site-pages.test.ts
git commit -m "feat(insertion): bloc d'insertion, lycées agricoles nommés, fiche réduite des MFR"
```

---

### Task 6: Site : colonnes d'insertion, liste et compte des MFR sur les territoires

**Files:**
- Modify: `site/src/components/ListeEtablissements.astro` (trois colonnes conditionnelles, note de cumuls)
- Create: `site/src/components/ListeMfr.astro`
- Modify: `site/src/components/Territoire.astro` (liste MFR en département et commune ; compte ailleurs)
- Modify: `site/src/lib/resultats.ts` ou `site/src/lib/territoire.ts` (`noteCumuls(lignes: (ResumeInsertion | null)[]): string | null`)
- Test: `tests/site-pages.test.ts`

**Interfaces:**
- Consumes: `LigneListe.insertion`, `DonneesTerritoire.mfr` (Task 4).

- [ ] **Step 1: Écrire les tests qui échouent**

- Page département 44 :
  - la liste des lycées professionnels a les en-têtes « Poursuite d'études », « Emploi à 6 mois » et « VA emploi » ;
  - la liste des collèges ne les a pas ;
  - une section « Maisons familiales rurales » liste 0440400C, 0440401D et 0440404G, sans colonnes Élèves ni IPS ;
  - le texte « 3 maisons familiales rurales » est présent.
- Page région Pays de la Loire : « 3 maisons familiales rurales », sans tableau de MFR.
- `noteCumuls` :
  - avec des résumés `inserjeunes_pro` 2023-2024 et `inserjeunes_agri` 2022-2023, la note exacte des Global Constraints ;
  - avec un seul cumul : `null`.
- Le tri d'une colonne d'insertion place les cases vides en dernier. Test du `data-v` produit par `valeurTri(null)`.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `bun test tests/site-pages.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implémenter**

- `ListeEtablissements` ajoute les trois colonnes quand au moins une ligne a une valeur d'insertion. La cellule vide affiche « non disponible » avec `Cellule absent`.
- `ListeMfr` reprend les filtres (nom, commune) et le tri par nom de `ListeEtablissements`.
- Le compte s'affiche sur les pages département, académie, région et France, avec le texte exact et l'accord au singulier.

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `bun test && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add site/src/components site/src/lib tests/site-pages.test.ts
git commit -m "feat(insertion): colonnes d'insertion et maisons familiales rurales sur les territoires"
```

---

### Task 7: Méthode, Sources, build réel et vérification

**Files:**
- Modify: `site/src/pages/methode.astro` (section « Insertion des sortants » ; périmètre : MFR, IREO, tutelle)
- Modify: `site/src/pages/sources.astro` si les sources n'y sont pas listées automatiquement depuis `sources.json`
- Test: `tests/site-pages.test.ts`

- [ ] **Step 1: Écrire la page Méthode**

Section « Insertion des sortants » (ancre `insertion`). Elle reprend les points de la conception, section 6.6 :
- les définitions des taux et du cumul ;
- la valeur ajoutée ;
- le mélange des diplômes, du CAP au BTS ;
- la rupture de 2022-2023 (emploi public ajouté) ;
- l'absence de moyenne, et pourquoi : la source ne publie que des taux.

Dans le périmètre :
- les MFR et IREO d'après RefEA (nature MFREO ou IREO, UAI absente de l'Annuaire) ;
- la tutelle « Agriculture » ;
- la ligne sur les lycées agricoles, mise à jour.

Lien « comment le lire » du bloc Insertion vers `/methode/#insertion`.

- [ ] **Step 2: Test de la page Méthode**

Le test vérifie la présence de l'ancre `insertion` et des trois liens vers les jeux (`fr-en-inserjeunes-lycee_pro`, `fr-en-inserjeunes-lycee_pro_agri`, RefEA).

Run: `bun test && bun run typecheck`
Expected: PASS.

- [ ] **Step 3: Collecter les nouvelles sources depuis le poste**

Run: `OBS_DEPOT=local bun run collect`
Expected : `inserjeunes_pro`, `inserjeunes_agri` et `refea` en action « nouveau ». Si `refea` échoue faute de réseau, noter l'erreur et ne pas mettre `collecteLocale` sans preuve.

- [ ] **Step 4: Build complet**

Run: `OBS_DEPOT=local bun run build`
Expected :
- PASS, garde-fous compris ;
- la sortie affiche environ 365 fiches `mfr` de plus ;
- « insertion ignorée » donne environ 24 pour `inserjeunes_agri`, sans avertissement ;
- aucun écart nouveau au contrôle des moyens ;
- la pondération des IPS est inchangée.

- [ ] **Step 5: Vérification dans le navigateur**

Avec la prévisualisation du site construit, ouvrir :
- une fiche de lycée pro avec apprentis (prendre une UAI qui a une ligne « dont apprentis » au dernier cumul réel) ;
- `0010059J` (lycée agricole de Cibeins) ;
- `0011170S` (MFR de Montluel) ;
- la page du département de l'Ain.

Vérifier :
- l'onglet Résultats ;
- l'absence d'onglets vides sur la MFR ;
- la liste des MFR ;
- le compte « … maisons familiales rurales » sur la page de la région ;
- l'affichage en largeur de téléphone (375 px).

Faire une capture de chaque page.

- [ ] **Step 6: Commit**

```bash
git add site/src/pages/methode.astro site/src/pages/sources.astro tests/site-pages.test.ts
git commit -m "docs(insertion): méthode de l'insertion des sortants et périmètre des MFR"
```
