# Quotidien

Application Astro (rendu serveur) sur Cloudflare Workers, avec une base D1. Elle sert la recherche d'établissement, la fiche `/e/<UAI>/`, la page `/methode/` et les pages de compte (`/connexion/`, `/bienvenue/`, `/compte/`, `/deconnexion/`), fermées tant que la connexion n'est pas ouverte (section « Ouvrir la connexion »).

- Worker `quotidien`, base D1 `quotidien` (binding `DB`), domaine `quotidien.observatoireeducation.fr` : tout est déclaré dans `cloudflare.config.ts`.
- Migrations : `migrations/`. Référentiel des établissements : généré à la racine du dépôt, jamais commité.
- Prérequis : Node 22.18 ou plus, Bun 1.4.5, `bun install --frozen-lockfile` lancé à la racine. Les commandes `cf` se lancent depuis `quotidien/` (`npx cf …`).

Aucune de ces étapes n'est lancée automatiquement : c'est le porteur qui les exécute, dans l'ordre.

## Mise en ligne (une seule fois)

### 1. Se connecter à Cloudflare

```sh
cd quotidien
npx cf login
```

Réussite : la commande confirme le compte. À défaut, exporter `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`.

### 2. Créer la base D1

```sh
npx cf d1 create --name quotidien
```

Réussite : la réponse contient l'**identifiant** (UUID) de la base. Le noter.

`cf d1 migrations apply` et `cf d1 raw` n'acceptent qu'un identifiant, pas un nom. Si le déploiement (étape 5) ou une commande réclame cet identifiant, l'écrire dans `cloudflare.config.ts` (l'option `id` existe, le nom suffit sinon) :

```ts
DB: bindings.d1({ name: "quotidien", id: "<UUID de la base>" }),
```

Le commiter : l'identifiant n'est pas un secret.

### 3. Appliquer les migrations à distance

```sh
npx cf d1 migrations apply <UUID de la base> --dir migrations
```

(`--dry-run` affiche la commande sans l'exécuter.) Réussite : chaque fichier de `migrations/` (`0001_socle.sql`, `0002_recherche.sql`, …) est listé comme appliqué. Vérification :

```sh
npx cf d1 raw <UUID de la base> --sql "select name from sqlite_master where type='table'"
```

### 4. Générer puis charger le référentiel

Depuis la **racine** du dépôt. Le référentiel part des fiches de l'observatoire, qu'il faut avoir construites :

```sh
bun run data                      # si site/data n'existe pas ou est ancien
bun run quotidien:referentiel     # écrit .cache/quotidien/referentiel.sql (environ 12 Mo)
```

Réussite : le script affiche le nombre d'établissements retenus (au moins 40 000, sinon il s'arrête).

`cf` n'a pas de commande d'import de fichier SQL (`cf d1 raw` n'a pas d'option `--file` et le script dépasse la limite d'arguments). On utilise donc Wrangler 4.159.0 (la version fixée par la publication de l'observatoire). Il ne lit pas `cloudflare.config.ts` et retrouve une base par son nom dans un fichier de configuration Wrangler : on lui en donne un, temporaire et hors du dépôt, avec l'UUID de l'étape 2.

Wrangler a sa propre authentification, distincte de celle de `cf` : avant la première commande, lancer `npx wrangler@4.159.0 login` (une fenêtre de navigateur s'ouvre), ou exporter `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` dans le terminal. Dans le heredoc ci-dessous, **remplacer `<UUID de l'étape 2>`** par l'identifiant noté à l'étape 2, sans les chevrons. À lancer depuis la racine du dépôt :

```sh
# configuration Wrangler temporaire, hors du dépôt (ne pas la ranger dans le dépôt)
cat > "${TMPDIR:-/tmp}/quotidien-import.jsonc" <<EOF
{ "name": "quotidien", "d1_databases": [{ "binding": "DB", "database_name": "quotidien", "database_id": "<UUID de l'étape 2>" }] }
EOF
npx wrangler@4.159.0 d1 execute quotidien --remote -y --file=.cache/quotidien/referentiel.sql --config "${TMPDIR:-/tmp}/quotidien-import.jsonc"
```

L'option `-y` évite toute question : le script s'exécute directement. Réussite : un compte de requêtes exécutées, sans erreur. Vérification :

```sh
npx cf d1 raw <UUID de la base> --sql "select count(*) from etablissements where actif = 1"
```

Le script doit être appliqué **en entier** : il se termine en désactivant (`actif = 0`) les établissements non vus lors de cette génération. Un script coupé en deux ou tronqué laisserait des établissements fermés actifs, ou désactiverait à tort les autres. Il commence aussi par vider l'index de recherche (`mots_recherche`) avant de le reconstruire : une exécution interrompue laisse l'index vide ou partiel, et la recherche ne renvoie rien ou presque, sans erreur visible. Dans ce cas, relancer le script en entier ; la recherche reste incomplète jusque-là. La documentation de D1 (pages « Import and export data » et « Wrangler commands ») ne dit pas si `wrangler d1 execute --file` est transactionnel : ne pas compter sur un retour arrière.

**Le rafraîchissement exige l'offre payante (Workers Paid).** Une exécution écrit environ 650 000 lignes (300 000 mots supprimés puis réécrits, 58 000 établissements, vacances). L'offre gratuite plafonne à 100 000 lignes écrites par jour et à 5 millions de lignes lues par jour (source : https://developers.cloudflare.com/d1/platform/pricing/) : un dépassement en cours de script laisserait l'index vide. L'offre payante inclut 50 millions de lignes écrites et 25 milliards de lignes lues par mois. Le compte du porteur est sur Workers Paid.

État de vérification : `cf login`, `cf d1 create`, `cf d1 migrations apply` (avec `--dir`), `cf d1 raw --sql` et `cf deploy` ont été vérifiés par `--help`, `--dry-run` ou `cf cli search`, sans appel distant. `wrangler@4.159.0 d1 execute <nom> --remote -y --file --config` est vérifié par `--help` seulement ; aucune exécution réelle n'a eu lieu.

### 5. Premier déploiement

Avant tout déploiement de la configuration actuelle, mettre en place les trois secrets (section « Ouvrir la connexion », étapes 2 et 4) : sans eux, le déploiement peut être refusé. Pour un Worker jamais déployé, les joindre au déploiement avec `--secrets-file` (étape 4, second cas).

```sh
cd quotidien
npx cf deploy
```

La commande construit l'application puis envoie le Worker. Réussite : elle liste les bindings (`env.DB (quotidien)`, `env.ASSETS`) et l'adresse du Worker. Pour tout contrôler sans rien envoyer : `npx cf deploy --dry-run`.

### 6. Vérifier le domaine

`quotidien.observatoireeducation.fr` est déclaré dans `cloudflare.config.ts` : le déploiement crée le domaine personnalisé. Vérifier :

```sh
curl -sI https://quotidien.observatoireeducation.fr/ | head -3
curl -sI https://quotidien.observatoireeducation.fr/e/0020043L/ | rg -i "HTTP|cache-control"
```

Réussite : `200`, et `cache-control: public, max-age=300` sur la fiche. Si le certificat n'est pas encore émis, attendre quelques minutes et recommencer. Contrôler aussi `/?q=jules ferry` et `/methode/` dans un navigateur.

### 7. Activer le déploiement automatique

Le workflow `.github/workflows/quotidien.yml` se lance à chaque push sur `main` qui touche `quotidien/**`, `shared/**`, `site/src/styles/obs.css`, `bun.lock` ou `package.json` (racine), et à la demande. Il ne fait rien tant que la variable de dépôt `QUOTIDIEN_ACTIF` n'est pas `true`. Il utilise les secrets `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`, déjà présents.

Le jeton existant sert à la publication de l'observatoire : il n'a peut-être pas tous les droits dont Quotidien a besoin. **Avant d'activer `QUOTIDIEN_ACTIF`**, vérifier le jeton dans le tableau de bord Cloudflare (Mon profil › Jetons d'API) et le compléter si besoin :

- compte : **Workers Scripts** en édition, **D1** en édition ;
- zone `observatoireeducation.fr` : **Workers Routes** en édition et **DNS** en édition (pour le domaine personnalisé).

```sh
gh variable set QUOTIDIEN_ACTIF --body true
```

Réussite : `gh variable list` montre `QUOTIDIEN_ACTIF true`. Lancer ensuite le workflow une fois à la main (`gh workflow run quotidien`) et vérifier qu'il passe. Pour suspendre : `gh variable set QUOTIDIEN_ACTIF --body false`.

## Ouvrir la connexion

**Précondition : ne pas ouvrir au public avant le lot 6.** Il faut d'abord le registre de traitement, les mentions d'information, la suppression du compte à la demande et la purge des comptes sans connexion depuis 12 mois (promise par la page `/connexion/`). D'ici là, seule une ouverture limitée au porteur, pour tester avec sa propre adresse, est possible : ne pas diffuser l'adresse de connexion.

**Pousser sur `main` déploie la configuration du moment** dès que la variable de dépôt `QUOTIDIEN_ACTIF` vaut `true` (voir « Activer le déploiement automatique ») : une sitekey écrite dans `cloudflare.config.ts` part en ligne au premier push. Poser les secrets (étape 4) avant d'activer cette variable, et avant tout push qui contient la sitekey.

Tant que `TURNSTILE_SITEKEY` est vide dans `cloudflare.config.ts`, ou qu'un des trois secrets manque, toutes les pages de compte affichent « La connexion ouvrira bientôt » et rien n'est envoyé ; les fiches n'ont pas le bouton « C'est mon école › » ni l'en-tête le lien « Mon compte ». Les pages construites d'avance (`/methode/`, 404) ne voient que la sitekey, lue à la construction. Pour ouvrir, dans l'ordre :

**Condition impérative : les trois secrets (`TURNSTILE_SECRET`, `CLE_CHIFFREMENT`, `CLE_EMPREINTE`) doivent être en place au plus tard avec le premier déploiement qui contient la configuration actuelle.** Ils y sont déclarés comme secrets obligatoires : `astro build` signale « Missing required secrets » quand ils manquent, et un déploiement peut être refusé sans eux. Tant que les secrets et les migrations ne sont pas en place, **commiter sans pousser** sur `main` : le déploiement automatique partirait sans eux.

### 1. Créer le widget Turnstile

Tableau de bord Cloudflare › Turnstile › Ajouter un widget : nom « Quotidien », nom d'hôte `quotidien.observatoireeducation.fr`, mode « Managé ». Noter la **clé de site** (sitekey, publique) et la **clé secrète**.

### 2. Générer les deux clés

```sh
openssl rand -base64 32    # CLE_CHIFFREMENT
openssl rand -base64 32    # CLE_EMPREINTE
```

Les ranger dans un gestionnaire de mots de passe : il n'existe aucune autre copie.

- **Ne jamais changer `CLE_EMPREINTE`** : les comptes sont retrouvés par une empreinte calculée avec elle. Une autre clé, et plus aucune adresse ne retrouve son compte : tous les comptes sont perdus.
- **Ne jamais changer `CLE_CHIFFREMENT`** : les adresses enregistrées deviendraient illisibles (plus d'envoi possible vers les comptes existants).

### 3. Appliquer les migrations

```sh
cd quotidien
npx cf d1 migrations apply <UUID de la base> --dir migrations
```

Réussite : `0003_comptes.sql` et `0004_rattachements.sql` (et `0002_recherche.sql` s'il ne l'était pas déjà) sont listés comme appliqués ; les migrations déjà passées ne sont pas rejouées. Les tables nouvelles ne gênent pas la version en ligne.

### 4. Poser les trois secrets

Deux cas, selon que le Worker `quotidien` a déjà été déployé ou non.

**Le Worker existe déjà** (`npx cf deploy` a déjà été lancé une fois). Commande trouvée par `npx cf cli search "add a secret to a worker"` (`cf workers secrets update`, « crée une nouvelle version avec ce secret »), vérifiée par `--help` et `--dry-run`. Une fois par secret ; `read -rs` évite de laisser la valeur dans l'historique du terminal (coller la valeur, puis Entrée) :

```sh
read -rs V && npx cf workers secrets update TURNSTILE_SECRET --worker quotidien --type secret_text --text "$V"; unset V
read -rs V && npx cf workers secrets update CLE_CHIFFREMENT --worker quotidien --type secret_text --text "$V"; unset V
read -rs V && npx cf workers secrets update CLE_EMPREINTE --worker quotidien --type secret_text --text "$V"; unset V
```

**Le Worker n'a jamais été déployé, ou en cas de doute** : non vérifié si `cf workers secrets update` accepte un Worker qui n'existe pas encore (la commande vise `…/workers/scripts/quotidien/secrets` ; aucun appel réel n'a été fait). La voie sûre est de joindre les secrets au déploiement de l'étape 6 avec `cf deploy --secrets-file` (option vue dans `npx cf deploy --help` ; `npx cf deploy --dry-run --secrets-file <fichier>` liste bien les trois secrets parmi les bindings, sans rien envoyer). Créer le fichier hors du dépôt, lisible par soi seul, puis y coller les valeurs avec un éditeur (pas en les tapant dans le terminal, qui les garderait dans l'historique) :

```sh
(umask 077 && touch "${TMPDIR:-/tmp}/quotidien-secrets.env")
open -e "${TMPDIR:-/tmp}/quotidien-secrets.env"    # trois lignes : TURNSTILE_SECRET=…, CLE_CHIFFREMENT=…, CLE_EMPREINTE=…
```

Un `$` dans une valeur doit s'écrire `\$` (le fichier suit le format dotenv, qui développe les variables).

### 5. Écrire la sitekey

Dans `cloudflare.config.ts`, remplacer `TURNSTILE_SITEKEY: bindings.text("")` par la clé de site de l'étape 1 (elle est publique : elle s'affiche dans la page). Commiter, **sans pousser** tant que les étapes 3 et 4 ne sont pas faites.

### 6. Déployer

Depuis `quotidien/` :

```sh
npx cf deploy                                                          # secrets déjà posés (étape 4, premier cas)
npx cf deploy --secrets-file "${TMPDIR:-/tmp}/quotidien-secrets.env"   # sinon (étape 4, second cas)
rm -f "${TMPDIR:-/tmp}/quotidien-secrets.env"
```

Réussite : la liste des bindings montre `env.TURNSTILE_SECRET`, `env.CLE_CHIFFREMENT` et `env.CLE_EMPREINTE` en `Secret`, et `env.TURNSTILE_SITEKEY` avec la clé de site. Ensuite seulement, pousser sur `main`. Non vérifié : que les déploiements suivants (workflow automatique, sans `--secrets-file`) gardent les secrets déjà posés ; le contrôler après le premier passage du workflow (étape 7 : la page de connexion doit toujours afficher le formulaire).

### 7. Tester avec sa propre adresse

Ouvrir `https://quotidien.observatoireeducation.fr/connexion/`, saisir son adresse, recevoir le lien (expéditeur « Quotidien », `connexion@envoi.observatoireeducation.fr`), cliquer sur « Me connecter », choisir un profil, puis ajouter une école depuis sa fiche (« C'est mon école › ») et la retrouver dans « Mon compte ». Vérifier aussi les en-têtes :

```sh
curl -sI https://quotidien.observatoireeducation.fr/connexion/ | rg -i "HTTP|cache-control"    # private, no-store
curl -sI https://quotidien.observatoireeducation.fr/e/0020043L/ | rg -i "cache-control"        # public, max-age=300
```

Pour refermer : remettre `TURNSTILE_SITEKEY` à `""` et redéployer (les comptes restent en base).

### En local

1. Créer `quotidien/.dev.vars` (ignoré par git, jamais commité) avec la clé secrète de test de Turnstile (elle accepte toujours) et deux clés locales :

   ```sh
   cd quotidien
   cat > .dev.vars <<EOF
   TURNSTILE_SECRET=1x0000000000000000000000000000000AA
   CLE_CHIFFREMENT=$(openssl rand -base64 32)
   CLE_EMPREINTE=$(openssl rand -base64 32)
   EOF
   ```

   `cf dev` lit les secrets dans ce fichier (vérifié). En revanche, il ne lit **pas** `TURNSTILE_SITEKEY` depuis `.dev.vars` ni depuis une variable d'environnement (vérifié : la valeur reste celle de `cloudflare.config.ts`). Pour tester, remplacer donc temporairement `""` par la clé de site de test `1x00000000000000000000AA` dans `cloudflare.config.ts`, et **ne pas commiter ce changement** (`git checkout cloudflare.config.ts` après le test).
2. Appliquer les migrations `0001` à `0004` à la base locale comme dans « Développement local » (la boucle `for m in migrations/*.sql` les prend toutes). Sans référentiel chargé, insérer à la main un ou deux établissements dans `etablissements` et `mots_recherche` suffit pour tester.
3. Lancer `npx cf dev`, ouvrir `http://localhost:4321/connexion/` et demander un lien (le widget de test passe tout seul). Avec `curl`, envoyer `cf-turnstile-response=XXXX.DUMMY.TOKEN.XXXX` et l'en-tête `Origin: http://localhost:4321` (sinon le contrôle d'origine d'Astro répond 403).
4. **L'e-mail n'est pas envoyé** : il est simulé. `npx astro dev logs` montre une ligne « send_email binding called with MessageBuilder » (expéditeur, destinataire, sujet) et le chemin du texte, dans `quotidien/.cloudflare/tmp/email/<…>/email-text/<…>.txt`. Le lien s'y trouve, avec l'adresse de production (`SITE_URL`) : remplacer `https://quotidien.observatoireeducation.fr` par `http://localhost:4321` avant de l'ouvrir. La base ne garde que le haché du jeton : le lien ne peut pas être retrouvé autrement.
5. Le cookie `__Host-session` est marqué `Secure` : `curl` le garde et le renvoie sur `http://localhost` (vérifié). Les navigateurs traitent en général `localhost` comme sûr ; si l'un d'eux refuse le cookie, la session ne tient pas d'une page à l'autre (non vérifié dans un navigateur).

## Rafraîchir le référentiel

Manuel, à refaire après chaque publication de l'observatoire (le référentiel n'est pas automatisé dans ce lot, et le workflow ne le touche pas). Wrangler doit être authentifié (`npx wrangler@4.159.0 login`, ou `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` exportés), et `<UUID de l'étape 2>` remplacé dans le heredoc par l'identifiant de la base. Depuis la racine :

```sh
bun run data
bun run quotidien:referentiel
# configuration Wrangler temporaire, hors du dépôt (ne pas la ranger dans le dépôt)
cat > "${TMPDIR:-/tmp}/quotidien-import.jsonc" <<EOF
{ "name": "quotidien", "d1_databases": [{ "binding": "DB", "database_name": "quotidien", "database_id": "<UUID de l'étape 2>" }] }
EOF
npx wrangler@4.159.0 d1 execute quotidien --remote -y --file=.cache/quotidien/referentiel.sql --config "${TMPDIR:-/tmp}/quotidien-import.jsonc"
```

Le fichier `quotidien-import.jsonc` est celui de l'étape 4 : le recréer s'il a disparu. Le script des référentiels affiche aussi les académies sans année scolaire bornée à la date du jour (et leur nombre d'établissements) : leurs fiches ne publient aucun chiffre tant que le calendrier officiel n'a pas de rentrée pour elles. Le script remet à jour les établissements et les vacances scolaires, puis désactive ceux qui n'apparaissent plus. Il faut l'appliquer en entier (voir l'étape 4). Après coup, refaire le comptage de l'étape 4.

## Coût

Une recherche passe par la table `mots_recherche` : elle lit à peu près les établissements dont un mot commence par le mot le plus long de la requête (quelques centaines de lignes), au lieu des 58 000 de la table. Une requête réduite à un mot très courant (« ecole ») lit encore beaucoup de lignes. Le rafraîchissement du référentiel écrit environ 300 000 lignes de mots (il vide puis reconstruit l'index), ce qui compte dans les écritures quotidiennes de D1. Après `0002_recherche.sql`, la recherche ne trouve rien tant que le référentiel n'a pas été réappliqué.

## Développement local

`cf dev` délègue à `astro dev`, qui tourne en démon (`npx astro dev stop` pour l'arrêter). Aucune authentification ni commande distante.

`cf d1 migrations apply --local` exige un identifiant de base, qui n'existe pas en local, et le référentiel (12 Mo) dépasse la limite d'arguments de `cf d1 raw`. On charge donc la base locale avec `sqlite3` :

```sh
cd quotidien
npx cf dev                         # lancer, faire une requête (curl localhost:<port>/), ce qui crée la base locale
npx astro dev stop                 # arrêter le serveur avant d'écrire dans le fichier
F=$(fd -e sqlite . .cloudflare/state/v3/d1)    # le fichier SQLite créé par cf dev
for m in migrations/*.sql; do sqlite3 "$F" < "$m"; done    # toutes les migrations, dans l'ordre des noms
sqlite3 "$F" < ../.cache/quotidien/referentiel.sql
npx cf dev
```

Réussite : `sqlite3 "$F" "select count(*) from etablissements where actif = 1"` donne environ 57 900, et `/?q=jules ferry` affiche dix collèges. Les migrations ne sont pas inscrites dans `d1_migrations` par ce chemin : c'est sans conséquence en local. Le référentiel est à produire d'abord (`bun run data`, puis `bun run quotidien:referentiel` à la racine).

Une fiche est mise en cache 5 minutes par le navigateur : en local, un rechargement peut montrer une ancienne version.

## Vérifications

```sh
bun run typecheck
bun test tests/quotidien
cd quotidien && npx astro build    # sortie dans .cloudflare/output/v1/
```
