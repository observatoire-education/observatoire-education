# Quotidien

Application Astro (rendu serveur) sur Cloudflare Workers, avec une base D1. Elle sert la recherche d'établissement, la fiche `/e/<UAI>/` et la page `/methode/`.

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
