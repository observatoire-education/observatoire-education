# Marseille : écoles, travaux et Plan Écoles — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Afficher, sur les fiches des écoles publiques de Marseille et sur la page de la commune, les travaux du quotidien 2023-2026, le Plan Écoles, l'état constaté par l'audit de 2019 et les diagnostics amiante, à partir de « données figées » extraites une fois et versionnées.

**Architecture:** Un mécanisme générique `donnees-figees/<id>/` (tables CSV pivot + `provenance.json`), rempli par des scripts lancés à la main depuis le poste du porteur, qui archivent les fichiers bruts dans une release GitHub. Le pipeline lit ces tables dans une étape DuckDB (aucune collecte nocturne), les rattache aux fiches par UAI (rattachements relus seulement) et exporte un bloc par école et une synthèse pour la commune. L'amiante est une source ordinaire, collectée chaque nuit.

**Tech Stack:** Bun + TypeScript, DuckDB (`@duckdb/node-api`), Astro, `bun test`, `pdftotext` (poppler, sur le poste seulement, jamais en CI).

**Spec:** `docs/superpowers/specs/2026-12-01-marseille-plan-ecoles-design.md`

## Global Constraints

- Pipeline Bun/DuckDB, **sans Python** ; `pdftotext -layout` n'est appelé que par les scripts de `scripts/figees/`, jamais par `bun run data`, le build ou la CI.
- Les fichiers de marseille.fr sont protégés par une vérification anti-robot : **ne jamais la contourner** ; relevés déposés à la main par le porteur dans `.cache/figees/marseille-carte-ecoles/<AAAA-MM-JJ>/`.
- Pas de PDF, zip ni CSV brut dans Git : bruts dans les releases `figee-marseille-carte-ecoles` et `figee-marseille-audit-2019` (via `Depot.publier`, `OBS_DEPOT=local` pour les essais) ; seules les tables pivot et `provenance.json` sont versionnées.
- Audit : **archiver tout ce qui répond** (synthèses, rapports, zip), une requête à la fois, 1 s de pause entre deux.
- Années de travaux affichées : **2023, 2024, 2025, 2026 uniquement** (`intervention<année>` / `Montant<année>`), libellé « Travaux réalisés en <année> », montant absent → « Non communiqué ». Colonnes de travail (`interventonete2025`, `interventiontoussaint25`, `interventionhiver25`, `Travaux fevrier 2026`, `Old_*`, `SPLIT*`, `Précision travaux 2024`) ni extraites ni affichées.
- Montants « tels que publiés par la Ville », sans HT/TTC ; un montant d'année n'est jamais réparti entre catégories ; `Montant trx SPEM` = « montant indiqué par la Ville », jamais additionné aux travaux du quotidien.
- Chaque affichage de l'audit porte la date de visite et « des travaux ont pu être faits depuis » ; aucun classement d'écoles.
- Une fiche n'affiche que les rattachements `verifie = true`.
- Libellés dans `shared/src/libelles.ts` ; aucun nouveau fichier par école (plafond de fichiers du site).
- Page Marseille : pas d'agrégats de l'audit par arrondissement (reporté), seulement la couverture.

## Review Focus

1. **Montant SPEM répété sur l'élémentaire et la maternelle d'un même groupe** (42 lignes pour 26 projets dans le relevé du 2026-12-01, ex. Air Bel 11 000 000 € sur deux lignes) : tout total de la page commune compte un projet une fois (clé : nom d'école sans le type + montant + vague). Test dans la tâche 7.
2. **Relevé déposé qui n'est pas un CSV** (page de vérification HTML `<html…window.location.href=…`), séparateur `;` (`base_information9.csv`) ou BOM : le script refuse avec un message nommant le fichier, sans rien écrire. Test dans la tâche 3.
3. **Formats de montant** : `14 154 €`, `11 000 000 €` (espaces fines insécables U+202F ou U+00A0), `62 000,00 €`, `9M €`, vide → nombre ou `null`, jamais 0. Test dans la tâche 2.
4. **Relevé relancé à l'identique** : aucun fichier modifié (diff Git vide), les `verifie = true` déjà relus sont conservés, un nouvel `id_ville` arrive non vérifié dans `a-relire.csv`. Test dans la tâche 4.
5. **Intervention sans montant** (ex. Chanterelle, Estaque Plage en 2025) : l'année s'affiche avec « Non communiqué » et ne compte pas dans le total des montants mais compte dans le nombre d'écoles. Test dans les tâches 2 et 8.

---

## Structure des fichiers

| Fichier | Rôle |
|---|---|
| `pipeline/src/figees/provenance.ts` | Types et lecture/écriture de `provenance.json` ; `DOSSIER_FIGEES` |
| `pipeline/src/figees/montants.ts` | `lireMontant` |
| `pipeline/src/figees/carte-marseille.ts` | Lecture des CSV de la carte → lignes pivot `plan` et `travaux` |
| `pipeline/src/figees/rattachement.ts` | Normalisation des noms, rapprochement identifiant Ville / bâtiment → UAI, fusion avec les relectures |
| `pipeline/src/figees/audit-marseille.ts` | Lecteurs `pdftotext` (synthèse du second prestataire, page 2 de la synthèse Qualiconsult) |
| `scripts/figees/releve-marseille-carte.ts` | Script du relevé (dossier déposé → release + tables) |
| `scripts/figees/marseille-audit-2019.ts` | Script de l'audit (index → téléchargements → release + tables + indisponibles) |
| `pipeline/src/figees/etape.ts` | Étape DuckDB : tables `fg_*` depuis `donnees-figees/` |
| `pipeline/src/marseille.ts` | Bloc école (`EcoleVille`) et synthèse commune (`SyntheseEcolesVille`) |
| `site/src/components/BlocEcoleVille.astro`, `BlocEcolesVilleTerritoire.astro` | Affichage |
| `donnees-figees/marseille-carte-ecoles/`, `donnees-figees/marseille-audit-2019/` | Données pivot versionnées |
| `tests/fixtures/figees/` | Données figées de test (rattachées à des écoles des fixtures nantaises) |

---

### Task 1: Convention « données figées » et provenance

**Files:**
- Create: `pipeline/src/figees/provenance.ts`
- Create: `donnees-figees/LISEZMOI.md` (convention : dossier, tables, `provenance.json`, relance)
- Modify: `shared/src/types.ts` (SourceId)
- Test: `tests/figees-provenance.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const DOSSIER_FIGEES: string; // <racine>/donnees-figees
  export type IdFigee = "marseille_carte_ecoles" | "marseille_audit_2019";
  export interface FichierFigee { url: string; nom: string; statut: "extrait" | "archive" | "indisponible"; sha256: string | null; archive: string | null; essaiLe: string; motif?: string }
  export interface Releve { date: string; fichiers: FichierFigee[] } // AAAA-MM-JJ
  export interface Provenance { id: IdFigee; titre: string; producteur: string; licence: string | null; pageUrl: string; commune: string; dateDonnees: string; script: string; release: string; releves: Releve[] }
  export function lireProvenance(dossier: string): Provenance;
  export function ecrireProvenance(dossier: string, p: Provenance): void; // JSON indenté 2, clés dans l'ordre de l'interface, fichiers triés par nom, fin de ligne finale
  export function dernierReleve(p: Provenance): Releve; // date la plus récente
  ```
  `SourceId` gagne `"marseille_dta" | "figee_marseille_carte_ecoles" | "figee_marseille_audit_2019"`.
  L'audit n'a qu'un relevé (date d'extraction) ; `commune` = `"13055"` pour les deux.

- [ ] **Step 1: Tests** — `ecrireProvenance` puis `lireProvenance` redonne l'objet ; deux écritures du même objet donnent des octets identiques ; `dernierReleve` choisit `2026-12-01` parmi `["2026-09-01","2026-12-01"]` ; `lireProvenance` d'un dossier sans fichier lève une erreur nommant le chemin.
- [ ] **Step 2: Vérifier l'échec** — `bun test tests/figees-provenance.test.ts` → FAIL (module absent).
- [ ] **Step 3: Implémenter** `provenance.ts` et le LISEZMOI ; ajouter les trois `SourceId`.
- [ ] **Step 4: Vérifier** — `bun test tests/figees-provenance.test.ts && bun run typecheck` → PASS.
- [ ] **Step 5: Commit** — `feat(figees): convention des données figées et provenance`

### Task 2: Lecture des fichiers de la carte et des montants

**Files:**
- Create: `pipeline/src/figees/montants.ts`, `pipeline/src/figees/carte-marseille.ts`
- Create: `tests/fixtures/figees-bruts/base_extrait.csv` (en-tête complet de `base_10_09_26.csv` + lignes réelles de MAT_SAINT_ANTOINE_CENTRE, ELEM_SOLIDARITE, MAT_SOLIDARITE_I, ELEM_AIR_BEL, MAT_AIR_BEL, ELEM_CHANTERELLE, ELEM_AYGALADES_OASIS, copiées du relevé `.cache/figees/marseille-carte-ecoles/2026-12-01/`)
- Test: `tests/figees-carte.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function lireMontant(s: string | null | undefined): number | null;
  export interface LignePlan { idVille: string; type: "maternelle" | "elementaire" | "primaire"; nom: string; cp: string; lat: number | null; lon: number | null; vague: 1 | 2 | 3 | null; spem: boolean | null; typeGrosTravaux: string | null; livraison: number | null; montantSpem: number | null; lienVille: string | null }
  export interface LigneTravauxVille { idVille: string; annee: 2023 | 2024 | 2025 | 2026; categories: string[]; montant: number | null }
  export function lireCarte(chemin: string): Promise<{ ecoles: LignePlan[]; travaux: LigneTravauxVille[] }>;
  export class ReleveInvalide extends Error {}
  ```
  `ecoles` contient toutes les écoles (une par `ID ECOLE`), Plan Écoles ou non. `travaux` : une ligne par école × année où `intervention<année>` est non vide ; catégories découpées sur `,` comme la Ville, espaces rognés, vides retirés, **doublons consécutifs retirés** (Solidarité 2025 : « Travaux de clôture, Travaux de clôture » → une catégorie ; *décision de conception*).

- [ ] **Step 1: Tests `lireMontant`** — `"14 154 €"`→14154 ; `"11 000 000 €"`→11000000 ; `"62 000,00 €"`→62000 ; `"9M €"`→9000000 ; `""`, `null`, `"€"`→null ; `"0 €"`→0.
- [ ] **Step 2: Tests `lireCarte`** sur `base_extrait.csv` :
  - MAT_SAINT_ANTOINE_CENTRE : travaux `[{annee:2023, categories:["Création de jeux de cour"], montant:14154}, {annee:2026, categories:["Travaux de SSI","Travaux de réaménagement de la cour"], montant:41700}]` ; `vague` null, `spem` false.
  - ELEM_SOLIDARITE : 2023 `["Travaux sur sanitaires"]` 2211 ; 2025 `["Travaux de clôture"]` 100000 ; aucune ligne tirée de `Montantete2025`/`Montanttoussaint25`.
  - MAT_SOLIDARITE_I : `vague` 2, `spem` true, `typeGrosTravaux` « Rénovation / extension », `montantSpem` 9000000.
  - ELEM_AYGALADES_OASIS : `livraison` 2024, `montantSpem` 16000000, `vague` 1.
  - ELEM_CHANTERELLE : une ligne 2025 avec `montant` null.
  - Un texte commençant par `<html` → `ReleveInvalide` dont le message contient « page de vérification ».
  - Un en-tête sans `ID ECOLE` → `ReleveInvalide` nommant la colonne.
- [ ] **Step 3: Vérifier l'échec** — `bun test tests/figees-carte.test.ts` → FAIL.
- [ ] **Step 4: Implémenter** — `lireCarte` prend le chemin du fichier (et non son texte) et le lit avec DuckDB `read_csv(<chemin>, all_varchar=true, header=true)` (`connexion()` de `duck.ts`), qui gère les guillemets doublés et les retours à la ligne des descriptions ; la détection HTML se fait sur les 200 premiers octets avant la lecture ; type déduit de `Type école` (« École maternelle » → maternelle…). Signature : `lireCarte(chemin: string): Promise<{ ecoles: LignePlan[]; travaux: LigneTravauxVille[] }>`.
- [ ] **Step 5: Vérifier** — PASS.
- [ ] **Step 6: Commit** — `feat(figees): lecture des fichiers de la carte des écoles de Marseille`

### Task 3: Rattachement aux UAI

**Files:**
- Create: `pipeline/src/figees/rattachement.ts`
- Create: `tests/fixtures/figees-bruts/ecoles_ville_2024.csv` (5 lignes réelles des jeux « Écoles élémentaires / maternelles 2024 » : SOLIDARITE I 0132611T, ABEILLES, SAINT ANTOINE CENTRE…, colonnes `ETAB_TYPE,ETAB_NOM,ETAB_CODE_UAI,ADR_CODEPOSTAL,LONGITUDE,LATITUDE`)
- Test: `tests/figees-rattachement.test.ts`

**Interfaces:**
- Consumes: `LignePlan` (tâche 2).
- Produces:
  ```ts
  export interface Reference { uai: string; type: "maternelle" | "elementaire" | "primaire"; nom: string; cp: string; lat: number | null; lon: number | null }
  export type Methode = "auto-nom" | "auto-nom-distance" | "manuel" | "aucun";
  export interface Rattachement { cle: string; uai: string | null; methode: Methode; verifie: boolean; distanceM: number | null; nomSource: string; nomReference: string | null }
  export function normaliserNom(s: string): string; // majuscules, sans accents, ponctuation → espace, « SAINT/STE/ST » unifiés, espaces réduits
  export function rapprocher(sources: { cle: string; type: Reference["type"]; nom: string; cp: string; lat: number | null; lon: number | null }[], refs: Reference[], distanceMax?: number /* 150 */): Rattachement[];
  export function fusionner(anciens: Rattachement[], nouveaux: Rattachement[]): Rattachement[]; // une ligne verifie=true ou methode=manuel existante gagne toujours ; tri par cle
  export function lireReferencesVille(csvElementaires: string, csvMaternelles: string): Reference[];
  ```
  Références : les jeux « Écoles élémentaires / maternelles 2024 » de la Ville (UAI, nom au format Ville, coordonnées), plus fiables que l'annuaire pour ces noms ; le repli sur l'annuaire et le pont par l'amiante prévus par la conception sont remplacés par la relecture humaine des cas `aucun` (*décision de plan*).
  Règles : même type et même nom normalisé dans le même code postal → `auto-nom` ; sinon même type à ≤ 150 m avec un nom normalisé dont l'un contient l'autre → `auto-nom-distance` ; sinon `aucun`. Tout résultat automatique sort `verifie: false`.

- [ ] **Step 1: Tests** — « SOLIDARITÉ I » (maternelle, 13015) → `0132611T`, `auto-nom` ; « SAINT-ANTOINE CENTRE » ↔ « SAINT ANTOINE CENTRE » → `auto-nom` ; un nom inconnu à 400 m → `aucun`, `uai` null ; `fusionner` garde `{cle:"X", uai:"A", verifie:true}` face à un nouveau `{cle:"X", uai:"B", verifie:false}` et ajoute une clé nouvelle non vérifiée.
- [ ] **Step 2: Vérifier l'échec**, **Step 3: Implémenter** (distance haversine), **Step 4: Vérifier** → PASS.
- [ ] **Step 5: Commit** — `feat(figees): rattachement des écoles de la Ville aux UAI`

### Task 4: Script du relevé de la carte

**Files:**
- Create: `scripts/figees/releve-marseille-carte.ts`
- Create: `donnees-figees/marseille-carte-ecoles/LISEZMOI.md`
- Test: `tests/figees-releve-carte.test.ts`

**Interfaces:**
- Consumes: tâches 1 à 3 ; `Depot` (`pipeline/src/depot.ts`, `choisirDepot`).
- Produces (fichiers lus par la tâche 6) :
  - `donnees-figees/marseille-carte-ecoles/ecoles.csv` : `id_ville,type,nom,cp,uai,methode,verifie` (commun à tous les relevés)
  - `donnees-figees/marseille-carte-ecoles/releves/<date>/plan.csv` : colonnes de `LignePlan` en snake_case
  - `donnees-figees/marseille-carte-ecoles/releves/<date>/travaux.csv` : `id_ville,annee,categories,montant` (`categories` jointes par ` | `)
  - `donnees-figees/marseille-carte-ecoles/a-relire.csv` : `id_ville,nom,type,cp,uai_propose,nom_reference,methode,distance_m` (non vérifiés seulement)
  - `provenance.json` avec un `Releve` par date.
  - Fonction testable : `export async function releverCarte(o: { depose: string; date: string; sortie: string; depot: Depot; referencesVille: Reference[] }): Promise<{ ecrit: boolean }>`
  - CLI : `bun scripts/figees/releve-marseille-carte.ts 2026-12-01` (télécharge les deux listes « Écoles 2024 » de datasud.fr, URL `https://www.datasud.fr/fr/dataset/datasets/4131/resource/5709/download/` et `…/4130/resource/5248/download/`, dans `.cache/figees/references/`).

- [ ] **Step 1: Tests** (dossier temporaire, `DepotLocal`) :
  - dépôt contenant `base_10_09_26.csv` = fixture de la tâche 2 + les 4 autres fichiers factices → tables écrites, 5 fichiers publiés sous le tag `figee-marseille-carte-ecoles`, `sha256` dans la provenance ;
  - relancé à l'identique → `{ ecrit: false }` et octets des tables inchangés ;
  - `ecoles.csv` préexistant avec une ligne `verifie=true` → conservée ;
  - un fichier déposé HTML → erreur, aucun fichier écrit dans `sortie` ;
  - fichier manquant parmi les cinq → erreur nommant le fichier.
- [ ] **Step 2: Vérifier l'échec**, **Step 3: Implémenter**, **Step 4: Vérifier** → PASS.
- [ ] **Step 5: Commit** — `feat(figees): script de relevé de la carte des écoles de Marseille`

### Task 5: Extraction de l'audit 2019

**Files:**
- Create: `pipeline/src/figees/audit-marseille.ts`, `scripts/figees/marseille-audit-2019.ts`, `donnees-figees/marseille-audit-2019/LISEZMOI.md`
- Create: `tests/fixtures/figees-bruts/synthese_belle_de_mai.txt` et `synthese_abeilles.txt` (sortie de `pdftotext -layout` de `1279_Synthese_Maternelle_Belle_De_Mai.pdf` et `rapport_synthese_1277-Ecole élémentaire-Abeilles.pdf`, URL dans l'index)
- Test: `tests/figees-audit.test.ts`

**Interfaces:**
- Consumes: `rapprocher`, `fusionner`, `lireReferencesVille` (tâche 3), provenance (tâche 1), `Depot`.
- Produces:
  ```ts
  export type FamillePoste = "upep" | "locaux" | "equipement"; // pas « Famille » : nom déjà pris dans shared/src/types.ts
  export interface Poste { code: string; famille: FamillePoste; note: number | null } // null = SO
  export function lireSyntheseSecondFormat(texte: string): { equipement: string; postes: Poste[] };
  export function lireSyntheseQualiconsult(texte: string): { equipement: string; categorie: number | null; effectif: number | null; dateVisite: string | null };
  export function prestataireDuFichier(nom: string): "qualiconsult" | "second" | null; // rapport_synthese_* / rapport_* → qualiconsult ; *_Synthese_* → second ; zip → null
  ```
  Familles : `02A 02B 03 04` → upep ; `05A–05D 07B–07D 08A–08D` → locaux ; le reste (`06A`→`14B`) → equipement.
  Tables écrites : `sites.csv` (`equipement,site,type,arrondissement,adresse,lat,lon,prestataire,date_visite,categorie_erp,effectif,uai,methode,verifie,statut`), `postes.csv` (`equipement,code,famille,note`), `indisponibles.csv` (`arrondissement,site,fichier,url`), `a-relire.csv`, `provenance.json`. `constats.csv` et `reglementaire.csv` ne sont **pas** produits (reportés).
  Script : `bun scripts/figees/marseille-audit-2019.ts` — index `https://www.datasud.fr/fr/dataset/datasets/1935/resource/2405/download/` ; pour chaque fichier, `GET https://documents.e-mrs.fr/alfresco/s/api/node/content/workspace/SpacesStore/<uuid>?a=true&guest=true` sans suivre les redirections : 200 → téléchargé (cache `.cache/figees/marseille-audit-2019/`), archivé ; 302 vers `maintenance.php` → `indisponible` ; seules les synthèses sont lues par `pdftotext`.

- [ ] **Step 1: Tests**
  - Belle de Mai : `equipement` "1279" ; `02A`=4, `02B`=4, `03`=4, `04`=3 (upep) ; `05A`=3.7, `05B`=2.9, `08B`=3 (locaux) ; `06C` et `06D` null ; `09A`=1, `09E`=1, `14B`=4 (equipement) ; au moins 20 postes notés.
  - Abeilles : `equipement` "1277", `categorie` 3, `effectif` 265, `dateVisite` "2019-11-18".
  - `prestataireDuFichier("1279_Synthese_Maternelle_Belle_De_Mai.pdf")` → second ; `"rapport_synthese_1277-Ecole élémentaire-Abeilles.pdf"` → qualiconsult ; `"13001_Abeilles.zip"` → null.
  - Une note hors 1–5 ou SO → erreur (le script classe alors le fichier `indisponible` avec `motif`).
- [ ] **Step 2: Vérifier l'échec**, **Step 3: Implémenter**, **Step 4: Vérifier** → PASS.
- [ ] **Step 5: Commit** — `feat(figees): extraction de l'audit des écoles de Marseille (2019)`

### Task 6: Source amiante et étape DuckDB des données figées

**Files:**
- Modify: `pipeline/src/sources.ts` (entrée `marseille_dta`), `pipeline/src/db.ts` (étape + option `figees`)
- Create: `pipeline/src/figees/etape.ts`, `tests/fixtures/marseille_dta.csv`, `tests/fixtures/figees/` (copie réduite des deux dossiers, rattachée aux écoles des fixtures : `0440202B` Jules-Ferry élémentaire et `0440201A` Les Lilas maternelle, commune `44109`, avec `verifie=true` ; une troisième école `verifie=false` rattachée à `0440104D`)
- Test: `tests/figees-etape.test.ts`

**Interfaces:**
- Produces:
  - Source `marseille_dta` : `api: API_FICHIER`, `url: "https://www.datasud.fr/fr/dataset/datasets/4129/resource/5246/download/"`, producteur « Ville de Marseille », titre « Diagnostic technique amiante des écoles », `pageUrl` data.gouv du jeu, `colonnesRequises: ["ETAB_CODE_UAI","ETAB_BATIMENT","DTA_ANNEE","DTA_URL"]`, `referentiel: true`, `millesimeLe: "2024-10-22"`.
  - `OptionsOuverture.figees?: string` (défaut `DOSSIER_FIGEES`) ; étape `etapeFigees` ajoutée en fin de `ETAPES`, qui crée :
    `fg_carte_ecoles` (ecoles.csv), `fg_carte_plan` et `fg_carte_travaux` (**dernier relevé**), `fg_audit_sites`, `fg_audit_postes`, `amiante` (`uai, batiment, annee, fiche_url` depuis `src_marseille_dta`) — tables vides typées si un dossier manque.
- [ ] **Step 1: Tests** — `dbTest()` : `fg_carte_travaux` lit le dernier relevé de la fixture (deux relevés présents, le plus récent gagne) ; `amiante` a l'UAI en majuscules et l'année en entier ; dossier figé absent → tables vides, pas d'erreur ; test existant `sources` (registre complet) toujours vert.
- [ ] **Step 2: Vérifier l'échec**, **Step 3: Implémenter**, **Step 4: Vérifier** — `bun test tests/figees-etape.test.ts tests/collect.test.ts` → PASS.
- [ ] **Step 5: Commit** — `feat(marseille): source amiante et étape des données figées`

### Task 7: Bloc école et synthèse de la commune (pipeline)

**Files:**
- Create: `pipeline/src/marseille.ts`
- Modify: `shared/src/types.ts` (`EcoleVille`, `Fiche.ecoleVille`), `shared/src/donnees.ts` (`SyntheseEcolesVille`, `DonneesTerritoire.ecolesVille`), `pipeline/src/fiches.ts` (attache + `sourcesUtilisees`), `pipeline/src/territoires.ts` (page commune)
- Test: `tests/marseille.test.ts`

**Interfaces:**
- Consumes: tables de la tâche 6, `lireProvenance` (tâche 1).
- Produces:
  ```ts
  export interface EcoleVille {
    releveLe: string; lienVille: string | null;
    plan: { vague: 1 | 2 | 3; spem: boolean | null; typeGrosTravaux: string | null; livraison: number | null; montant: number | null } | null;
    travaux: { annee: number; categories: string[]; montant: number | null }[]; // années croissantes
    audit: { dateVisite: string | null; prestataire: "qualiconsult" | "second"; familles: { famille: "upep" | "locaux" | "equipement"; moyenne: number | null }[]; critiques: { code: string; libelle: string; note: number }[]; archive: string | null; origine: string; indisponible: boolean } | null;
    amiante: { batiment: string | null; annee: number | null; ficheUrl: string }[];
  }
  // Fiche.ecoleVille?: EcoleVille — écoles publiques seulement, si au moins une des quatre parties existe
  export interface SyntheseEcolesVille {
    releveLe: string;
    travaux: { annee: number; ecoles: number; montant: number; sansMontant: number; parArrondissement: { cp: string; ecoles: number; montant: number }[]; categories: { categorie: string; ecoles: number }[] }[];
    plan: { vague: 1 | 2 | 3; ecoles: number; projets: number; montant: number; projetsChiffres: number; parArrondissement: { cp: string; ecoles: number }[] }[];
    audit: { sites: number; extraits: number; indisponibles: number; parArrondissement: { arrondissement: string; extraits: number; indisponibles: number }[] };
  }
  export async function calculerEcolesVille(db: Db, figees: string): Promise<Map<string, EcoleVille>>;
  export async function syntheseEcolesVille(db: Db, figees: string): Promise<{ commune: string; synthese: SyntheseEcolesVille } | null>;
  ```
  Règles : `critiques` = postes notés ≤ 2 (moyenne ≤ 2,0 pour les locaux du second format), triés par note puis code ; libellés des postes `02A…14B` dans `shared/src/libelles.ts` (`LIBELLES_POSTES_AUDIT`) ; `familles` vide pour Qualiconsult (synthèse en images). La synthèse porte sur **toutes** les lignes de la carte, rattachées ou non ; `projets` et `montant` du plan dédupliqués par (nom normalisé sans type, montant, vague) ; `sansMontant` = écoles avec intervention sans montant. `sourcesUtilisees` note `figee_marseille_carte_ecoles` / `figee_marseille_audit_2019` (SourceRef construit depuis la provenance : `collecteLe` = date du relevé, `brutUrl` = page de la release) et `marseille_dta`.

- [ ] **Step 1: Tests** sur les fixtures de la tâche 6 :
  - `0440202B` a `travaux` 2023 et 2026 avec les montants de la fixture, `plan` présent ; `0440104D` (non vérifié) n'a pas `ecoleVille` ;
  - une école privée des fixtures n'a jamais `ecoleVille` ;
  - synthèse : deux lignes de plan au même montant et même nom de groupe → `projets` 1, montant compté une fois ;
  - une intervention sans montant → `ecoles` +1, `sansMontant` +1, `montant` inchangé ;
  - `critiques` contient `09A` note 1 avec son libellé.
- [ ] **Step 2: Vérifier l'échec**, **Step 3: Implémenter**, **Step 4: Vérifier** → `bun test tests/marseille.test.ts tests/fiches.test.ts` PASS.
- [ ] **Step 5: Commit** — `feat(marseille): bloc école et synthèse communale`

### Task 8: Affichage, Sources et Méthode

**Files:**
- Create: `site/src/components/BlocEcoleVille.astro`, `site/src/components/BlocEcolesVilleTerritoire.astro`
- Modify: `site/src/components/FicheEcole.astro` (onglet `o-batiment`, libellé `LO.batiment`, avant « Alentours »), `site/src/components/Territoire.astro` (onglet `o-ecoles-ville`, libellé `LO.travauxEcoles` = « Travaux des écoles »), `shared/src/libelles.ts` (`LIBELLES_ECOLE_VILLE`, `LIBELLES_POSTES_AUDIT`, `LO.travauxEcoles`), `site/src/pages/sources.astro`, `site/src/pages/methode.astro` (section `#marseille`), `tests/site.ts` (option `figees` vers `tests/fixtures/figees`)
- Test: `tests/site-marseille.test.ts`

**Interfaces:**
- Consumes: `Fiche.ecoleVille`, `DonneesTerritoire.ecolesVille` (tâche 7).

Contenu (spec §7) : fiche — Plan Écoles (vague, type, SPEM ou Ville, livraison, « montant indiqué par la Ville »), « Travaux réalisés en <année> » par année avec catégories et montant ou « Non communiqué », date du relevé (« relevé le 1er décembre 2026 sur marseille.fr »), audit (« État constaté lors de l'audit de la Ville, visite du JJ/MM/AAAA ; des travaux ont pu être faits depuis », moyennes par famille, postes critiques, liens archive et origine, ou « rapport indisponible sur le serveur de la Ville »), amiante (année, lien). Commune — travaux par année (écoles, montant, écoles sans montant), par arrondissement, catégories les plus fréquentes ; Plan Écoles par vague (écoles, projets, montant des projets chiffrés « N projets chiffrés sur M ») ; couverture de l'audit ; chiffres officiels cités et datés (1,5 Md€, 188 écoles ; 843 criticités, 67 % traitées au 16/02/2021).

- [ ] **Step 1: Tests** (HTML du site d'essai) :
  - `etablissement/0440202B` section `#ecole-ville` : contient « Travaux réalisés en 2023 », le montant de la fixture formaté, « Non communiqué » pour l'année sans montant, « relevé le », « Vague » ;
  - `etablissement/0440104D` : pas de section `#ecole-ville`, pas d'onglet `o-batiment` ;
  - page commune `44109` : onglet « Travaux des écoles », total d'une année et « projets chiffrés » ;
  - page Sources : « Ville de Marseille » et le titre des deux jeux figés ;
  - page Méthode : `#marseille` contient « 1 à 5 » (échelle des notes) et « relevés ».
- [ ] **Step 2: Vérifier l'échec**, **Step 3: Implémenter**, **Step 4: Vérifier** — `bun test tests/site-marseille.test.ts` puis `bun test` (tout) → PASS ; `bun run typecheck` → 0 erreur.
- [ ] **Step 5: Commit** — `feat(site): travaux et état des écoles de Marseille`

### Task 9: Premier relevé réel, relecture et recette (avec le porteur)

**Files:**
- Create/Modify: `donnees-figees/marseille-carte-ecoles/**`, `donnees-figees/marseille-audit-2019/**`
- Modify: `docs/marseille/audit-2019-liens-indisponibles.csv` (remplacé par `donnees-figees/marseille-audit-2019/indisponibles.csv`, lien mis à jour dans `docs/marseille/demandes-ville-de-marseille.md`)

- [ ] **Step 1:** `bun scripts/figees/releve-marseille-carte.ts 2026-12-01` (relevé déjà déposé) → tables écrites, 5 fichiers dans la release `figee-marseille-carte-ecoles`.
- [ ] **Step 2:** `bun scripts/figees/marseille-audit-2019.ts` (en arrière-plan, ~30 min avec les pauses) → attendu : ≈ 167 fichiers archivés, 1 330 indisponibles, ≈ 76 synthèses du second format extraites.
- [ ] **Step 3: Relecture avec le porteur** des deux `a-relire.csv` ; passer les lignes validées à `verifie=true` (corrections en `methode=manuel`) ; relancer les deux scripts → `a-relire.csv` ne contient plus que les refus.
- [ ] **Step 4:** `bun run collect` (source `marseille_dta`) puis `bun run build` → build vert, garde-fous verts.
- [ ] **Step 5: Recette** — pour Saint-Antoine Centre maternelle, Solidarité élémentaire, Aygalades-Oasis : années, catégories et montants identiques à la fiche marseille.fr (captures du porteur) ; total 2024 de la page Marseille ≈ 37,0 M€ sur 423 écoles.
- [ ] **Step 6: Commit** — `data(marseille): relevé du 2026-12-01 et audit 2019`
