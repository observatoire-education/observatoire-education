# Quotidien — lot 4 : saisie des constats — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permettre à un compte rattaché à une école ou un établissement d'y déclarer un constat (type, cases du calendrier, quantité), de confirmer un constat existant (« moi aussi »), puis de retrouver et compléter ses déclarations sur « Mes constats ».

**Architecture:**
- Validation de la saisie et listes fermées en modules purs (`quotidien/src/saisie/`), écritures en fonctions de dépôt sur `Base`, testées sous `bun test` avec `bun:sqlite` (`tests/quotidien/aide-base.ts` applique toutes les migrations). Les pages Astro ne font qu'appeler ces fonctions.
- Formulaire en un seul `POST` qui se ré-affiche : la navigation de mois, l'option du samedi et l'étape « C'est le même ? » renvoient tout l'état dans des champs du formulaire. Sans JavaScript tout fonctionne ; un petit script ajoute le glisser pour cocher et le total en direct.
- Les règles de calcul (`fusionner`, `chiffresFiche`) ne changent pas : la saisie ne fait qu'écrire des `constats` et des `declarations`.

**Tech Stack:** Astro 7.5 (sortie `server`, `security.checkOrigin` actif), `@astrojs/cloudflare` 15, Cloudflare D1, Bun 1.4.5, TypeScript.

**Spec:** `docs/superpowers/specs/2026-12-15-quotidien-design.md`, § 4 (ce qu'on déclare, grille, minoration, « moi aussi »), § 5 (rattachements, plafond), § 7 (parcours). S'appuie sur les lots 1 à 3 : `quotidien/src/regles/` (`grilleMois`, `estCaseCochable`, `typeConstat`, `fusionner`), `quotidien/src/serveur/` (`etablissement`, `vacancesDeLAcademie`, `anneeScolaire`, `ficheEtablissement`), `quotidien/src/comptes/` (`Compte`, `estPersonnelPour`, `ajouterRattachement`, `retourSur`, `redirection`, `CACHE_PRIVE`).

## Global Constraints

- **Aucune action distante** : ni migration distante ni déploiement. La migration `0005` s'ajoute à la liste du README, que le porteur applique.
- Les fichiers de `quotidien/src/regles/` ne changent pas.
- **On ne déclare et on ne confirme que pour ses rattachements actifs.** Sans session : `/connexion/?retour=/e/<uai>/signaler/`. Sans profil : `/bienvenue/?retour=…`. Sans rattachement : proposition d'ajouter l'établissement, puis retour au formulaire.
- **Statut de personnel figé à l'écriture** : chaque création, confirmation ou modification écrit `declarations.personnel = estPersonnelPour(db, compte.id, uai)` au moment même.
- **Plafond : 20 écritures par compte sur 24 heures glissantes** (création, « moi aussi » et modification comptent chacune pour une). Au-delà : « Vous avez atteint le nombre de déclarations possibles pour aujourd'hui. Réessayez demain. » et rien n'est écrit.
- **Quantité obligatoire** pour tout type qui en a une (`typeConstat(code).quantite(degre) !== null`), y compris pour un « moi aussi » : la quantité est saisie avant l'étape « C'est le même ? ».
- **Listes fermées** (niveaux, groupes, matières, motifs, lieux) : aucune saisie de texte libre.
- Cases acceptées : celles que `estCaseCochable` accepte pour la granularité du type, dans l'année scolaire en cours (`anneeScolaire`), samedi matin seulement si l'option est activée.
- **Pages de saisie** (`/e/<uai>/signaler/…`, `/compte/constats/`) : `Cache-Control: private, no-store` (`CACHE_PRIVE`), `noindex`. La fiche publique reste identique pour tous et garde `public, max-age=300`.
- Jamais de classe, de matière, de motif, de lieu ni de température individuelle sur une page publique.
- Grille : au moins **44 px** de haut par case, flèches et boutons compris ; lundi → vendredi, colonne samedi seulement avec l'option.
- Textes en français, avec tous les accents.

**Précisions apportées par ce plan** (choix du plan, à signaler au porteur) :
- **Niveaux par famille** (`etablissements.famille`) :
  - `maternelle` : TPS, PS, MS, GS ; `elementaire` : CP, CE1, CE2, CM1, CM2 ; `primaire` : les deux listes ;
  - `college` : 6e, 5e, 4e, 3e ; `legt` : 2de, 1re, Tle, post-bac ;
  - `lp` : 3e prépa-métiers, CAP 1re année, CAP 2e année, 2de pro, 1re pro, Tle pro, post-bac ;
  - `lpo` : `legt` + `lp` sans doublon ; `erea` : `college` + `lp` sans post-bac.
- **Groupe** (facultatif, « ou seulement le niveau ») : `A` à `L` et `1` à `12`. Clé stockée dans `constats.classe` : `"4e"` ou `"4e:B"`.
- **Matière** demandée seulement pour « professeur absent » au second degré, dans une liste fermée (tâche 1).
- **Types proposés** : `atsem` au premier degré seulement ; `aed` et `cpe` au second degré seulement ; la famille internat seulement si `etablissements.internat = 1`.
- **Candidats « moi aussi »** : au premier degré, toutes les classes (une classe à plusieurs niveaux est déclarée CE1 par l'un, CE2 par l'autre). Au second degré, même niveau, groupes égaux ou l'un des deux absent, même matière.
- **Quantité au-delà du plafond** (6 h ou 2 trajets par jour coché) : refusée dans le formulaire avec le plafond affiché, plutôt que ramenée en silence.
- **Samedi matin** : la fiche accepte désormais les cases du samedi matin (contexte `samediMatin: true` dans `ficheEtablissement`). Elles n'existent que si un déclarant a activé l'option, et ne comptent que confirmées.
- **Déjà déclaré** : un compte qui déclare de nouveau le même problème est renvoyé sur sa déclaration pour la compléter. C'est aussi ce qui neutralise un double clic.
- **Retirer une déclaration** : en modification, décocher toutes les cases supprime sa déclaration.
- Lieu et demi-journée de température, motif : stockés par déclaration (`declarations.lieu`, `.moment`, `.motif`). `constats.motif` passe à `"non-etabli"` dès que deux déclarations divergent.

**Questions encore ouvertes du porteur** (le plan garde le comportement actuel, à trancher avant le lancement) : températures d'internat affichées sous « Bâtiment » ; absences « autres personnels » visibles dans les petites écoles ; nombre de classes au second degré ; dimanche soir d'internat non cochable ; `jean+x@` qui bloque ensuite `jean@`.

## Review Focus

1. **Double clic sur « Envoyer »**, ou formulaire renvoyé après un retour arrière : une seule déclaration ; le second envoi mène à la déclaration existante. Test : tâche 2.
2. **Case forgée dans le `POST`** (jour à venir, vacances, année précédente, après-midi au second degré, samedi sans l'option, clé mal formée) : refus « Une case cochée n'est pas un jour de classe. », rien n'est écrit. Test : tâche 1.
3. **« Moi aussi » sur un identifiant forgé** (constat d'un autre établissement, d'un autre type, d'une autre classe au second degré) : `introuvable`, rien n'est écrit. Test : tâche 2.
4. **Navigation de mois sans JavaScript** : les cases cochées dans les autres mois sont conservées jusqu'à l'envoi. Test : tâche 3.
5. **Quantité « 6,5 »** (virgule) acceptée comme 6,5 ; quantité vide ou nulle refusée, y compris avant un « moi aussi ». Test : tâche 1.

---

### Task 1 : listes fermées et validation de la saisie

**Files:**
- Create: `quotidien/src/saisie/listes.ts`, `quotidien/src/saisie/valider.ts`
- Test: `tests/quotidien/saisie-valider.test.ts`

**Interfaces:**
- Consumes: `typeConstat`, `TYPES_CONSTAT`, `TypeConstat`, `Degre` ; `estCaseCochable`, `ContexteCalendrier` ; `AnneeScolaire` (`serveur/fiche-etablissement.ts`).
- Produces (`listes.ts`) :
  - `interface Option { code: string; libelle: string }`
  - `niveauxPour(famille: string): readonly Option[]` (liste vide pour une famille inconnue)
  - `GROUPES: readonly string[]`, `MATIERES: readonly Option[]`, `MOTIFS: readonly Option[]`, `LIEUX: readonly Option[]`
    - `MATIERES` : `francais` Français, `maths` Mathématiques, `histoire-geo` Histoire-géographie, EMC, `anglais` Anglais, `allemand` Allemand, `espagnol` Espagnol, `italien` Italien, `autre-langue` Autre langue vivante, `physique-chimie` Physique-chimie, `svt` SVT, `technologie` Technologie, `ses` SES, `philosophie` Philosophie, `eps` EPS, `arts-plastiques` Arts plastiques, `musique` Éducation musicale, `langues-anciennes` Latin ou grec, `specialite` Autre enseignement de spécialité, `professionnel` Enseignement professionnel, `autre` Autre matière.
    - `MOTIFS` : `manque-personnel` Manque de personnel, `greve` Grève, `blocus` Blocus, `batiment` Bâtiment, `intemperies` Intempéries, `securite` Sécurité, `sanitaire` Sanitaire, `inconnu` Je ne sais pas.
    - `LIEUX` : `salle` Salle de classe, `couloir` Couloir, `cantine` Cantine, `gymnase` Gymnase, `dortoir` Dortoir.
  - `typesPour(etab: { degre: Degre; internat: boolean }): TypeConstat[]` (ordre de `TYPES_CONSTAT`)
  - `cleClasse(niveau: string, groupe: string | null): string`, `lireClasse(cle: string): { niveau: string; groupe: string | null }`
  - `demandeMatiere(type: string, degre: Degre): boolean` (vrai pour `prof-absent` au second degré)
- Produces (`valider.ts`) :
  - `interface Saisie { type: string; classe: string | null; matiere: string | null; motif: string | null; cases: string[]; quantite: number | null; lieu: string | null; moment: "matin" | "apres-midi" | null; samediMatin: boolean }` (cases triées, sans doublon)
  - `type Champ = "type" | "classe" | "matiere" | "motif" | "cases" | "quantite" | "lieu" | "moment"`
  - `interface EtabSaisie { degre: Degre; famille: string; internat: boolean }`
  - `validerSaisie(form: FormData, etab: EtabSaisie, ctx: ContexteCalendrier, annee: AnneeScolaire, options: { modification: boolean }): { saisie: Saisie } | { erreurs: Partial<Record<Champ, string>>; brouillon: Saisie }` — `brouillon` garde ce qui a été saisi pour ré-afficher le formulaire.
  - Champs lus : `type`, `niveau`, `groupe`, `matiere`, `motif`, `c` (plusieurs), `quantite`, `lieu`, `moment`, `samedi` (`"1"` active l'option ; `ctx.samediMatin` est remplacé par cette valeur).
  - Lieu : `salle`, `couloir`, `cantine` ou `gymnase` pour `froid` et `chaud`, avec `moment` obligatoire ; `dortoir` imposé pour `internat-froid` et `internat-chaud`, `moment` à `null`. Autres types : lieu et moment à `null`.

- [ ] **Step 1 : tests qui échouent** (contexte : calendrier de Nantes `tests/fixtures/quotidien/calendrier-nantes-2026-2027.json`, `aujourdhui` 2026-12-15, comme `grille.test.ts`).
  - `niveauxPour("college")` donne les codes `["6e","5e","4e","3e"]` ; `niveauxPour("lpo")` n'a pas de doublon ; `niveauxPour("inconnue")` est vide.
  - `typesPour({ degre: "premier", internat: false })` contient `atsem`, pas `aed`, `cpe` ni aucun type `internat-*` ; `typesPour({ degre: "second", internat: true })` contient `aed` et `internat-froid`, pas `atsem`.
  - `cleClasse("4e", "B")` vaut `"4e:B"`, `cleClasse("4e", null)` vaut `"4e"`, `lireClasse("4e:B")` redonne les deux.
  - Collège, `prof-absent`, niveau `4e`, groupe `B`, matière `maths`, cases `2026-12-08` et `2026-12-10`, quantité `"6,5"` : `saisie.quantite` vaut 6.5 et `saisie.classe` `"4e:B"`.
  - Même saisie avec quantité `"13"` : erreur `quantite` « Au plus 12 h pour 2 jours cochés. » ; quantité `""`, `"0"` ou `"abc"` : erreur `quantite` « Indiquez le nombre d'heures perdues. » ; quantité `"2,3"` : erreur (pas un multiple de 0,5).
  - Sans matière au second degré : erreur `matiere` ; niveau `CP` dans un collège : erreur `classe`.
  - Cases refusées, chacune seule, erreur `cases` « Une case cochée n'est pas un jour de classe. » : `2026-12-16` (à venir), `2026-12-25` (vacances), `2026-06-15` (année précédente), `2026-12-08:matin` pour un type à la journée, `2026-12-12` sans `samedi=1`, `n'importe-quoi`. Aucune case : « Cochez au moins une case. », sauf avec `modification: true`.
  - École, `classe-renvoyee`, niveau `CP`, cases `2026-12-08:matin`, motif `greve` : valide, `quantite` `null`. Sans motif : erreur `motif`.
  - `froid` : température `"14,5"`, lieu `salle`, moment `matin` → valide ; température `"75"` → erreur `quantite` ; lieu `dortoir` → erreur `lieu`. `internat-froid` sans lieu → `lieu` vaut `"dortoir"`.
  - `car-absent` sur 1 jour avec 3 trajets : erreur `quantite` « Au plus 2 trajets pour 1 jour coché. »
  - Type `aed` dans une école : erreur `type`.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/saisie-valider.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** `listes.ts` puis `valider.ts`. La quantité se lit après `replace(",", ".")` ; les heures et trajets se comptent par jour distinct (`cle.slice(0, 10)`).
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): listes fermées et validation de la saisie`

### Task 2 : écritures des constats, « moi aussi », plafond et samedi dans la fiche

**Files:**
- Create: `quotidien/migrations/0005_saisie.sql`, `quotidien/src/saisie/depot-saisie.ts`
- Modify: `quotidien/src/serveur/fiche-etablissement.ts` (`samediMatin: true` dans le contexte de la fiche)
- Test: `tests/quotidien/depot-saisie.test.ts`, `tests/quotidien/depot.test.ts` (cas du samedi)

**Interfaces:**
- Consumes: `Saisie` (tâche 1), `lireClasse` ; `Compte`, `estPersonnelPour` ; `etablissement`, `vacancesDeLAcademie`, `anneeScolaire` ; `fusionner`, `typeConstat`.
- Produces:
  - Migration : `declarations` reçoit `motif text`, `lieu text`, `moment text` ; table `ecritures (compte text not null, le text not null)` avec index `(compte, le)` ; index `constats (uai, type)` et `declarations (compte)`.
  - `interface Candidat { id: string; classe: string | null; casesCommunes: number; declarants: number }`
  - `candidatsEquivalents(db: Base, compteId: string, uai: string, degre: Degre, saisie: Saisie): Promise<Candidat[]>` : même établissement et même type, au moins une case en commun, sans déclaration du compte, avec au moins une déclaration. Second degré, types par classe : même niveau, groupes égaux ou l'un absent, même matière si les deux en ont une. Au plus 5, tri par `casesCommunes` décroissant puis `id`.
  - `constatDuCompte(db, compteId, uai, degre, saisie): Promise<string | null>` : constat de même clé (mêmes règles, sans condition de case commune) où le compte a déjà une déclaration.
  - `type Choix = { nouveau: true } | { rejoindre: string } | { modifier: string }`
  - `enregistrer(db, compte: Compte, uai: string, degre: Degre, saisie: Saisie, choix: Choix, maintenant: Date): Promise<{ resultat: "ok" | "retiree"; constatId: string } | { resultat: "deja-declare"; constatId: string } | { resultat: "non-rattache" | "plafond" | "introuvable" }>`
  - `interface MaDeclaration { constatId: string; uai: string; etablissement: string; type: string; classe: string | null; cases: number; confirmees: number; modifieLe: string }`
  - `mesDeclarations(db, compteId, aujourdhui: string): Promise<MaDeclaration[]>` : les 50 plus récentes (`modifie_le` décroissant) ; `confirmees` = cases de la déclaration présentes dans `fusionner(constat, ctx).cases` (contexte de l'académie, `samediMatin: true`).
  - `maDeclaration(db, compteId, constatId): Promise<{ uai: string; saisie: Saisie } | null>` (pour pré-remplir la modification).

- [ ] **Step 1 : tests qui échouent** (base de test, un collège et une école de l'académie de Nantes avec leurs vacances, comptes créés par les fonctions du lot 3, horloge en paramètre).
  - **Rattachement** : un compte non rattaché reçoit `non-rattache` ; après un retrait du rattachement, de même. Rien n'est écrit.
  - **Création** : `{ nouveau: true }` crée un constat (`classe`, `matiere`, `motif` remplis) et une déclaration (`cases` en JSON, `quantite`, `lieu`, `moment`), et une ligne dans `ecritures`.
  - **Double envoi** : le même `enregistrer({ nouveau: true })` rappelé donne `deja-declare` avec le même `constatId`, et il n'y a toujours qu'un constat.
  - **Personnel figé** : compte personnel `@ac-nantes.fr` rattaché « personnel » → `declarations.personnel = 1` ; compte parent → 0.
  - **Candidats** : deux comptes déclarent `prof-absent` 4e B maths sur des jours qui se recoupent → le second voit le premier (`casesCommunes` exact). Ne sont pas candidats : 3e, matière différente, aucun jour commun, autre type, ses propres constats. 4e sans groupe et 4e B : candidats l'un pour l'autre. Au premier degré, CE1 et CE2 : candidats.
  - **Moi aussi** : `{ rejoindre: id }` ajoute une déclaration sur ce constat ; la fiche de l'établissement compte alors les cases communes (`ficheEtablissement`). Un `id` d'un autre établissement, d'un autre type ou d'une autre classe au second degré donne `introuvable`, rien n'est écrit.
  - **Motifs divergents** : `classe-renvoyee` motif `greve` puis « moi aussi » motif `blocus` → `constats.motif` vaut `"non-etabli"`.
  - **Modification** : `{ modifier: id }` remplace cases et quantité de sa propre déclaration et met à jour `modifie_le` ; sur le constat d'un autre sans déclaration du compte → `introuvable` ; sans case → `retiree` et la déclaration est supprimée.
  - **Plafond** : 20 écritures passent, la 21e dans les 24 heures donne `plafond` ; 24 heures après la première, une écriture passe.
  - **Mes déclarations** : deux déclarations sur un même constat → `confirmees` égal au nombre de cases communes pour chacune ; un constat seul → `confirmees` 0.
  - **Samedi** (`depot.test.ts`) : deux comptes cochent `2026-12-12:matin` sur une école de 5 classes → la fiche compte 1 demi-journée pour cette classe.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/depot-saisie.test.ts tests/quotidien/depot.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter.**
  - Ordre de `enregistrer` : rattachement actif, puis plafond (purge des `ecritures` de plus de 48 heures, puis comptage sur 24 heures), puis l'écriture, puis la ligne `ecritures`.
  - `nouveau` : `insert into constats … select … where not exists (déclaration du compte sur un constat de même clé)`. Si rien n'est inséré, renvoyer `deja-declare` avec `constatDuCompte`. Un constat créé sans déclaration (Worker interrompu) n'est jamais candidat.
  - `rejoindre` : revérifier dans la base que le constat a la même clé que la saisie ; si le compte y a déjà une déclaration, traiter comme `modifier`. Identifiants de constat : `jetonAleatoire()`.
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): enregistrement des constats et « moi aussi »`

### Task 3 : grille du calendrier

**Files:**
- Create: `quotidien/src/saisie/grille-formulaire.ts`, `quotidien/src/saisie/grille-client.ts`, `quotidien/src/components/Grille.astro`
- Test: `tests/quotidien/grille-formulaire.test.ts`

**Interfaces:**
- Consumes: `grilleMois`, `JourGrille`, `Granularite`, `ContexteCalendrier` ; `AnneeScolaire`.
- Produces:
  - `moisDeLAnnee(annee: AnneeScolaire, aujourdhui: string): string[]` : de la rentrée au mois en cours, `AAAA-MM`.
  - `moisAffiche(demande: string | null, mois: string[]): string` : `demande` s'il est dans la liste, sinon le dernier.
  - `totalTexte(n: number, granularite: Granularite): string` : « 1 demi-journée, au minimum », « 3 demi-journées, au minimum », « 2 jours, au minimum », « 1 nuit, au minimum » ; `n = 0` donne « Aucune case cochée ».
  - `etiquetteCase(cle: string): string` : « mardi 8 décembre, matin », « mardi 8 décembre » (pour le lecteur d'écran).
  - `casesHorsMois(cochees: string[], mois: string): string[]` : les cases d'un autre mois, à garder en champs cachés.
  - `appliquerGlisser(etats: boolean[], parcours: number[]): boolean[]` : l'état cible est l'inverse de celui de la première case parcourue, appliqué à toutes les cases parcourues.
  - `Grille.astro`, props `{ jours: JourGrille[]; granularite: Granularite; cochees: string[]; mois: string; precedent: string | null; suivant: string | null; samediMatin: boolean; afficheSamedi: boolean }` :
    - en-tête ‹ mois › : boutons `name="aller"` `value="AAAA-MM"` (`formnovalidate`) ; colonnes lun → ven (+ sam) ; cases vides avant le 1er pour aligner les jours ;
    - chaque case cochable est un `<label>` d'au moins 44 px avec une case `name="c"` ; les cases non cochables sont hachurées et sans case à cocher ; le jour même est entouré ;
    - champs cachés `name="c"` pour `casesHorsMois` ; `<output>` du total sous la grille ;
    - si `afficheSamedi` : bouton `name="samedi"` `value="1"` « L'école a classe le samedi matin » (ou `value="0"` pour l'enlever) et champ caché `samedi` reflétant l'état.
  - `grille-client.ts`, chargé par un `<script>` du composant : glisser au doigt et à la souris (`pointerdown`, `pointermove` + `document.elementFromPoint`, `touch-action: none` sur la grille seulement), total mis à jour à chaque changement.

- [ ] **Step 1 : tests qui échouent.**
  - `moisDeLAnnee` pour la rentrée 2026-09-01 au 2026-12-15 donne `["2026-09","2026-10","2026-11","2026-12"]` ; `moisAffiche("2025-12", …)` donne `"2026-12"`.
  - `totalTexte` : les cinq formes ci-dessus.
  - `etiquetteCase("2026-12-08:matin")` vaut « mardi 8 décembre, matin ».
  - `casesHorsMois(["2026-11-30","2026-12-01:matin"], "2026-12")` vaut `["2026-11-30"]`.
  - `appliquerGlisser([false,true,false], [0,1,2])` vaut `[true,true,true]` ; `appliquerGlisser([true,false,true], [2,1])` vaut `[true,false,false]`.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/grille-formulaire.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** les fonctions, le composant (styles dans le composant, variables de `obs.css`) et le script.
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck && (cd quotidien && npx astro build)`, attendu : PASS. Le rendu est vérifié à la tâche 4.
- [ ] **Step 5 : commit** : `feat(quotidien): grille du calendrier à cocher`

### Task 4 : parcours « Signaler »

**Files:**
- Create: `quotidien/src/pages/e/[uai]/signaler/index.astro`, `quotidien/src/pages/e/[uai]/signaler/[type].astro`, `quotidien/src/saisie/presentation-saisie.ts`
- Modify: `quotidien/src/pages/e/[uai].astro` (lien « Signaler un problème › » quand la connexion est ouverte, à la place de « (bientôt) »), `quotidien/src/pages/compte/rattachements.astro` et `quotidien/src/comptes/presentation-compte.ts` (`depuis=signaler`)
- Test: `tests/quotidien/presentation-saisie.test.ts`, `tests/quotidien/presentation-compte.test.ts`

**Interfaces:**
- Consumes: tâches 1 à 3 ; `etablissement`, `vacancesDeLAcademie` et `anneeScolaire` pour le contexte et l'année, `rattachements`, `redirection`, `retourSur`, `CACHE_PRIVE`, `connexionOuverte`.
- Produces:
  - `etapeSignalement(form: FormData | null): "afficher" | "envoyer" | "rejoindre" | "nouveau"` : `null` (GET), `aller` ou `samedi` → `afficher` ; `envoyer` → `envoyer` ; `rejoindre` → `rejoindre` ; `nouveau` → `nouveau`.
  - `messageEnregistrement(r: string | null): string | null` : `ok` « Merci, votre constat est enregistré. », `retiree` « Votre déclaration est retirée. », `plafond` (texte des contraintes), `introuvable` « Ce constat n'existe plus ou ne correspond pas. Vérifiez votre saisie. », `non-rattache` « Ajoutez d'abord cette école ou cet établissement à vos établissements. », autre → `null`.
  - `adresseApresAction` (lot 3) reçoit un second paramètre facultatif `depuis: { signaler: string } | null` : avec un résultat `ok` ou `deja`, renvoie `/e/<uai>/signaler/`.
  - **`/e/<uai>/signaler/`** (GET) :
    - connexion fermée : redirection vers la fiche ; sans session : `/connexion/?retour=/e/<uai>/signaler/` ; sans profil : `/bienvenue/?retour=/e/<uai>/signaler/` ;
    - sans rattachement actif : texte de `non-rattache` et formulaire `POST /compte/rattachements/` (`action=ajouter`, `uai`, `depuis=signaler`), bouton « Ajouter et continuer › » ;
    - sinon : types de `typesPour` groupés par famille (titres : Heures de cours perdues, Autres personnels absents, Bâtiment, Transport scolaire, Internat, Accueil), chacun un lien de 44 px vers `/e/<uai>/signaler/<code>/` ; lien « Il manque un problème ? › » vers `https://observatoireeducation.fr/contact/`.
  - **`/e/<uai>/signaler/<type>/`** (GET et POST, mêmes contrôles d'accès) :
    - titre « <libellé du type> · <nom>, <commune> » ; champs selon le type (niveau + groupe, matière, motif, grille, quantité avec son unité et le plafond affiché, lieu + moment) ; bouton `envoyer` ;
    - `?constat=<id>` ou champ caché `constat` : mode modification, pré-rempli par `maDeclaration`, `options.modification = true`, choix `{ modifier }` ;
    - `envoyer` valide : en création, `constatDuCompte` trouvé → redirection 303 vers `?constat=<id>&r=deja` avec « Vous avez déjà déclaré ce problème : complétez votre déclaration. » ; sinon `candidatsEquivalents` non vide → étape « C'est le même ? » : chaque candidat (« déclaré par N personne(s) », classe en clair, « N jours en commun ») avec un bouton `name="rejoindre" value=<id>` « Moi aussi », puis un bouton `name="nouveau"` « Non, c'est un autre problème » ; tous les champs repassent en champs cachés ;
    - aucun candidat, `nouveau` ou `rejoindre` : `enregistrer`, puis 303 vers `/compte/constats/?r=<resultat>` (`ok`, `retiree`) ou ré-affichage avec le message (`plafond`, `introuvable`, `non-rattache`) ;
    - erreur de base : message « Enregistrement impossible pour le moment. Réessayez plus tard. », journal sans adresse ni contenu de la saisie.

- [ ] **Step 1 : tests qui échouent.**
  - `etapeSignalement` sur les cinq cas ci-dessus.
  - `messageEnregistrement` : les cinq messages et `null` pour `"autre"`.
  - `adresseApresAction("ok", { signaler: "0440001A" })` vaut `/e/0440001A/signaler/` ; sans `depuis`, comportement du lot 3 inchangé.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/presentation-saisie.test.ts tests/quotidien/presentation-compte.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** les pages et les fonctions.
- [ ] **Step 4 : vérifier** : `bun test && bun run typecheck && (cd quotidien && npx astro build)`, attendu : PASS. Puis en local (`cf dev`, clés de test Turnstile, procédure du README) dans le navigateur, sur un téléphone de 375 px (`resize_window` mobile) :
  1. fiche → « Signaler » → connexion → bienvenue → retour sur `/e/<uai>/signaler/` ;
  2. ajout du rattachement depuis la page, retour au choix du type ;
  3. professeur absent dans un collège : cases sur deux mois (navigation ‹ sans JavaScript, cases conservées), quantité, envoi ;
  4. second compte : même problème → « C'est le même ? » → « Moi aussi » → la fiche affiche les heures ;
  5. double clic sur « Envoyer » → une seule déclaration ;
  6. glisser pour cocher avec JavaScript, total à jour ;
  7. un `POST` avec `Origin: https://exemple.org` reçoit 403 ;
  8. hauteur calculée d'une case ≥ 44 px (`javascript_tool`).
  - Noter dans le rapport ce qui a été vérifié et ce qui ne l'a pas été.
- [ ] **Step 5 : commit** : `feat(quotidien): parcours de signalement`

### Task 5 : « Mes constats », méthode et mode d'emploi

**Files:**
- Create: `quotidien/src/pages/compte/constats.astro`
- Modify: `quotidien/src/pages/compte/index.astro` (lien « Mes constats › »), `quotidien/src/pages/methode.astro`, `quotidien/README.md`, `quotidien/src/saisie/presentation-saisie.ts`
- Test: `tests/quotidien/presentation-saisie.test.ts`

**Interfaces:**
- Consumes: `mesDeclarations` (tâche 2), `messageEnregistrement` (tâche 4), `typeConstat`, `lireClasse`, `niveauxPour`.
- Produces:
  - `ligneMaDeclaration(d: MaDeclaration): { titre: string; detail: string; lien: string }` : titre « <libellé> · <établissement> » ; détail « 4e B · 5 jours déclarés, 3 confirmés » (unité selon la granularité, « aucune confirmée pour l'instant » si 0) ; lien `/e/<uai>/signaler/<type>/?constat=<id>`.
  - **`/compte/constats/`** (session requise, `CACHE_PRIVE`, `noindex`) : message `r`, liste de `ligneMaDeclaration` avec « Ajouter des jours › », phrase « Un problème qui dure ? Revenez cocher les nouveaux jours. », état vide « Vous n'avez encore rien déclaré. ».
  - **Méthode** : un paragraphe « Déclarer » : cases cochées seulement, pas de prolongation automatique, « moi aussi » qui retient les cases communes et la plus petite quantité, plafond quotidien.
  - **README** : migration `0005` ajoutée aux étapes « Ouvrir la connexion », sans autre changement de procédure.

- [ ] **Step 1 : tests qui échouent.**
  - `ligneMaDeclaration` pour `prof-absent`, classe `4e:B`, 5 cases, 3 confirmées → détail « 4e B · 5 jours déclarés, 3 confirmés ».
  - Une demi-journée, 0 confirmée → « CP · 1 demi-journée déclarée, aucune confirmée pour l'instant ».
  - Type `froid` sans classe → détail sans préfixe de classe.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/presentation-saisie.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** la page, le lien, la méthode et le README.
- [ ] **Step 4 : vérifier** : `bun test && bun run typecheck && (cd quotidien && npx astro build)`, attendu : PASS. En local : la déclaration de la tâche 4 apparaît, « Ajouter des jours » rouvre le formulaire pré-rempli, une modification met à jour le nombre de jours, tout décocher retire la déclaration.
- [ ] **Step 5 : commit** : `feat(quotidien): mes constats`
