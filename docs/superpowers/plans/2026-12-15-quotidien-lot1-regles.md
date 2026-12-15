# Quotidien — lot 1 : règles de calcul — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Écrire et tester le cœur de Quotidien, en TypeScript pur, sans base ni interface. Il couvre le calendrier des jours de classe, les cases cochables de la grille, la fusion des déclarations selon le principe de minoration et les chiffres d'une fiche.

**Architecture:** Un nouvel espace de travail `quotidien/` (paquet `@obs/quotidien`), dont ce lot ne remplit que `quotidien/src/regles/`. Ce sont des fonctions pures, sans entrée-sortie, qui manipulent des dates ISO `AAAA-MM-JJ` et que les lots suivants (Worker, D1, Astro) appelleront telles quelles. Les tests sont dans `tests/quotidien/`, lancés par `bun test` comme le reste du dépôt.

**Tech Stack:** TypeScript strict (tsconfig racine), Bun 1.4.5 (`bun test`), aucune dépendance nouvelle.

**Spec:** `docs/superpowers/specs/2026-12-15-quotidien-design.md`

## Découpage en lots (un plan par lot)

1. **Règles de calcul** : ce plan.
2. **Socle de l'appli** : Astro en rendu serveur sur un Worker `quotidien` et le sous-domaine, schéma D1. Ajout de la source calendrier scolaire à la collecte et chargement des référentiels (annuaire, effectifs, nombre de classes, calendrier) dans D1. Fiche publique en lecture et job de déploiement.
3. **Comptes** : lien par e-mail et Turnstile, messageries jetables refusées, adresses chiffrées avec empreinte HMAC. Rattachements (5 au plus, un remplacement par an) et personnel académique (2 rattachements au plus, dans son académie).
4. **Saisie** : grille calendrier tactile, formulaires par type, « moi aussi », « Mes constats ».
5. **Fiches et territoires** : fiche complète, territoires avec taux de couverture, page Méthode, QR codes.
6. **Appli installable et messages** : PWA, navigation mobile, relances, lettre mensuelle, mentions RGPD et suppression après 12 mois.

## Global Constraints

- Dates : chaînes ISO `AAAA-MM-JJ`, calculs en UTC (`Date.UTC`), jamais l'heure locale de la machine.
- Clé de case : `AAAA-MM-JJ` (journée, nuit) ou `AAAA-MM-JJ:matin` / `AAAA-MM-JJ:apres-midi` (demi-journée).
- Semaine : `jourSemaine` renvoie 0 = lundi … 6 = dimanche.
- Mercredi matin : toujours cochable en demi-journée. Mercredi après-midi : jamais. Samedi : cochable seulement avec l'option `samediMatin` (matin seulement en demi-journée). Dimanche : jamais.
- Cases non cochables : jour postérieur à `aujourdhui`, jour férié, jour de vacances de l'établissement.
- Confirmation d'une case : cochée par au moins **2 comptes distincts**, ou par **1 compte personnel vérifié** de l'établissement.
- Plafond second degré : **6 h par journée confirmée**. Plafond transport (*choix de ce plan*) : **2 trajets par journée confirmée** (aller et retour).
- Quantités : on retient la **plus petite** des déclarations. Température : froid → la **plus haute**, chaud → la **plus basse**.
- Petites écoles : volume d'heures perdues **non publié sous 3 classes**, ni quand le nombre de classes est inconnu.
- Absence de chiffre : `null` (affiché « — »), jamais 0 s'il n'y a aucune case confirmée.
- Fichiers de `quotidien/src/regles/` : imports relatifs entre eux, aucun import de paquet (comme `shared/src/signalement.ts`).

**Précisions apportées par ce plan à la conception** (des choix du plan, à signaler au porteur) :
- Fermeture totale au **second degré** : on ne connaît pas les heures par classe, donc pas de conversion en heures. Elle est publiée sur une ligne à part, en journées de fermeture. Au **premier degré**, chaque demi-journée est multipliée par le nombre de classes s'il est connu, et publiée sur une ligne à part sinon.
- Chevauchement au **second degré** entre une absence et une « classe renvoyée » de la même classe : quand les deux ont des journées confirmées en commun, on ne compte que le plus grand des deux totaux d'heures, pas leur somme. Au **premier degré** : on fait l'union des demi-journées par classe.

## Review Focus

1. **Dates du jeu calendrier hors métropole** : les horodatages sont en UTC décalé (`2026-12-18T23:00:00+00:00` pour Nantes, autre décalage en Réunion ou en Polynésie). La date locale doit être juste partout. Test : tâche 3, `jourLocal`.
2. **Pont d'un seul jour** : `start_date == end_date` (Pont de l'Ascension). Le jour doit être exclu, pas ignoré. Test : tâche 3.
3. **Vacances d'été** : deux lignes, `Élèves` et `Enseignants`. Seule la ligne `Élèves` (ou `-`) compte. Test : tâche 3.
4. **Cases envoyées hors grille** (formulaire trafiqué, ou case devenue fériée) : elles sont ignorées à la fusion, jamais comptées. Test : tâche 6.
5. **Quantité invalide** (0, négative, `NaN`, absente pour un type qui en exige une) : la déclaration ne confirme que des cases, et sa quantité ne fait pas tomber le minimum à une valeur absurde. Test : tâche 6.

---

### Task 1 : espace de travail et dates

**Files:**
- Create: `quotidien/package.json`, `quotidien/src/regles/dates.ts`
- Modify: `package.json` (workspaces + devDependency `@obs/quotidien`), `tsconfig.json` (include `quotidien/src`)
- Test: `tests/quotidien/dates.test.ts`

**Interfaces:**
- Produces: `ajouterJours(date: string, n: number): string`, `jourSemaine(date: string): number` (0 = lundi), `jourLocal(horodatage: string): string`, `joursEntre(debut: string, finExclue: string): string[]`, `moisDe(date: string): string` (`AAAA-MM`)

- [ ] **Step 1 : créer le paquet** `quotidien/package.json` : `{"name":"@obs/quotidien","private":true,"type":"module","exports":{"./*":"./src/*.ts"}}`. Ajouter `"quotidien"` aux `workspaces`, `"@obs/quotidien": "workspace:*"` aux `devDependencies` racine, et `"quotidien/src"` à `include` du tsconfig. Lancer `bun install`.
- [ ] **Step 2 : test qui échoue**

```ts
import { expect, test } from "bun:test";
import { ajouterJours, jourLocal, joursEntre, jourSemaine, moisDe } from "@obs/quotidien/regles/dates";

test("arithmétique de dates en UTC", () => {
  expect(ajouterJours("2026-12-31", 1)).toBe("2027-01-01");
  expect(ajouterJours("2027-03-28", 1)).toBe("2027-03-29"); // passage à l'heure d'été sans effet
  expect(jourSemaine("2026-12-15")).toBe(1); // mardi
  expect(jourSemaine("2026-12-20")).toBe(6); // dimanche
  expect(joursEntre("2026-12-18", "2026-12-21")).toEqual(["2026-12-18", "2026-12-19", "2026-12-20"]);
  expect(moisDe("2026-12-15")).toBe("2026-12");
});

test("jourLocal ramène un horodatage du jeu calendrier à la date locale", () => {
  expect(jourLocal("2026-12-18T23:00:00+00:00")).toBe("2026-12-19"); // Paris (UTC+1)
  expect(jourLocal("2026-10-16T22:00:00+00:00")).toBe("2026-10-17"); // Paris (UTC+2)
  expect(jourLocal("2026-12-18T20:00:00+00:00")).toBe("2026-12-19"); // Réunion (UTC+4)
  expect(jourLocal("2026-12-19T04:00:00+00:00")).toBe("2026-12-19"); // Guadeloupe (UTC−4)
  expect(jourLocal("2026-12-19T10:00:00+00:00")).toBe("2026-12-19"); // Polynésie (UTC−10)
  expect(jourLocal("2026-12-18T13:00:00+00:00")).toBe("2026-12-19"); // Nouvelle-Calédonie (UTC+11)
});
```

- [ ] **Step 3 : vérifier l'échec** : `bun test tests/quotidien/dates.test.ts`, attendu : FAIL (module introuvable).
- [ ] **Step 4 : implémenter** `quotidien/src/regles/dates.ts`. `jourLocal` ajoute 12 h à l'instant puis prend la date UTC : tous les décalages de −10 h à +11 h retombent sur le bon jour local.
- [ ] **Step 5 : vérifier** : `bun test tests/quotidien/dates.test.ts && bun run typecheck`, attendu : PASS.
- [ ] **Step 6 : commit** : `git add quotidien package.json bun.lock tsconfig.json tests/quotidien && git commit -m "feat(quotidien): espace de travail et dates ISO"`

### Task 2 : jours fériés

**Files:**
- Create: `quotidien/src/regles/feries.ts`
- Test: `tests/quotidien/feries.test.ts`

**Interfaces:**
- Consumes: `ajouterJours` (tâche 1)
- Produces: `type Territoire = "metropole" | "alsace-moselle" | "guadeloupe" | "martinique" | "guyane" | "reunion" | "mayotte"`, `joursFeries(annee: number, territoire: Territoire): Set<string>`

Fériés nationaux : 1er janvier, lundi de Pâques, 1er mai, 8 mai, Ascension (Pâques + 39), lundi de Pentecôte (Pâques + 50), 14 juillet, 15 août, 1er novembre, 11 novembre, 25 décembre. Alsace-Moselle : en plus, Vendredi saint (Pâques − 2) et 26 décembre. Abolition de l'esclavage : Mayotte le 27 avril, Martinique le 22 mai, Guadeloupe le 27 mai, Guyane le 10 juin, Réunion le 20 décembre. Pâques : algorithme de Meeus/Jones/Butcher.

- [ ] **Step 1 : test qui échoue**

```ts
test("fériés 2027 en métropole", () => {
  const f = joursFeries(2027, "metropole");
  expect(f.has("2027-03-29")).toBe(true); // lundi de Pâques (Pâques 2027 = 28 mars)
  expect(f.has("2027-05-06")).toBe(true); // Ascension
  expect(f.has("2027-05-17")).toBe(true); // Pentecôte
  expect(f.has("2027-03-26")).toBe(false); // Vendredi saint : pas en métropole
  expect(f.size).toBe(11);
});
test("Alsace-Moselle et DROM", () => {
  expect(joursFeries(2027, "alsace-moselle").has("2027-03-26")).toBe(true);
  expect(joursFeries(2026, "alsace-moselle").has("2026-12-26")).toBe(true);
  expect(joursFeries(2026, "reunion").has("2026-12-20")).toBe(true);
  expect(joursFeries(2027, "guadeloupe").has("2027-05-27")).toBe(true);
});
```

- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/feries.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** `joursFeries` dans `quotidien/src/regles/feries.ts`.
- [ ] **Step 4 : vérifier** : même commande, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): jours fériés par territoire`

### Task 3 : calendrier scolaire et jours de classe

**Files:**
- Create: `quotidien/src/regles/calendrier.ts`
- Test: `tests/quotidien/calendrier.test.ts`, fixture `tests/fixtures/quotidien/calendrier-nantes-2026-2027.json` (les 7 lignes de l'API pour `location = "Nantes"`, `annee_scolaire = "2026-2027"`, champs `description, population, start_date, end_date, location, zones, annee_scolaire`)

**Interfaces:**
- Consumes: `jourLocal`, `joursEntre`, `jourSemaine` (tâche 1) ; `joursFeries`, `Territoire` (tâche 2)
- Produces:
  - `interface LigneCalendrier { description: string; population: string; start_date: string; end_date: string; location: string; zones: string; annee_scolaire: string }`
  - `interface PeriodeVacances { debut: string; finExclue: string; libelle: string }`
  - `periodesVacances(lignes: LigneCalendrier[]): PeriodeVacances[]`
  - `interface ContexteCalendrier { vacances: PeriodeVacances[]; territoire: Territoire; samediMatin: boolean; aujourdhui: string }`
  - `estJourDeClasse(date: string, ctx: ContexteCalendrier): boolean` (sans tenir compte d'`aujourdhui` ; le samedi n'est jour de classe qu'avec `samediMatin`)

Règles : `debut = jourLocal(start_date)`, `finExclue = jourLocal(end_date)`. Si `finExclue <= debut` (pont), alors `finExclue = debut + 1 jour`. Les lignes dont `population` vaut `Enseignants` sont écartées.

- [ ] **Step 1 : test qui échoue**

```ts
const lignes = (await Bun.file("tests/fixtures/quotidien/calendrier-nantes-2026-2027.json").json()) as LigneCalendrier[];
const ctx = { vacances: periodesVacances(lignes), territoire: "metropole", samediMatin: false, aujourdhui: "2026-12-15" } as const;

test("vacances de Noël zone B", () => {
  expect(estJourDeClasse("2026-12-18", ctx)).toBe(true);  // vendredi, dernier jour
  expect(estJourDeClasse("2026-12-21", ctx)).toBe(false); // lundi de vacances
  expect(estJourDeClasse("2027-01-04", ctx)).toBe(true);  // reprise
});
test("pont de l'Ascension d'un seul jour exclu", () => {
  expect(estJourDeClasse("2027-05-07", ctx)).toBe(false);
});
test("été : la ligne Élèves fait foi", () => {
  expect(periodesVacances(lignes).filter((p) => p.libelle === "Vacances d'Été")).toHaveLength(1);
  expect(estJourDeClasse("2027-09-01", ctx)).toBe(false); // vacances élèves jusqu'au 1er inclus
  expect(estJourDeClasse("2027-09-02", ctx)).toBe(true);
});
test("week-end, férié, samedi matin", () => {
  expect(estJourDeClasse("2026-12-19", ctx)).toBe(false);
  expect(estJourDeClasse("2026-11-11", ctx)).toBe(false);
  expect(estJourDeClasse("2026-12-12", { ...ctx, samediMatin: true })).toBe(true);
});
```

- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/calendrier.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** `periodesVacances` et `estJourDeClasse` dans `quotidien/src/regles/calendrier.ts`.
- [ ] **Step 4 : vérifier** : attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): calendrier scolaire et jours de classe`

### Task 4 : grille du mois (cases cochables)

**Files:**
- Modify: `quotidien/src/regles/calendrier.ts`
- Test: `tests/quotidien/grille.test.ts` (réutilise la fixture de la tâche 3)

**Interfaces:**
- Produces:
  - `type Granularite = "demi" | "jour" | "nuit"`
  - `type Hachure = "a-venir" | "vacances" | "ferie" | "hors-semaine" | "mercredi-apres-midi"`
  - `interface CaseGrille { cle: string; cochable: boolean; hachure?: Hachure }`
  - `interface JourGrille { date: string; cases: CaseGrille[] }` (2 cases en `demi`, 1 sinon)
  - `grilleMois(mois: string, granularite: Granularite, ctx: ContexteCalendrier): JourGrille[]` : jours du lundi au vendredi du mois, plus le samedi si `ctx.samediMatin`, dans l'ordre
  - `estCaseCochable(cle: string, granularite: Granularite, ctx: ContexteCalendrier): boolean`

Règles. Une case `demi` du samedi n'existe que le matin. La nuit du jour J est cochable si J tombe du lundi au jeudi et si J et J + 1 sont des jours de classe. Toute case d'une date postérieure à `aujourdhui` prend la hachure `a-venir`. Ordre de priorité des hachures : `a-venir` > `ferie` > `vacances` > `mercredi-apres-midi`.

- [ ] **Step 1 : test qui échoue**

```ts
test("décembre 2026 en demi-journées, au 15", () => {
  const g = grilleMois("2026-12", "demi", ctx);
  expect(g[0]!.date).toBe("2026-12-01");             // le 1er est un mardi
  expect(g.find((j) => j.date === "2026-12-05")).toBeUndefined(); // samedi absent
  const mer9 = g.find((j) => j.date === "2026-12-09")!;
  expect(mer9.cases.map((c) => c.cochable)).toEqual([true, false]);
  expect(mer9.cases[1]!.hachure).toBe("mercredi-apres-midi");
  expect(g.find((j) => j.date === "2026-12-16")!.cases[0]!.hachure).toBe("a-venir");
});
test("nuits d'internat", () => {
  expect(estCaseCochable("2026-12-14", "nuit", ctx)).toBe(true);  // lundi soir
  expect(estCaseCochable("2026-12-11", "nuit", ctx)).toBe(false); // vendredi soir
});
test("cle mal formée ou hors grille", () => {
  expect(estCaseCochable("2026-12-09:apres-midi", "demi", ctx)).toBe(false);
  expect(estCaseCochable("2026-12-09", "demi", ctx)).toBe(false);
  expect(estCaseCochable("n'importe quoi", "jour", ctx)).toBe(false);
});
```

- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/grille.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** `grilleMois` et `estCaseCochable`.
- [ ] **Step 4 : vérifier** : attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): grille du mois et cases cochables`

### Task 5 : catalogue des types de constat

**Files:**
- Create: `quotidien/src/regles/types-constat.ts`
- Test: `tests/quotidien/types-constat.test.ts`

**Interfaces:**
- Consumes: `Granularite` (tâche 4)
- Produces:
  - `type Degre = "premier" | "second"`
  - `type Famille = "heures" | "autres-personnels" | "batiment" | "transport" | "internat" | "accueil"`
  - `type Quantite = "heures" | "temperature" | "trajets" | null`
  - `interface TypeConstat { code: string; famille: Famille; libelle: string; quantite(degre: Degre): Quantite; granularite(degre: Degre): Granularite; parClasse: boolean; motif: boolean }`
  - `TYPES_CONSTAT: readonly TypeConstat[]`, `typeConstat(code: string): TypeConstat | undefined`

Contenu : la table du § 4.2 de la conception. Codes : `prof-absent`, `classe-renvoyee`, `fermeture-totale`, `aesh`, `aed`, `cpe`, `infirmiere`, `atsem`, `froid`, `chaud`, `fuite`, `toilettes`, `eau-chaude`, `nuisibles`, `electricite`, `car-absent`, `car-retard`, `non-pris-en-charge`, `internat-froid`, `internat-chaud`, `internat-sanitaires`, `internat-surveillance`, `internat-ferme`, `internat-sans-place`, `cantine-sans-place`, `cantine-fermee`, `sans-affectation`.

Famille `heures` : `demi` au premier degré, `jour` au second degré. Quantité `heures` au second degré seulement. `parClasse` vaut vrai pour `prof-absent` et `classe-renvoyee`. `motif` vaut vrai pour `fermeture-totale` et `classe-renvoyee`. Famille `internat` : `nuit`. Toutes les autres : `jour`. `froid` et `chaud` (y compris en internat) : quantité `temperature`. Famille `transport` : quantité `trajets`.

- [ ] **Step 1 : test qui échoue** : chaque code de la liste existe et est unique. `typeConstat("prof-absent")!.granularite("premier") === "demi"`. `typeConstat("prof-absent")!.quantite("second") === "heures"`. `typeConstat("prof-absent")!.quantite("premier") === null`. `typeConstat("internat-surveillance")!.granularite("second") === "nuit"`. `typeConstat("aesh")!.famille === "autres-personnels"`.
- [ ] **Step 2 : vérifier l'échec**, puis **Step 3 : implémenter**, puis **Step 4 : vérifier** : `bun test tests/quotidien/types-constat.test.ts`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): catalogue des types de constat`

### Task 6 : fusion des déclarations (confirmation et minoration)

**Files:**
- Create: `quotidien/src/regles/fusion.ts`
- Test: `tests/quotidien/fusion.test.ts`

**Interfaces:**
- Consumes: `estCaseCochable`, `ContexteCalendrier` (tâches 3 et 4) ; `typeConstat`, `Degre` (tâche 5)
- Produces:
  - `interface Declaration { compte: string; personnel: boolean; cases: string[]; quantite?: number }` (`personnel` : compte personnel vérifié **pour cet établissement**, calculé en amont par le lot 3)
  - `interface Constat { id: string; type: string; degre: Degre; classe?: string; declarations: Declaration[] }`
  - `interface ConstatRetenu { id: string; type: string; classe?: string; cases: string[]; quantite: number | null }` (`cases` triées, confirmées)
  - `fusionner(constat: Constat, ctx: ContexteCalendrier): ConstatRetenu`

Règles :
- Les cases non cochables (`estCaseCochable` avec la granularité du type) sont retirées de chaque déclaration.
- Plusieurs déclarations d'un même `compte` sont réunies (union des cases, plus petite quantité valide).
- Une case est confirmée si au moins 2 comptes distincts l'ont cochée, ou si au moins 1 compte `personnel` l'a cochée.
- Quantité valide : un nombre fini > 0. Les autres valeurs sont ignorées.
  - `heures` : la plus petite quantité valide parmi les déclarants qui ont au moins une case confirmée, plafonnée à 6 × le nombre de cases confirmées. `null` si aucune quantité valide.
  - `trajets` : même règle, plafond 2 × le nombre de cases confirmées.
  - `temperature` : `froid` et `internat-froid` donnent le maximum des valeurs valides, `chaud` et `internat-chaud` le minimum. Une valeur valide est un nombre fini entre −30 et 60.
  - Type sans quantité : `null`.
- Sans case confirmée : `cases = []` et `quantite = null`.

- [ ] **Step 1 : test qui échoue**

```ts
const d = (compte: string, cases: string[], quantite?: number, personnel = false) => ({ compte, personnel, cases, quantite });
const prof2nd = (decls: Declaration[]) => ({ id: "c1", type: "prof-absent", degre: "second" as const, classe: "4e B", declarations: decls });

test("une seule déclaration de parent ne confirme rien", () => {
  expect(fusionner(prof2nd([d("a", ["2026-12-14"], 4)]), ctx)).toMatchObject({ cases: [], quantite: null });
});
test("deux comptes : cases communes et plus petite quantité", () => {
  const r = fusionner(prof2nd([d("a", ["2026-12-10", "2026-12-11", "2026-12-14"], 12), d("b", ["2026-12-11", "2026-12-14"], 7)]), ctx);
  expect(r.cases).toEqual(["2026-12-11", "2026-12-14"]);
  expect(r.quantite).toBe(7);
});
test("un personnel suffit, plafond de 6 h par journée", () => {
  expect(fusionner(prof2nd([d("p", ["2026-12-14"], 9, true)]), ctx).quantite).toBe(6);
});
test("même compte deux fois = un seul déclarant", () => {
  expect(fusionner(prof2nd([d("a", ["2026-12-14"], 3), d("a", ["2026-12-14"], 3)]), ctx).cases).toEqual([]);
});
test("cases hors grille ignorées (week-end, à venir, vacances)", () => {
  const r = fusionner(prof2nd([d("p", ["2026-12-13", "2026-12-16", "2026-12-21", "2026-12-14"], 4, true)]), ctx);
  expect(r.cases).toEqual(["2026-12-14"]);
});
test("quantités invalides ignorées", () => {
  const r = fusionner(prof2nd([d("a", ["2026-12-14"], 0), d("b", ["2026-12-14"], Number.NaN), d("c", ["2026-12-14"], 5)]), ctx);
  expect(r.quantite).toBe(5);
});
test("froid : la plus haute ; chaud : la plus basse", () => {
  const f = (type: string) => fusionner({ id: "t", type, degre: "premier", declarations: [d("a", ["2026-12-14"], 12), d("b", ["2026-12-14"], 15)] }, ctx).quantite;
  expect(f("froid")).toBe(15);
  expect(f("chaud")).toBe(12);
});
```

- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/fusion.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** `fusionner`.
- [ ] **Step 4 : vérifier** : attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): fusion des déclarations, confirmation et minoration`

### Task 7 : chiffres d'une fiche

**Files:**
- Create: `quotidien/src/regles/fiche.ts`
- Test: `tests/quotidien/fiche.test.ts`

**Interfaces:**
- Consumes: `ConstatRetenu` (tâche 6) ; `typeConstat`, `Degre` (tâche 5)
- Produces:
  - `interface Etablissement { uai: string; degre: Degre; nbClasses: number | null }`
  - `type Volume = { valeur: number } | { masque: "petite-ecole" } | null`
  - `interface ChiffresFiche { heuresPerdues: Volume; uniteHeures: "heures" | "demi-journees"; fermeturesTotales: number | null; uniteFermetures: "journees" | "demi-journees"; autresPersonnelsJours: number | null; batimentJours: number | null; froidPlusHaute: number | null; chaudPlusBasse: number | null; transportTrajets: number | null; internatNuits: number | null; accueilJours: number | null }`
  - `chiffresFiche(constats: ConstatRetenu[], etab: Etablissement): ChiffresFiche`

Règles (seules les cases confirmées comptent, c'est-à-dire ce que `fusionner` renvoie) :

- **Heures perdues, premier degré.** Pour chaque classe, on fait l'union des demi-journées de ses constats `prof-absent` et `classe-renvoyee`, plus celles de `fermeture-totale`, puis on additionne sur les classes.
  - Si `nbClasses` est connu, `fermeture-totale` compte pour chaque classe, et `fermeturesTotales` vaut `null`.
  - Sinon, ses demi-journées ne s'ajoutent pas aux heures : elles vont dans `fermeturesTotales` (unité `demi-journees`).
- **Heures perdues, second degré.** Pour une même classe, deux constats (`prof-absent` ou `classe-renvoyee`) qui ont au moins une journée en commun ne comptent que pour le plus grand des deux totaux d'heures. En dehors de ce cas, on additionne.
  - Un constat confirmé sans quantité d'heures ne compte pas dans les heures.
  - `fermeture-totale` va toujours dans `fermeturesTotales`, en journées distinctes.
- **Petites écoles.** Si `nbClasses` est `null` ou inférieur à 3, et qu'il y a des heures confirmées, `heuresPerdues` vaut `{ masque: "petite-ecole" }`.
- **Autres familles.**
  - Jours ou nuits distincts, union des cases sur tous les types de la famille.
  - Transport : somme des quantités.
  - `froidPlusHaute` : maximum des quantités de `froid` et `internat-froid`. `chaudPlusBasse` : minimum de `chaud` et `internat-chaud`.
- **Absence de données.** Chaque champ vaut `null` quand aucune case n'est confirmée dans sa famille.

- [ ] **Step 1 : test qui échoue**

```ts
const r = (type: string, cases: string[], quantite: number | null = null, classe?: string) => ({ id: type + classe + cases[0], type, classe, cases, quantite });

test("premier degré : union par classe, fermeture × classes", () => {
  const c = fiche([r("prof-absent", ["2026-12-14:matin", "2026-12-14:apres-midi"], null, "CM1"),
                   r("fermeture-totale", ["2026-12-14:matin", "2026-12-15:matin"])], { uai: "x", degre: "premier", nbClasses: 4 });
  // CM1 : 14 matin, 14 après-midi, 15 matin = 3 ; 3 autres classes : 2 chacune = 6
  expect(c.heuresPerdues).toEqual({ valeur: 9 });
  expect(c.fermeturesTotales).toBeNull();
});
test("second degré : chevauchement même classe = le plus grand", () => {
  const c = fiche([r("prof-absent", ["2026-12-14", "2026-12-15"], 7, "4e B"), r("classe-renvoyee", ["2026-12-15"], 3, "4e B"),
                   r("prof-absent", ["2026-12-14"], 2, "3e A")], { uai: "x", degre: "second", nbClasses: 20 });
  expect(c.heuresPerdues).toEqual({ valeur: 9 });
});
test("petite école masquée, nombre de classes inconnu masqué", () => {
  const cs = [r("prof-absent", ["2026-12-14:matin"], null, "CP")];
  expect(fiche(cs, { uai: "x", degre: "premier", nbClasses: 2 }).heuresPerdues).toEqual({ masque: "petite-ecole" });
  expect(fiche(cs, { uai: "x", degre: "premier", nbClasses: null }).heuresPerdues).toEqual({ masque: "petite-ecole" });
});
test("rien de confirmé : null partout, jamais 0", () => {
  const c = fiche([], { uai: "x", degre: "second", nbClasses: 20 });
  expect(c.heuresPerdues).toBeNull();
  expect(c.batimentJours).toBeNull();
  expect(c.transportTrajets).toBeNull();
});
test("bâtiment : jours distincts ; températures retenues", () => {
  const c = fiche([r("froid", ["2026-12-14"], 14), r("froid", ["2026-12-15"], 16), r("fuite", ["2026-12-14"])], { uai: "x", degre: "second", nbClasses: 20 });
  expect(c.batimentJours).toBe(2);
  expect(c.froidPlusHaute).toBe(16);
});
```

(`fiche` est un alias local de `chiffresFiche`.)

- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/fiche.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** `chiffresFiche`.
- [ ] **Step 4 : vérifier toute la suite** : `bun run typecheck && bun test`, attendu : PASS, aucun test existant cassé.
- [ ] **Step 5 : commit** : `feat(quotidien): chiffres d'une fiche`
