# Quotidien — lot 3 : comptes — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permettre de se connecter à Quotidien par un lien envoyé par e-mail, de choisir son profil et de se rattacher à 5 écoles ou établissements au plus, avec le poids « personnel vérifié » pour les adresses académiques. En ouverture du lot, la recherche passe par un index de mots au lieu de lire toute la table.

**Architecture:**
- Toute la logique est en modules TypeScript purs ou en fonctions de dépôt sur l'interface `Base` (lot 2), testés sous `bun test` avec `bun:sqlite`. Les pages Astro ne font qu'appeler ces fonctions.
- Les adresses sont chiffrées (AES-GCM) et reconnues par une empreinte (HMAC-SHA256), avec Web Crypto, disponible dans Bun comme dans les Workers.
- Une session est un jeton aléatoire posé en cookie. La base ne garde que son empreinte SHA-256.
- Les pages publiques (accueil, fiche, méthode) restent identiques pour tout le monde, donc cachables : aucune personnalisation n'y apparaît.

**Tech Stack:** Astro 7.5 (sortie `server`, `security.checkOrigin` par défaut à `true`), `@astrojs/cloudflare` 15, CLI `cf` 1.1 (`cloudflare.config.ts`), Cloudflare D1, Email Sending (binding `sendEmail`), Turnstile, Web Crypto, Bun 1.4.5.

**Spec:** `docs/superpowers/specs/2026-12-15-quotidien-design.md`, § 5 (comptes et identité), § 7 (parcours), § 8 (technique). Ce lot s'appuie sur les lots 1 et 2 : `quotidien/src/regles/`, `quotidien/src/serveur/` (`Base`, `depot.ts`), `quotidien/src/referentiel/`, `quotidien/migrations/0001_socle.sql`.

## Global Constraints

- **Aucune action distante** pendant l'exécution : pas de création de widget Turnstile, de secret, de migration distante ni de déploiement. Tout est décrit dans `quotidien/README.md`, et c'est le porteur qui le lance.
- **Connexion fermée par défaut** : tant que la variable `TURNSTILE_SITEKEY` est vide, `/connexion/` affiche « La connexion ouvrira bientôt » et n'envoie rien.
- **Adresses e-mail** : jamais stockées en clair, jamais écrites dans un journal (`console.*`), jamais placées dans une URL. Elles sont chiffrées dans la table `comptes` et dans la table des liens, à part des déclarations.
- **Lien de connexion** : valable **15 minutes**, utilisable **une seule fois**. Le lien ouvre une page de confirmation (`GET`) ; seul le bouton (`POST`) consomme le jeton, sinon un antivirus de messagerie qui ouvre les liens connecterait à la place de la personne. Au plus **3 liens par adresse sur 15 minutes** et **10 par 24 heures**.
- **Même réponse** à toute demande de lien recevable, que l'adresse ait déjà un compte, soit limitée ou non : « Si cette adresse peut recevoir un lien, il arrive dans quelques minutes. » Seules une adresse invalide et une messagerie jetable reçoivent un refus explicite.
- **Session** : cookie `__Host-session` (`Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`), valable **180 jours**, prolongée de 180 jours dès qu'il en reste moins de 90.
- **Profil** : `parent`, `eleve`, `personnel`. Un élève doit cocher « J'ai 15 ans ou plus », sinon le compte n'est pas créé : refus avec « Au premier degré et au collège, ce sont les parents qui déclarent ».
- **Rattachements** : **5 actifs au plus**. Retirer un rattachement est possible **une fois par période de 365 jours**. Exception : un rattachement ajouté il y a moins de 24 heures, sans déclaration du compte sur cet établissement, se retire sans compter (erreur de saisie).
- **Personnel vérifié** : profil `personnel` **et** adresse sur un domaine académique de la table ci-dessous. Il compte comme personnel seulement pour les rattachements marqués « personnel » au moment de l'ajout. Ils sont **2 au plus**, et seulement dans l'**académie de son adresse**. La marque ne se change pas après coup : pour la changer, il faut retirer le rattachement puis le rajouter.
- **Domaines académiques** (exacts, sans sous-domaine) → libellé d'académie du référentiel :
  - `ac-aix-marseille.fr` Aix-Marseille, `ac-amiens.fr` Amiens, `ac-besancon.fr` Besançon, `ac-bordeaux.fr` Bordeaux, `ac-clermont.fr` Clermont-Ferrand ;
  - `ac-corse.fr` Corse, `ac-creteil.fr` Créteil, `ac-dijon.fr` Dijon, `ac-grenoble.fr` Grenoble, `ac-guadeloupe.fr` Guadeloupe, `ac-guyane.fr` Guyane ;
  - `ac-reunion.fr` La Réunion, `ac-lille.fr` Lille, `ac-limoges.fr` Limoges, `ac-lyon.fr` Lyon, `ac-martinique.fr` Martinique, `ac-mayotte.fr` Mayotte ;
  - `ac-montpellier.fr` Montpellier, `ac-nancy-metz.fr` Nancy-Metz, `ac-nantes.fr` Nantes, `ac-nice.fr` Nice, `ac-normandie.fr` Normandie, `ac-caen.fr` Normandie, `ac-rouen.fr` Normandie ;
  - `ac-orleans-tours.fr` Orléans-Tours, `ac-paris.fr` Paris, `ac-poitiers.fr` Poitiers, `ac-reims.fr` Reims, `ac-rennes.fr` Rennes, `ac-strasbourg.fr` Strasbourg, `ac-toulouse.fr` Toulouse, `ac-versailles.fr` Versailles.
  - Tout autre domaine, y compris `education.gouv.fr` et un `ac-*.fr` absent de la table, donne un compte ordinaire.
- **Messageries jetables** : liste `disposable_email_blocklist.conf` du dépôt `disposable-email-domains/disposable-email-domains` (licence CC0), copiée dans le dépôt par un script, jamais téléchargée à l'exécution. Un domaine est refusé s'il figure dans la liste, ou si l'un de ses domaines parents y figure.
- **Pages de compte** (`/connexion/…`, `/bienvenue/`, `/compte/…`, `/deconnexion/`) : `Cache-Control: private, no-store`, `noindex`. Les formulaires marchent sans JavaScript, sauf le widget Turnstile. Le contrôle d'origine d'Astro (`security.checkOrigin`) reste actif.
- Redirection après connexion (`retour`) : seulement un chemin local qui commence par `/` mais pas par `//` ni par `/\`. Sinon, `/compte/`.
- Expéditeur : `connexion@envoi.observatoireeducation.fr`, nom « Quotidien ». Le sous-domaine `envoi` est déjà configuré pour l'envoi.
- Textes en français, avec tous les accents. Les fichiers de `quotidien/src/regles/` ne changent pas.

**Précisions apportées par ce plan à la conception** (des choix du plan, à signaler au porteur) :
- **Empreinte d'une adresse** : calculée sur une forme canonique, pour qu'une même boîte ne compte pas pour deux comptes. La forme est en minuscules, et la partie locale perd tout suffixe `+…`. Pour `gmail.com` et `googlemail.com`, les points de la partie locale sont aussi retirés et le domaine devient `gmail.com`. L'adresse chiffrée, celle qui sert à écrire, reste celle saisie.
- **`education.gouv.fr`** : on ne sait pas de quelle académie relève l'adresse, donc pas de poids « personnel ».
- **Un « retrait par an »** est la lecture retenue de « un rattachement ne se remplace qu'une fois par an » : on peut retirer une fois par an, et ajouter librement tant qu'on a moins de 5 rattachements.
- **Relances de service** cochées par défaut et présentées à l'inscription. **Lettre mensuelle** décochée par défaut. Ce lot ne fait qu'enregistrer ces choix : l'envoi arrive au lot 6.
- **Bouton « C'est mon école »** sur la fiche : un formulaire identique pour tous. Sans session, il mène à la connexion puis revient ajouter le rattachement.

## Review Focus

1. **Adresse saisie avec majuscules, espaces ou suffixe `+…`** (`  Marie.Dupont+ecole@Gmail.com `) : connexion au même compte que `mariedupont@gmail.com`. Test : tâche 2.
2. **Jeton de lien rejoué, expiré ou falsifié**, ou bouton envoyé deux fois : un seul compte et une seule session sont créés. Le second envoi affiche « Ce lien a déjà servi ou a expiré » avec un lien pour en demander un autre. Test : tâche 4.
3. **`retour` piégé** (`//exemple.org`, `https://exemple.org`, `/\exemple.org`, `javascript:…`) : redirection vers `/compte/`. Test : tâche 6.
4. **Sixième rattachement, ou deuxième retrait dans l'année** : refus avec un message qui dit quand le prochain retrait sera possible, rien n'est écrit. Test : tâche 5.
5. **Compte académique qui marque « personnel » un établissement d'une autre académie, ou un troisième** : refus, et le rattachement n'est pas créé. Test : tâche 5.

---

### Task 1 : index de recherche par mots

La recherche du lot 2 filtre `nom_recherche like '%…%'` et lit toute la table (58 000 lignes) à chaque requête. Une table de mots indexée réduit la lecture aux établissements dont un mot commence par le mot le plus long de la requête.

**Files:**
- Create: `quotidien/migrations/0002_recherche.sql`
- Modify: `quotidien/src/referentiel/sql.ts`, `quotidien/src/serveur/depot.ts`, `quotidien/README.md` (section « Coût »)
- Test: `tests/quotidien/referentiel-sql.test.ts`, `tests/quotidien/depot.test.ts`

**Interfaces:**
- Consumes: `normaliserRecherche`, `LigneEtablissement.nomRecherche` (lot 2)
- Produces:
  - Table `mots_recherche (mot text not null, uai text not null, primary key (mot, uai)) without rowid`
  - `motsDe(nomRecherche: string): string[]` (exportée par `sql.ts`) : les mots distincts, de 2 caractères au moins.
  - `chercherEtablissements(db, q)` : même signature et même contrat (au moins 3 caractères, au plus 10 résultats, tri alphabétique par `nom` puis `uai`, au plus 8 mots).

- [ ] **Step 1 : tests qui échouent.**
  - `motsDe("ecole jules ferry l isle d abeau")` donne `["ecole", "jules", "ferry", "isle", "abeau"]`.
  - Le SQL de `sqlReferentiel` commence par `delete from mots_recherche;`, insère une ligne par mot et par établissement, et reste sous le plafond de 60 000 octets par instruction. Le test applique `0001` puis `0002` puis ce SQL à une base de test.
  - Recherche : « jul fer » trouve « École Jules Ferry ». « ferry nantes » ne trouve que les établissements de Nantes. Un mot qui n'est le début d'aucun mot ne renvoie rien.
  - Plan de requête : `explain query plan` de la requête construite pour « jules ferry » mentionne `mots_recherche` avec `PRIMARY KEY`, et ne contient pas `SCAN etablissements`.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/referentiel-sql.test.ts tests/quotidien/depot.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter.**
  - **Pivot** : le mot le plus long de la requête (le premier en cas d'égalité), parmi ceux de 2 caractères au moins.
  - **Requête** : jointure `mots_recherche` → `etablissements` sur `m.mot >= ? and m.mot < ?`, avec comme bornes le pivot et le pivot suivi de `￿`, plus `actif = 1`. Les autres mots restent filtrés par `nom_recherche like '%…%' escape '\'` sur les seules lignes candidates. Les doublons sont écartés avec `distinct`.
  - **README** : remplacer la section « Coût » par le nouveau coût. Une recherche lit à peu près les établissements dont un mot commence par le pivot (quelques centaines), au lieu de 58 000 lignes. Une requête réduite à un mot très courant (« ecole ») lit encore beaucoup de lignes. Le rafraîchissement du référentiel écrit environ 300 000 lignes de mots.
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `perf(quotidien): recherche par index de mots`

### Task 2 : adresses, messageries jetables et domaines académiques

**Files:**
- Create: `quotidien/src/comptes/adresse.ts`, `quotidien/src/comptes/domaines-jetables.ts` (généré), `quotidien/scripts/jetables.ts`
- Modify: `package.json` racine (script `"quotidien:jetables": "bun quotidien/scripts/jetables.ts"`)
- Test: `tests/quotidien/adresse.test.ts`

**Interfaces:**
- Produces (`adresse.ts`) :
  - `normaliserAdresse(brute: string): string | null` : retire les espaces autour et met le domaine en minuscules. Renvoie `null` si l'adresse est invalide : longueur > 254, pas exactement un `@`, partie locale vide ou > 64, domaine sans point, ou caractère hors `[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]` dans la partie locale.
  - `formeCanonique(adresse: string): string` (entrée normalisée) : règle de l'empreinte, voir les contraintes.
  - `estJetable(domaine: string): boolean`
  - `academieDuDomaine(domaine: string): string | null` : la table des contraintes.
  - `domaineDe(adresse: string): string`
- Produces (`domaines-jetables.ts`) : `export const DOMAINES_JETABLES: ReadonlySet<string>`. Fichier généré par `scripts/jetables.ts` et commité, avec en tête un commentaire qui donne la source, la licence et la date.

- [ ] **Step 1 : tests qui échouent.**
  - `normaliserAdresse("  Marie.Dupont+ecole@Gmail.COM ")` donne `"Marie.Dupont+ecole@gmail.com"`.
  - `normaliserAdresse` renvoie `null` pour `"a@b"`, `"ab.fr"`, `"a@@b.fr"`, `"a b@c.fr"` et une partie locale de 65 caractères.
  - `formeCanonique("Marie.Dupont+ecole@gmail.com")` et `formeCanonique("mariedupont@googlemail.com")` valent toutes deux `"mariedupont@gmail.com"`.
  - `formeCanonique("Jean.Martin+x@ac-nantes.fr")` vaut `"jean.martin@ac-nantes.fr"` : les points sont gardés hors Gmail.
  - `estJetable("yopmail.com")` et `estJetable("mail.yopmail.com")` sont vrais ; `estJetable("ac-nantes.fr")` et `estJetable("orange.fr")` sont faux.
  - `academieDuDomaine("ac-nantes.fr")` vaut `"Nantes"`, `academieDuDomaine("ac-reunion.fr")` vaut `"La Réunion"`, `academieDuDomaine("ac-rouen.fr")` vaut `"Normandie"`.
  - `academieDuDomaine` vaut `null` pour `"education.gouv.fr"`, `"ac-inconnue.fr"` et `"x.ac-nantes.fr"`.
  - Chaque libellé de la table figure dans la liste des 30 académies métropolitaines et des DROM du référentiel. Écrire cette liste en dur dans le test.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/adresse.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** `adresse.ts`, puis `scripts/jetables.ts`. Le script télécharge `https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf`. Il ignore les lignes vides et les commentaires, met les domaines en minuscules, les trie et écrit le module. Il refuse d'écrire si la liste compte moins de 1 000 domaines. Lancer `bun run quotidien:jetables` une fois et commiter le fichier généré.
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): adresses, messageries jetables et domaines académiques`

### Task 3 : chiffrement, empreinte et jetons

**Files:**
- Create: `quotidien/src/comptes/crypto.ts`
- Test: `tests/quotidien/crypto.test.ts`

**Interfaces:**
- Produces:
  - `chiffrer(texte: string, cleBase64: string): Promise<string>` : AES-GCM 256 bits avec un IV aléatoire de 12 octets. Le résultat s'écrit `"v1:" + base64(iv ‖ chiffré)`.
  - `dechiffrer(chiffre: string, cleBase64: string): Promise<string>` : lève une erreur si le préfixe est inconnu ou si le contenu est altéré.
  - `empreinte(texte: string, cleBase64: string): Promise<string>` : HMAC-SHA256 en hexadécimal minuscule.
  - `jetonAleatoire(): string` : 32 octets aléatoires en base64url, sans `=`.
  - `hacherJeton(jeton: string): Promise<string>` : SHA-256 en hexadécimal minuscule.
  - Une clé doit faire exactement 32 octets une fois décodée, sinon erreur « Clé invalide ». Le message ne contient jamais la clé.

- [ ] **Step 1 : tests qui échouent.**
  - Aller-retour `chiffrer` → `dechiffrer` sur une adresse accentuée.
  - Deux chiffrements du même texte diffèrent.
  - Un octet modifié fait lever une erreur à `dechiffrer`, ainsi qu'une autre clé.
  - `empreinte` est stable pour une même clé et change avec la clé.
  - Une clé de 16 octets fait lever « Clé invalide ».
  - `jetonAleatoire()` fait 43 caractères `[A-Za-z0-9_-]`, et deux appels diffèrent.
  - `hacherJeton("abc")` vaut `"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"`.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/crypto.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** avec `crypto.subtle` et `crypto.getRandomValues` (pas de `node:crypto`), en important chaque clé une seule fois par appel.
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): chiffrement des adresses, empreintes et jetons`

### Task 4 : schéma des comptes, liens de connexion et sessions

**Files:**
- Create: `quotidien/migrations/0003_comptes.sql`, `quotidien/src/comptes/depot-comptes.ts`
- Test: `tests/quotidien/comptes.test.ts`. Mettre à jour `tests/quotidien/aide-base.ts` s'il n'applique pas toutes les migrations dans l'ordre.

**Interfaces:**
- Consumes: `Base` (lot 2) ; tâches 2 et 3.
- Produces:
  - Tables :
    - `comptes (id text primary key, empreinte text not null unique, adresse text not null, academie text, profil text check (profil in ('parent','eleve','personnel')), relances integer not null default 1, lettre integer not null default 0, cree_le text not null, vu_le text not null)`.
    - `liens_connexion (jeton_hache text primary key, empreinte text not null, adresse text not null, retour text, cree_le text not null, expire_le text not null, utilise_le text)`, avec un index sur `(empreinte, cree_le)`.
    - `sessions (jeton_hache text primary key, compte text not null references comptes (id), cree_le text not null, expire_le text not null)`.
  - `interface Cles { chiffrement: string; empreinte: string }`
  - `interface Compte { id: string; academie: string | null; profil: "parent" | "eleve" | "personnel" | null; relances: boolean; lettre: boolean }`
  - `demanderLien(db, cles, adresse: string, retour: string | null, maintenant: Date): Promise<{ jeton: string } | { refus: "invalide" | "jetable" } | { limite: true }>` : purge d'abord les liens expirés depuis plus d'un jour. `limite` signale le plafond atteint : la page ne le dit pas à la personne.
  - `consommerLien(db, cles, jeton: string, maintenant: Date): Promise<{ compte: Compte; nouveau: boolean; retour: string | null } | null>` : marque le lien comme utilisé par une écriture conditionnelle (`… where utilise_le is null`), pour que deux envois simultanés ne réussissent pas tous les deux. Crée le compte si l'empreinte est inconnue (`academie` déduite du domaine) et met à jour `vu_le`.
  - `ouvrirSession(db, compteId: string, maintenant: Date): Promise<{ jeton: string; expire: Date }>`
  - `compteDeSession(db, jeton: string, maintenant: Date): Promise<{ compte: Compte; prolongee: Date | null } | null>` : supprime une session expirée et prolonge selon les contraintes. `prolongee` donne la nouvelle échéance du cookie.
  - `fermerSession(db, jeton: string): Promise<void>`
  - `definirProfil(db, compteId, profil, quinzeAnsOuPlus: boolean, relances: boolean, lettre: boolean): Promise<"ok" | "moins-de-15-ans">`
  - `adresseDuCompte(db, cles, compteId): Promise<string>` (déchiffrée, pour l'affichage sur `/compte/` et pour les envois des lots suivants)
  - Identifiants de compte : `jetonAleatoire()`.

- [ ] **Step 1 : tests qui échouent** (base de test avec les 3 migrations, clés de test fixes, horloge passée en paramètre).
  - Une demande pour une adresse valide renvoie un jeton. La table contient l'empreinte et une adresse chiffrée, jamais l'adresse en clair : vérifier qu'aucune colonne ne contient `@`.
  - `"x@yopmail.com"` donne `{ refus: "jetable" }` ; `"pas-une-adresse"` donne `{ refus: "invalide" }`.
  - La 4e demande en 15 minutes donne `{ limite: true }`. Après 15 minutes, une demande passe. La 11e demande en 24 heures donne `{ limite: true }`.
  - `consommerLien` crée le compte (`nouveau: true`) puis renvoie `null` au second appel du même jeton.
  - Un jeton consommé 16 minutes après sa création donne `null`, ainsi qu'un jeton inconnu.
  - Deux liens pour `Marie.Dupont+a@gmail.com` puis `mariedupont@gmail.com` mènent au même compte.
  - Une adresse `@ac-nantes.fr` donne un compte avec `academie = "Nantes"`, une adresse `@orange.fr` donne `academie = null`.
  - Session : ouverte, retrouvée par `compteDeSession`. Elle est prolongée seulement s'il reste moins de 90 jours, et vaut `null` après 180 jours. Après `fermerSession`, elle vaut `null`.
  - `definirProfil(…, "eleve", false, …)` donne `"moins-de-15-ans"` et ne change rien.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/comptes.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter** `0003_comptes.sql` et `depot-comptes.ts`. Dates en ISO UTC (`toISOString()`).
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): comptes, liens de connexion et sessions`

### Task 5 : rattachements et personnel vérifié

**Files:**
- Create: `quotidien/migrations/0004_rattachements.sql`, `quotidien/src/comptes/rattachements.ts`
- Test: `tests/quotidien/rattachements.test.ts`

**Interfaces:**
- Consumes: `Compte` (tâche 4), `etablissement(db, uai)` (lot 2), table `declarations` (lot 2, colonne `compte`).
- Produces:
  - Table `rattachements (compte text not null references comptes (id), uai text not null references etablissements (uai), personnel integer not null, ajoute_le text not null, retire_le text, retrait_compte integer not null default 0)`, avec un index unique partiel sur `(compte, uai) where retire_le is null`.
  - `interface Rattachement { uai: string; nom: string; commune: string; personnel: boolean; ajouteLe: string }`
  - `rattachements(db, compteId): Promise<Rattachement[]>` : les actifs, triés par nom.
  - `peutEtrePersonnel(db, compte: Compte, uai: string): Promise<boolean>` : profil `personnel`, académie du compte égale à celle de l'établissement, moins de 2 rattachements personnels actifs.
  - `ajouterRattachement(db, compte: Compte, uai: string, personnel: boolean, maintenant: Date): Promise<"ok" | "deja" | "plein" | "inconnu" | "personnel-refuse">`
  - `retirerRattachement(db, compteId, uai, maintenant: Date): Promise<{ resultat: "ok" | "absent" } | { resultat: "trop-tot"; possibleLe: string }>`
  - `estPersonnelPour(db, compteId, uai): Promise<boolean>` : vrai si le compte a un rattachement actif marqué personnel sur cet établissement, avec un profil `personnel` et la même académie. C'est la valeur que le lot 4 écrira dans `declarations.personnel`.

- [ ] **Step 1 : tests qui échouent.**
  - **Ajouts** : cinq ajouts passent, le sixième donne `"plein"`. Un même établissement deux fois donne `"deja"`, un UAI inconnu ou inactif donne `"inconnu"`.
  - **Retraits** :
    - Un retrait d'un rattachement ajouté il y a plus de 24 heures donne `"ok"`. Un second retrait 100 jours plus tard donne `"trop-tot"` avec `possibleLe` égal à la date du premier retrait plus 365 jours.
    - Un retrait d'un rattachement ajouté il y a moins de 24 heures, sans déclaration, ne compte pas : un second retrait juste après passe.
    - Ce même retrait compte s'il existe une déclaration du compte sur cet établissement.
    - Après un retrait, le même établissement peut être rajouté.
  - **Personnel** : un compte `personnel` en `@ac-nantes.fr` peut marquer un établissement de l'académie de Nantes comme personnel. Un établissement de Rennes donne `"personnel-refuse"`, et aucun rattachement n'est créé. Un troisième établissement marqué personnel donne aussi `"personnel-refuse"`.
  - **Compte ordinaire** : un compte `parent` en `@ac-nantes.fr`, ou un compte `personnel` en `@orange.fr`, qui demande la marque personnel reçoit `"personnel-refuse"`.
  - `estPersonnelPour` est vrai seulement dans le cas autorisé, et faux après un retrait.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/rattachements.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter.**
  - Chaque ajout vérifie les règles et insère dans un seul `db.batch`, ou par une écriture conditionnelle, pour ne jamais dépasser 5 en cas de double clic.
  - Si `Base` n'a pas `batch`, l'ajouter à l'interface, puisque D1 le fournit, et à l'adaptateur de test.
- [ ] **Step 4 : vérifier** : `bun test tests/quotidien && bun run typecheck`, attendu : PASS.
- [ ] **Step 5 : commit** : `feat(quotidien): rattachements et personnel vérifié`

### Task 6 : envoi du lien, Turnstile, configuration et session dans Astro

**Files:**
- Move: `worker/turnstile.ts` → `shared/src/turnstile.ts`. Mettre à jour l'import de `worker/index.ts`, qui garde un import relatif : `../shared/src/turnstile.ts`.
- Create: `quotidien/src/comptes/message.ts`, `quotidien/src/comptes/retour.ts`, `quotidien/src/middleware.ts`
- Modify: `quotidien/cloudflare.config.ts`, `quotidien/src/env.d.ts`
- Test: `tests/quotidien/message.test.ts` (message et retour), `tests/worker.test.ts` (doit rester vert)

**Interfaces:**
- Consumes: tâches 3 et 4.
- Produces:
  - `messageConnexion(lien: string): { sujet: string; texte: string; html: string }`. Le sujet est « Votre lien de connexion à Quotidien ». Le texte donne le lien, sa durée (15 minutes) et « Si vous n'avez rien demandé, ignorez ce message ». Le HTML échappe le lien.
  - `retourSur(brut: string | null | undefined): string` : un chemin sûr, ou `/compte/` (voir les contraintes).
  - `cloudflare.config.ts` :
    - `EMAIL: bindings.sendEmail({ allowedSenderAddresses: ["connexion@envoi.observatoireeducation.fr"] })` ;
    - `SITE_URL: bindings.text("https://quotidien.observatoireeducation.fr")` ;
    - `TURNSTILE_SITEKEY: bindings.text("")` (vide : connexion fermée) ;
    - `TURNSTILE_SECRET`, `CLE_CHIFFREMENT` et `CLE_EMPREINTE` en `bindings.secret()`.
    - Vérifier les noms d'options avec `npx cf deploy --dry-run`, qui doit lister les nouveaux bindings.
  - `src/middleware.ts` : lit le cookie `__Host-session`. Si le cookie existe, il appelle `compteDeSession` et place le compte dans `Astro.locals.compte` (`Compte | null`). Si la session a été prolongée, il réécrit le cookie. Sans cookie, il n'interroge pas la base.
  - `env.d.ts` : type `App.Locals`.

- [ ] **Step 1 : tests qui échouent.**
  - `retourSur` pour `"/e/0440001A/"` donne ce chemin.
  - `retourSur` donne `/compte/` pour `"//exemple.org"`, `"https://exemple.org"`, `"/\\exemple.org"`, `"javascript:alert(1)"`, `""` et `null`.
  - `messageConnexion("https://quotidien.observatoireeducation.fr/connexion/verifier/?j=abc&r=%2F")` : le texte contient le lien tel quel ; le HTML contient `&amp;r=` et aucune balise `<script`.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/message.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter.** Déplacer Turnstile puis lancer `bun test tests/worker.test.ts` : attendu PASS.
- [ ] **Step 4 : vérifier** : `bun test && bun run typecheck && (cd quotidien && npx astro build && npx cf deploy --dry-run)`, attendu : PASS, build complet, et le dry-run liste `env.DB`, `env.EMAIL` et les variables. Aucune commande distante.
- [ ] **Step 5 : commit** : `feat(quotidien): envoi du lien, Turnstile et session`

### Task 7 : pages de connexion et de compte, mode d'emploi

**Files:**
- Create: `quotidien/src/pages/connexion/index.astro`, `quotidien/src/pages/connexion/verifier.astro`, `quotidien/src/pages/bienvenue.astro`, `quotidien/src/pages/compte/index.astro`, `quotidien/src/pages/compte/rattachements.astro`, `quotidien/src/pages/deconnexion.astro`
- Modify: `quotidien/src/pages/e/[uai].astro` (formulaire « C'est mon école › »), `quotidien/src/layouts/Page.astro` (lien « Mon compte » dans la navigation, identique pour tous), `quotidien/README.md`
- Test: `tests/quotidien/pages.test.ts`. On garde les décisions dans des fonctions pures testées, comme au lot 2. Les pages elles-mêmes sont vérifiées par `astro build` puis par `cf dev` en local.

**Interfaces:**
- Consumes: tâches 2 à 6 ; `chercherEtablissements` (tâche 1).
- Produces (les pages) :
  - **`/connexion/`**
    - `GET` : le formulaire (adresse, widget Turnstile, champ caché `retour`), plus une courte note sur ce qu'on garde et pourquoi : adresse chiffrée, servant seulement à écrire, effacée après 12 mois sans connexion.
    - `POST` : vérifie Turnstile, puis `demanderLien`, puis envoie le message. La même page de confirmation s'affiche sauf en cas de refus explicite.
    - Si `TURNSTILE_SITEKEY` est vide : « La connexion ouvrira bientôt », sans formulaire.
  - **`/connexion/verifier/?j=…&r=…`**
    - `GET` : un bouton « Me connecter » (formulaire `POST`), sans toucher la base.
    - `POST` : `consommerLien`, `ouvrirSession`, pose du cookie, puis redirection 303. Sans profil, vers `/bienvenue/?retour=…` ; sinon vers `retourSur(r)`. Un jeton invalide donne « Ce lien a déjà servi ou a expiré » et un lien vers `/connexion/`.
  - **`/bienvenue/`** (session requise)
    - Profil (trois boutons radio), case « J'ai 15 ans ou plus » pour un élève.
    - Relances : cochées par défaut, avec la phrase « Le problème dure-t-il toujours ? sur vos propres constats, arrêt possible à tout moment ».
    - Lettre mensuelle : décochée.
  - **`/compte/`** (session requise)
    - L'adresse du compte, les rattachements avec un bouton « Retirer » chacun, et le message de `"trop-tot"` avec sa date.
    - Une recherche pour ajouter un établissement, avec la case « J'y travaille (personnel) » seulement quand `peutEtrePersonnel` est vrai.
    - Les préférences (relances, lettre) et le bouton « Se déconnecter ».
  - **`/compte/rattachements/`** (`POST` : `uai`, `action` = `ajouter` ou `retirer`, `personnel`)
    - Sans session, redirection vers `/connexion/?retour=/e/<uai>/`.
    - Sinon, l'action, puis une redirection 303 vers `/compte/` avec le résultat en paramètre (`?r=ok|plein|deja|personnel-refuse|trop-tot&le=AAAA-MM-JJ`).
  - **`/deconnexion/`** (`POST`) : `fermerSession`, suppression du cookie, redirection vers `/`.
  - **Fiche** : un formulaire `POST /compte/rattachements/` (`action=ajouter`, `uai`) avec le bouton « C'est mon école › ». La page reste identique pour tous et garde `Cache-Control: public, max-age=300`.
  - **README**, nouvelle section « Ouvrir la connexion » :
    1. Créer un widget Turnstile pour `quotidien.observatoireeducation.fr`.
    2. Générer deux clés avec `openssl rand -base64 32`.
    3. Poser les trois secrets, avec la commande trouvée par `npx cf cli search "add a secret to a worker"` et vérifiée par `--help`.
    4. Écrire la sitekey dans `cloudflare.config.ts`.
    5. Appliquer les migrations `0002` à `0004`.
    6. Déployer.
    7. Tester avec sa propre adresse.
    - La section dit aussi **ne jamais changer `CLE_EMPREINTE`** (tous les comptes seraient perdus), ni `CLE_CHIFFREMENT` (adresses illisibles).
    - Elle donne la procédure locale : clés de test Turnstile `1x00000000000000000000AA` et `1x0000000000000000000000000000000AA`, la façon dont `cf dev` lit les secrets locaux (à vérifier et à écrire), et où apparaît l'e-mail simulé.

- [ ] **Step 1 : tests qui échouent.** Écrire les fonctions pures des décisions de page, par exemple `messageResultat(r, le)` pour le texte affiché après une action sur les rattachements :
  - `"plein"` donne « Vous avez déjà 5 écoles ou établissements. Retirez-en un pour en ajouter un autre. » ;
  - `"trop-tot"` avec `2027-12-20` donne « Vous avez déjà retiré un établissement cette année. Prochain retrait possible le 20 décembre 2027. » ;
  - `"personnel-refuse"` donne « Le statut de personnel vaut pour 2 établissements au plus, dans l'académie de votre adresse. » ;
  - une valeur inconnue donne `null`.
- [ ] **Step 2 : vérifier l'échec** : `bun test tests/quotidien/pages.test.ts`, attendu : FAIL.
- [ ] **Step 3 : implémenter les pages et le README.**
- [ ] **Step 4 : vérifier** : `bun test && bun run typecheck && (cd quotidien && npx astro build)`, attendu : PASS.
  - Puis, en local avec les clés de test, avec `curl` ou le navigateur :
    1. demande de lien ;
    2. lien lu dans le journal du serveur local ;
    3. `GET` de vérification (aucune session créée) ;
    4. `POST` (cookie posé) ;
    5. bienvenue ;
    6. ajout depuis une fiche ;
    7. retrait ;
    8. déconnexion.
  - Un `POST` avec `Origin: https://exemple.org` reçoit 403.
  - Noter dans le rapport ce qui a été vérifié et ce qui ne l'a pas été.
- [ ] **Step 5 : commit** : `feat(quotidien): pages de connexion et de compte`
