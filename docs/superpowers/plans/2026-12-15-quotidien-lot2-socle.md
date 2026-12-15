# Quotidien — lot 2 : socle de l'appli — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire tourner Quotidien en rendu serveur, avec sa base D1 alimentée par les référentiels. On doit pouvoir chercher une école et ouvrir sa fiche publique, calculée par les règles du lot 1. Le déploiement sur `quotidien.observatoireeducation.fr` doit être prêt, mais c'est le porteur qui le lance.

**Architecture:**
- Le paquet `@obs/quotidien` devient une application Astro en sortie `server` avec l'adaptateur `@astrojs/cloudflare` (v15, Astro 7.4). La configuration Cloudflare vit dans `quotidien/cloudflare.config.ts` et passe par la CLI `cf`, pas par Wrangler. Le `wrangler.jsonc` racine reste celui de l'observatoire.
- L'accès aux données passe par une petite interface `Base`, compatible avec D1. En production, elle est branchée sur le binding `DB`. Dans les tests, elle est branchée sur `bun:sqlite`.
- Les référentiels sont produits par un script qui lit les fiches construites par l'observatoire (`site/data/`) et le calendrier scolaire de l'API, puis écrit un fichier SQL qu'on applique à D1.

**Tech Stack:** Astro 7.4, `@astrojs/cloudflare` 15, CLI `cf` (Node ≥ 22.18, pas Bun), Cloudflare D1, Bun 1.4.5 pour les tests et les scripts, `bun:sqlite` en test.

**Spec:** `docs/superpowers/specs/2026-12-15-quotidien-design.md` (sections 6, 7, 8). Ce lot s'appuie sur le lot 1 : `quotidien/src/regles/` (dates, feries, calendrier, types-constat, fusion, fiche).

## Global Constraints

- Les règles du lot 1 ne changent pas, sauf à la tâche 1 (nombre de classes fini). Toute la logique de calcul passe par `fusionner` puis `chiffresFiche`.
- Les fichiers de `quotidien/src/regles/` gardent des imports relatifs. Le reste de `quotidien/` peut importer `@obs/shared/*`.
- Une fiche publique n'affiche que des totaux, jamais une classe, une matière ni un motif. Un chiffre `null` s'affiche « — » avec « pas assez de constats confirmés ». Un masque « petite-ecole » s'affiche « non publié (moins de 3 classes) ». Chaque chiffre porte la mention « au minimum ».
- Pas de liste ni de carte d'établissements : la recherche renvoie au plus **10** résultats et exige au moins **3** caractères. Elle ne propose aucun tri autre qu'alphabétique et aucune page « tous les établissements ».
- Périmètre : familles `maternelle`, `elementaire`, `primaire` (degré `premier`) et `college`, `legt`, `lp`, `lpo`, `erea` (degré `second`), publics et privés sous contrat, ni fermés ni disparus. Sont exclus : `cfa`, `mfr`, et les collectivités d'outre-mer (départements `975`, `986`, `987`, `988`), dont les jours fériés ne sont pas modélisés.
- Territoire férié : départements `57`, `67` et `68` → `alsace-moselle` ; `971` guadeloupe ; `972` martinique ; `973` guyane ; `974` reunion ; `976` mayotte ; tous les autres → `metropole`.
- Le calendrier scolaire est rattaché par le champ `location` du jeu `fr-en-calendrier-scolaire`, qui porte le nom de l'académie (`Nantes`, `Corse`, `Guadeloupe`, `Réunion`…). Seules les lignes dont `population` vaut `-` ou `Élèves` sont gardées.
- Binding D1 : `DB`. Worker : `quotidien`. Domaine : `quotidien.observatoireeducation.fr`.
- Aucune action distante (création de base, migration distante, déploiement, DNS) n'est lancée pendant l'exécution du plan : elle est décrite dans `quotidien/README.md`, et c'est le porteur qui la lance.
- Pages en français, avec `obs.css` de l'observatoire (`site/src/styles/obs.css`) importé tel quel, sans copie.

**Précisions apportées par ce plan à la conception** (des choix du plan, à signaler au porteur) :
- **Nombre de classes au second degré** : l'open data ne le publie pas (vérifié sur les jeux d'effectifs des collèges et des lycées). On retient un minorant : le nombre de niveaux qui ont au moins un élève (`eleves.niveaux`), soit 4 pour un collège complet. Ce nombre ne sert qu'au masque « moins de 3 classes ». Au second degré, la fermeture totale n'est jamais multipliée par le nombre de classes.
- **Calendrier scolaire** : il est lu directement depuis l'API par le script des référentiels, sans passer par une nouvelle source de la collecte. Le jeu est petit, et il ne sert ni aux pages ni aux archives de l'observatoire.
- **Année scolaire d'une fiche** : bornée par les vraies dates du calendrier de l'académie. Elle commence le jour de la rentrée (fin exclue des dernières « Vacances d'Été » terminées) et finit au début des vacances d'été suivantes. Les cases hors de cette période ne comptent pas. Si l'une des deux bornes manque dans le calendrier, aucun chiffre n'est publié.
- **Reporté au lot 4 (saisie)** : la quantité obligatoire dans le formulaire, y compris pour un « moi aussi », et les listes de classes fixes. Ce lot ne crée aucun formulaire de saisie.

## Review Focus

1. **Établissement absent, fermé ou hors périmètre** (`/e/0000000X/`, un CFA, un UAI fermé) : réponse 404 avec un lien vers la recherche, jamais une fiche vide.
2. **Académie sans calendrier** (libellé non trouvé dans `location`) : la fiche s'affiche quand même. Toutes les cases sont traitées comme hors calendrier, donc rien n'est compté, et le script des référentiels signale cette académie au journal. Test : tâche 4.
3. **Recherche avec apostrophes, accents ou casse** (« saint-exupéry », « L'Isle ») : la recherche ignore les accents et la casse. Une requête SQL est toujours paramétrée, jamais concaténée. Test : tâche 4.
4. **Requête de recherche trop courte ou vide** : aucun appel à la base, la page reste sur le formulaire. Test : tâche 5.
5. **Nombre de classes non fini, nul ou négatif** venant des fiches : l'école est traitée comme si le nombre de classes était inconnu, donc masquée. Test : tâche 1.

---

### Task 1 : ligne de référentiel d'un établissement

**Files:**
- Create: `quotidien/src/referentiel/etablissement.ts`
- Modify: `quotidien/src/regles/fiche.ts` (au début de `chiffresFiche`, le nombre de classes doit être fini **et** > 0, sinon il vaut `null`)
- Test: `tests/quotidien/referentiel-etablissement.test.ts`. Fixtures dans `tests/fixtures/quotidien/fiches/` : des extraits réduits aux champs utilisés, écrits à la main d'après de vraies fiches de `site/data/fiches/` (une maternelle, un collège, un LPO avec internat, un établissement de Moselle, un de La Réunion, un CFA, un établissement fermé).

**Interfaces:**
- Consumes: `Degre` (`regles/types-constat.ts`), `Territoire` (`regles/feries.ts`)
- Produces:
  - `interface FicheSource { uai: string; nom: string; famille: string; secteur: string; dep: string; acaLibelle: string; commune: string; codeCommune: string | null; internat: boolean | null; fermeLe: string | null; disparuLe: string | null; classes?: { total: number | null } | null; eleves?: { niveaux?: { eleves: number | null }[] } | null }`
  - `interface LigneEtablissement { uai: string; nom: string; nomRecherche: string; commune: string; codeCommune: string | null; dep: string; academie: string; degre: Degre; famille: string; secteur: string; internat: boolean; nbClasses: number | null; territoire: Territoire }`
  - `ligneEtablissement(f: FicheSource): LigneEtablissement | null` (`null` hors périmètre)
  - `normaliserRecherche(s: string): string` : minuscules, sans accents (NFD sans diacritiques), apostrophes et tirets remplacés par des espaces, espaces multiples réduits

- [ ] **Step 1 : tests qui échouent.** Écrire les tests suivants :
  - maternelle avec `classes.total = 2` → degré `premier`, `nbClasses` 2 ;
  - collège dont les 4 niveaux ont des élèves → `nbClasses` 4 ;
  - LPO sans niveaux → `nbClasses` null ;
  - établissement de Moselle → territoire `alsace-moselle` ; de La Réunion → `reunion` ;
  - CFA, établissement fermé (`fermeLe` non nul) et département `987` → `null` ;
  - `classes.total` à `0`, `-1` ou `Infinity` → `nbClasses` null ;
  - `normaliserRecherche("Collège Saint-Exupéry")` vaut `"college saint exupery"` ; `normaliserRecherche("L'Isle-d'Abeau")` vaut `"l isle d abeau"` ;
  - dans `tests/quotidien/fiche.test.ts`, `nbClasses: Infinity` avec une absence confirmée donne `{ masque: "petite-ecole" }`.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/referentiel-etablissement.test.ts tests/quotidien/fiche.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** `ligneEtablissement` et `normaliserRecherche`, puis corriger `chiffresFiche` avec `Number.isFinite(n) && n > 0`.
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): ligne de référentiel d'un établissement`

### Task 2 : schéma D1, base de test et SQL du référentiel

**Files:**
- Create: `quotidien/migrations/0001_socle.sql`, `quotidien/src/serveur/base.ts`, `quotidien/src/referentiel/sql.ts`, `tests/quotidien/aide-base.ts`
- Test: `tests/quotidien/referentiel-sql.test.ts`

**Interfaces:**
- Consumes: `LigneEtablissement` (tâche 1), `PeriodeVacances` (`regles/calendrier.ts`)
- Produces:
  - `quotidien/src/serveur/base.ts` : `interface Base { prepare(sql: string): Requete }` et `interface Requete { bind(...valeurs: unknown[]): Requete; all<T>(): Promise<{ results: T[] }>; first<T>(): Promise<T | null>; run(): Promise<unknown> }`. C'est le sous-ensemble de `D1Database` qu'on utilise, si bien qu'un `D1Database` satisfait `Base` sans adaptateur.
  - `tests/quotidien/aide-base.ts` : `baseDeTest(): Base` (bun:sqlite en mémoire, schéma `0001_socle.sql` appliqué, `?` positionnels, mêmes formes de retour que D1).
  - `interface VacancesAcademie { academie: string; periodes: PeriodeVacances[] }`
  - `sqlReferentiel(lignes: LigneEtablissement[], vacances: VacancesAcademie[]): string` : un script SQL complet et idempotent. Il vide les tables `etablissements` et `vacances` puis les remplit, par lots de 500 lignes au plus par `INSERT`. Les valeurs sont échappées : une apostrophe devient deux apostrophes.

Schéma `0001_socle.sql` :

```sql
create table etablissements (
  uai text primary key, nom text not null, nom_recherche text not null, commune text not null, code_commune text,
  dep text not null, academie text not null, degre text not null check (degre in ('premier','second')),
  famille text not null, secteur text not null, internat integer not null, nb_classes integer, territoire text not null
);
create index etablissements_recherche on etablissements (nom_recherche);
create table vacances (academie text not null, debut text not null, fin_exclue text not null, libelle text not null);
create index vacances_academie on vacances (academie);
create table constats (
  id text primary key, uai text not null references etablissements (uai), type text not null,
  degre text not null, classe text, matiere text, motif text, cree_le text not null
);
create index constats_uai on constats (uai);
create table declarations (
  constat_id text not null references constats (id), compte text not null, personnel integer not null,
  cases text not null, quantite real, cree_le text not null, modifie_le text not null,
  primary key (constat_id, compte)
);
```

(`cases` est un tableau JSON de clés de case. `compte` est un identifiant opaque ; la table des comptes arrive au lot 3.)

- [ ] **Step 1 : tests qui échouent.**
  - `sqlReferentiel` sur deux lignes, dont une avec un nom contenant une apostrophe, et une académie avec deux périodes. Le script appliqué à `baseDeTest()` donne 2 établissements et 2 périodes, et le nom avec apostrophe est relu à l'identique.
  - Appliqué deux fois de suite, il donne toujours 2 lignes (idempotence).
  - 1 200 lignes donnent au moins 3 `INSERT into etablissements`.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/referentiel-sql.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** le schéma, `Base`, `baseDeTest` et `sqlReferentiel`.
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): schéma D1 et SQL du référentiel`

### Task 3 : script des référentiels (fiches + calendrier)

**Files:**
- Create: `quotidien/scripts/referentiel.ts`, `quotidien/src/referentiel/calendrier-api.ts`
- Modify: `package.json` racine (script `"quotidien:referentiel": "bun quotidien/scripts/referentiel.ts"`)
- Test: `tests/quotidien/calendrier-api.test.ts` (fixture `tests/fixtures/quotidien/calendrier-nantes-2026-2027.json`, déjà là)

**Interfaces:**
- Consumes: `ligneEtablissement`, `sqlReferentiel`, `VacancesAcademie` (tâches 1 et 2) ; `periodesVacances`, `LigneCalendrier` (`regles/calendrier.ts`)
- Produces:
  - `vacancesParAcademie(lignes: LigneCalendrier[]): VacancesAcademie[]` : regroupe par `location` et applique `periodesVacances`.
  - `telechargerCalendrier(annees: string[], f?: typeof fetch): Promise<LigneCalendrier[]>` : appelle `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/exports/json?where=annee_scolaire in (…)` en une seule requête, sur l'année précédente, l'année en cours et la suivante. Les vacances d'été de l'année précédente donnent la date de rentrée.
  - Le script, lancé depuis la racine après `bun run data` : il lit `site/data/index.json` puis chaque `site/data/fiches/<uai>.json` du périmètre. Il écrit `.cache/quotidien/referentiel.sql`, puis affiche au journal le nombre d'établissements par degré et la liste des académies d'établissements absentes du calendrier. Il s'arrête en erreur si moins de 40 000 établissements sont retenus (garde-fou contre des données partielles).

- [ ] **Step 1 : tests qui échouent.**
  - Sur la fixture, `vacancesParAcademie` donne une académie `Nantes` avec 6 périodes (la ligne `Enseignants` est écartée).
  - `telechargerCalendrier` reçoit un `fetch` factice qui renvoie la fixture. On vérifie que l'URL contient `annee_scolaire` et les deux années, et que les lignes sont rendues telles quelles.
- [ ] **Step 2 : vérifier l'échec**, puis **Step 3 : implémenter** les deux fonctions et le script.
- [ ] **Step 4 : vérifier**
  - `bun test tests/quotidien`, attendu : PASS.
  - Puis, sur le poste qui a `site/data` : `bun run quotidien:referentiel`. Attendu : un fichier SQL, environ 63 000 établissements au journal (ordre de grandeur, à reporter dans le rapport) et une liste d'académies manquantes vide. Sinon, ajouter au code une table de correspondance explicite `acaLibelle → location`, testée.
- [ ] **Step 5 : commit** : `feat(quotidien): script des référentiels`

### Task 4 : lecture d'une fiche depuis la base

**Files:**
- Create: `quotidien/src/serveur/depot.ts`, `quotidien/src/serveur/fiche-etablissement.ts`
- Test: `tests/quotidien/depot.test.ts`

**Interfaces:**
- Consumes: `Base`, `baseDeTest` (tâche 2) ; `fusionner`, `Constat`, `Declaration` (`regles/fusion.ts`) ; `chiffresFiche`, `ChiffresFiche` (`regles/fiche.ts`) ; `ContexteCalendrier`, `PeriodeVacances` (`regles/calendrier.ts`) ; `normaliserRecherche` (tâche 1)
- Produces:
  - `chercherEtablissements(db: Base, q: string): Promise<{ uai: string; nom: string; commune: string }[]>` : à partir de 3 caractères normalisés, `nom_recherche like ?` sur chaque mot (tous les mots doivent figurer), 10 résultats au plus, triés par nom. En dessous de 3 caractères : `[]`, sans requête.
  - `etablissement(db: Base, uai: string): Promise<LigneEtablissement | null>`
  - `anneeScolaire(vacances: PeriodeVacances[], aujourdhui: string): { debut: string; finExclue: string; libelle: string } | null` : les périodes de libellé « Vacances d'Été » de l'académie bornent l'année. `debut` est la plus grande `finExclue` d'un été inférieure ou égale à `aujourdhui`, c'est-à-dire la rentrée. `finExclue` est le `debut` de l'été suivant. `libelle` vaut `AAAA-AAAA`, d'après l'année de `debut`. La fonction renvoie `null` s'il manque l'une des deux bornes. Exemple pour Nantes au 15 décembre 2026, avec l'été 2026 (fin exclue le 1er septembre 2026, jour de la rentrée) et l'été 2027 (début le 3 juillet 2027) : `{ debut: "2026-09-01", finExclue: "2027-07-03", libelle: "2026-2027" }`. Pendant les vacances d'été, le 20 juillet 2027 par exemple, c'est l'année qui vient de finir qui s'affiche : `debut` vaut 2026-09-01 et `finExclue` 2027-07-03.
  - `ficheEtablissement(db: Base, uai: string, aujourdhui: string): Promise<{ etablissement: LigneEtablissement; annee: string; chiffres: ChiffresFiche } | null>`. Elle :
    - lit l'établissement, ses vacances et ses constats avec leurs déclarations (`cases` décodées en JSON) ;
    - construit le `ContexteCalendrier` (`samediMatin: false`) et applique `fusionner` à chaque constat ;
    - ne garde que les cases de l'année scolaire ;
    - si l'académie n'a aucune période de vacances en base, ou si `anneeScolaire` renvoie `null`, renvoie des chiffres tous à `null` sans appeler `fusionner` ;
    - applique `chiffresFiche`.

- [ ] **Step 1 : tests qui échouent** (sur `baseDeTest()` alimentée par `sqlReferentiel`, plus des constats et déclarations insérés à la main).
  - Recherche : « saint exupery » et « SAINT-EXUPÉRY » trouvent « Collège Saint-Exupéry ». « sa » ne déclenche aucune requête. Une recherche qui couvre plus de 10 établissements en rend 10. Une requête qui contient `'` ne lève pas d'erreur.
  - Fiche : un collège de Nantes avec une absence `prof-absent` confirmée par deux comptes (le 14 décembre 2026, 4 h et 6 h) donne `heuresPerdues` `{ valeur: 4 }` au 15 décembre 2026. Les autres familles sont à `null`.
  - Une case du 10 juin 2026 (année précédente) n'est pas comptée en 2026-2027.
  - `anneeScolaire` : l'exemple de Nantes (15 décembre 2026 et 20 juillet 2027) ; sans l'été suivant en base → `null`. La fixture `calendrier-nantes-2026-2027.json` est complétée par la ligne « Vacances d'Été » `Élèves` de 2025-2026, prise sur l'API.
  - Un établissement d'une académie sans vacances en base : la fiche est rendue avec tous ses chiffres à `null`, même avec une absence confirmée un mardi de décembre. Sans calendrier, on ne sait pas quels jours sont des jours de classe : on ne compte rien plutôt que de compter des vacances.
  - Un UAI inconnu donne `null`.
- [ ] **Step 2 : vérifier l'échec**, puis **Step 3 : implémenter**.
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): lecture d'une fiche depuis la base`

### Task 5 : application Astro (recherche, fiche, méthode)

**Files:**
- Create: `quotidien/astro.config.mjs`, `quotidien/cloudflare.config.ts`, `quotidien/src/env.d.ts`, `quotidien/src/layouts/Page.astro`, `quotidien/src/components/Chiffres.astro`, `quotidien/src/pages/index.astro`, `quotidien/src/pages/e/[uai].astro`, `quotidien/src/pages/methode.astro`, `quotidien/src/pages/404.astro`
- Modify: `quotidien/package.json` (dépendances `astro` ^7.4, `@astrojs/cloudflare` ^15, `cf` ; scripts `dev`, `build`), `tsconfig.json` si nécessaire pour les `.astro`
- Test: `tests/quotidien/pages.test.ts`

**Interfaces:**
- Consumes: `chercherEtablissements`, `ficheEtablissement` (tâche 4) ; `ChiffresFiche` (lot 1) ; binding `DB`, lu avec `import { env } from "cloudflare:workers"` (documentation de l'adaptateur v15)
- Produces:
  - `Chiffres.astro` (props : `chiffres: ChiffresFiche`, `degre: Degre`). Il affiche une ligne par famille, dans l'ordre de la maquette de la conception (§ 6.1) :
    - **valeur** : « ≥ N h », « ≥ N demi-journées », « ≥ N jours avec un constat », « ≥ N trajets non assurés » ou « ≥ N nuits avec un constat » ;
    - **null** : « — pas assez de constats confirmés » ;
    - **masque** : « non publié (moins de 3 classes) » ;
    - **températures** : « dont froid : relevé le plus chaud N °C » et « dont chaud : relevé le plus frais N °C », seulement si elles ne sont pas `null` ;
    - la ligne des fermetures totales n'apparaît que si elle n'est pas `null`.
  - `/` : formulaire GET `q`, avec rendu serveur des résultats (lien vers `/e/<uai>/`). Pas de JavaScript.
  - `/e/[uai]/` : en-tête (nom, commune), puis « Constats du quotidien · année AAAA-AAAA · au minimum », puis `Chiffres`, puis la phrase sur la confirmation et les liens « Méthode » et « Signaler un problème ». Ce dernier lien est désactivé et marqué « bientôt » : la saisie arrive au lot 4. Réponse 404 si `ficheEtablissement` renvoie `null`. En-tête `Cache-Control: public, max-age=300`.
  - `/methode/` : page prérendue (`export const prerender = true`) qui reprend en langage simple les sections 4.3 et 4.4 de la conception et les précisions de ce plan.
  - `cloudflare.config.ts` : worker `quotidien`, binding D1 `DB` (nom de base `quotidien`), domaine personnalisé `quotidien.observatoireeducation.fr`. La forme exacte de `defineConfig`, `bindings.d1` et des routes est à prendre dans https://developers.cloudflare.com/cf/projects/cloudflare-config/index.md, pas de mémoire.

- [ ] **Step 1 : tests qui échouent.** Rendre `Chiffres.astro` avec le Container API d'Astro (`experimental_AstroContainer` ou son équivalent stable en 7.4, à vérifier dans la documentation Astro) pour trois jeux de chiffres :
  - collège avec `heuresPerdues { valeur: 312 }` → contient « ≥ 312 h » et « au minimum » ;
  - école avec `{ masque: "petite-ecole" }` → contient « non publié (moins de 3 classes) » et ne contient aucun nombre d'heures ;
  - tout `null` → 6 occurrences de « pas assez de constats confirmés » et aucun « 0 ».
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/pages.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** la configuration, la mise en page (qui importe `../../../site/src/styles/obs.css`), les composants et les pages.
- [ ] **Step 4 : vérifier**
  - `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
  - `cd quotidien && npx astro build`, attendu : build réussi.
  - Base locale : `npx cf d1 migrations apply DB --local`, puis `npx cf d1 raw DB --local --file ../.cache/quotidien/referentiel.sql` (commandes à confirmer avec `npx cf cli search` et `--help`).
  - Démarrer `npx cf dev`, puis vérifier dans le navigateur :
    - une recherche « jules ferry » ;
    - une fiche (tirets partout, puisqu'il n'y a aucun constat) ;
    - `/e/0000000X/` en 404 ;
    - `/methode/` ;
    - le rendu à 375 px de large.
- [ ] **Step 5 : commit** : `feat(quotidien): application Astro, recherche et fiche`

### Task 6 : déploiement prêt, lancé par le porteur

**Files:**
- Create: `.github/workflows/quotidien.yml`, `quotidien/README.md`
- Modify: `.github/workflows/tests.yml` (ajout de `cd quotidien && npx astro build` après les tests)

**Interfaces:**
- Produces:
  - `quotidien.yml` : se déclenche sur un push vers `main` qui touche `quotidien/**`, `shared/**` ou `site/src/styles/obs.css`, et sur `workflow_dispatch`. Il ne fait rien si la variable de dépôt `QUOTIDIEN_ACTIF` ne vaut pas `true`. Étapes : `setup-bun` 1.4.5 et `setup-node` 22, `bun install --frozen-lockfile`, `bun test tests/quotidien`, puis `cd quotidien && npx cf deploy` avec `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`, les secrets déjà utilisés par `publication.yml`. Il partage le groupe de concurrence `quotidien`.
  - `quotidien/README.md` : les étapes que lance le porteur, dans l'ordre, avec les commandes `cf` vérifiées par `--help` :
    1. créer la base D1 `quotidien` ;
    2. appliquer les migrations à distance ;
    3. générer puis appliquer le référentiel à distance (`bun run quotidien:referentiel`) ;
    4. premier déploiement ;
    5. vérifier le domaine `quotidien.observatoireeducation.fr` ;
    6. passer `QUOTIDIEN_ACTIF` à `true`.

    Le README indique aussi comment rafraîchir le référentiel. Ce n'est pas automatisé dans ce lot : c'est manuel, après une publication de l'observatoire.

- [ ] **Step 1 : écrire** le workflow et le README. Vérifier les commandes avec `npx cf cli search "<tâche>"` et `npx cf <commande> --help` (ou `--dry-run`), sans les lancer à distance.
- [ ] **Step 2 : vérifier**
  - `bun run typecheck && bun test`, attendu : PASS.
  - Validation YAML : `bunx yaml-lint .github/workflows/quotidien.yml` ou `ruby -ryaml -e 'YAML.load_file(ARGV[0])' .github/workflows/quotidien.yml`, sans erreur.
- [ ] **Step 3 : commit** : `ci(quotidien): déploiement manuel prêt et documentation`
