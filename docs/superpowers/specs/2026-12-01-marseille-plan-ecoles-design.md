# Marseille : état des écoles et Plan Écoles — conception

Date : 2026-12-01. Statut : à valider par le porteur.

## Intention

Marseille a connu un déficit d'investissement dans ses écoles, rendu public en 2019-2021 puis traité par le Plan Écoles (« Marseille en Grand », plus de 1,5 Md€ annoncés, 188 écoles neuves ou totalement rénovées par la SPEM, 304 rénovations plus légères à la charge de la Ville). L'observatoire veut montrer ce constat **avec les chiffres publiés par la Ville elle-même**, école par école, sur la fiche de chaque école et sur la page de Marseille.

Principe porteur, voulu par le porteur et réutilisable au-delà de Marseille : **une donnée figée (audit arrêté à une date, PDF, liste publiée sur une page web) est extraite une fois dans un format pivot à nous, versionné, avec sa provenance ; elle n'est jamais recalculée par la collecte nocturne.** Le site la relit comme n'importe quelle autre donnée.

## Ce qui existe côté Ville (constaté le 2026-12-01)

| Jeu | Forme | État |
|---|---|---|
| Audit des écoles 2019 (`marseille-audit-des-ecoles-et-suivi-traitement-des-criticites`, CSV sur datasud.fr) | Index de 1 497 fichiers : 288 sites (écoles, réfectoires, gymnases, conciergeries), sans UAI ; nom de site, arrondissement, adresse, coordonnées, nom et URL du fichier (documents.e-mrs.fr) | Figé (mars 2021) |
| Diagnostic technique amiante (`marseille-diagnotic-technique-amiante-des-ecoles`, CSV sur datasud.fr) | 481 lignes **avec UAI** : type, nom, bâtiment, année du DTA, URL de la fiche PDF | Vivant (octobre 2024) |
| **Fichiers de la carte « Votre école »** (marseille.fr, hors open data) | 5 CSV chargés par les pages école et la carte du Plan Écoles, détaillés ci-dessous : travaux du quotidien 2023-2026 avec montants, Plan Écoles (vague, type, SPEM, livraison, montant), équipements, sécurité | Vivant, sans licence affichée, serveur fermé aux robots |
| Écoles élémentaires / maternelles 2024 (Ville, data.gouv.fr) | Liste des écoles publiques avec **UAI**, nom, adresse, coordonnées | Vivant (octobre 2024) |

### Les fichiers de la carte « Votre école »

Trouvés le 2026-12-01 par le porteur, servis depuis `https://www.marseille.fr/sites/default/files/contenu/ecoles/fichier/` :

| Fichier | Contenu |
|---|---|
| `base_10_09_26.csv` (484 écoles) | Identifiant Ville (`ELEM_SOLIDARITE`, `MAT_SOLIDARITE_I`…), type, nom, code postal, adresse, coordonnées. **Plan Écoles** : `SPEM ou autre`, `Livraison SPEM`, `Montant trx SPEM`, `Vague` (1 à 3), `Type intervention gros travaux` (construction neuve, démolition-reconstruction, rénovation, rénovation-extension). **Travaux du quotidien** par période : `intervention2023`/`Montant2023`, `intervention2024`/`Montant2024`, `interventonete2025`/`Montantete2025`, `interventiontoussaint25`/`Montanttoussaint25`, `interventionhiver25`/`Montanthiver25`, `intervention2025`/`Montant2025`, `Travaux fevrier 2026`/`Montant fevrier 2026`, `intervention2026`/`Montant2026`, plus `Old_intervention2025`/`Old_Montant2025` et `SPLIT intervention2025`. Les interventions sont des listes de catégories fixes (électricité, études, aménagement intérieur, clôture, salles de classe, sanitaires, menuiseries, plan canicule, alarmes…). Lien vers la fiche école de la Ville |
| `base_vague6.csv` | Écoles des vagues, avec un texte d'avancement en HTML (programme, calendrier) |
| `base_information9.csv` (séparateur `;`) | Nombre de classes, salle de motricité, jeux de cour, jardin, réfectoire (m², places, enfants), ULIS, AESH, accueils, études, ateliers |
| `base_securite4.csv` | Petits piétons, rue des enfants, alarmes, vidéoprotection, zone 30, médiateurs, PPMS, conciergerie… |
| `base_ecole_121225.csv` | Version antérieure (12/12/2025) du premier fichier |

Ordres de grandeur (relevé du 2026-12-01, montants tels que publiés) : 2023 → 337 écoles, ≈ 36,6 M€ ; 2024 → 423 écoles, ≈ 37,0 M€ ; 2026 → 254 écoles, ≈ 15,3 M€ ; 85 écoles dans les vagues, 42 montants SPEM pour ≈ 311 M€.

Points non élucidés (posés à la Ville, voir `docs/marseille/demandes-ville-de-marseille.md`) : montants HT ou TTC (Aygalades-Oasis : colonne 16 M€, texte « 25 M€ TTC ») ; nature des montants du quotidien (voté, engagé, réalisé) ; recouvrement des colonnes 2025.

**Accès** : le serveur renvoie une page de vérification JavaScript aux clients automatisés ; on ne la contourne pas. **Relevés manuels** (décision du porteur) : le porteur télécharge les cinq fichiers dans son navigateur et les dépose dans `.cache/figees/marseille-carte-ecoles/<date>/` ; le script fait le reste. Premier relevé : 2026-12-01 (fichiers déposés, empreintes notées).

### L'audit : deux prestataires, une grille commune

Même grille partout : environ 30 postes codés `02A` à `14B` (structure, fondations, couverture, façades, menuiseries, cloisons, faux plafonds, revêtements, mobilier, acoustique, qualité de l'air, éclairage, hygiène, chauffage, eau chaude, ascenseurs, ventilation, évacuation, sécurité incendie, anti-intrusion, cour, préau, jeux, clôtures, arbres, réseaux, courants forts et faibles, accessibilité, praticabilité), regroupés en trois familles (UPEP = structure, Locaux, Équipement) et notés **de 1 (dégradation critique) à 5 (parfait)**, ou SO (sans objet).

- **Arrondissements 1 et 6 à 12 — Qualiconsult.** Fichiers `rapport_synthese_<n°>-<type>-<nom>.pdf` (synthèse : 5 pages, notes en **graphiques radar sous forme d'images**, inexploitables), `rapport_<n°>-<type>-<nom>.pdf` (rapport complet, ~400 pages, **texte**) et un zip par site. Le rapport complet donne : la grille de renseignements (catégorie, effectif, date de visite), le contrôle des rapports réglementaires (électricité, SSI, gaz, amiante, plomb, accessibilité : `1 = Absent` … `4 = RAS`), un tableau par poste (état général, **degré d'urgence de programmation** `1 - Immédiate` / `2 - A programmer` / `3 - Intervention` / `4 - Sans urgence`, fonctionnalité, montant du maître d'œuvre) et des fiches de constat numérotées (localisation, poste, état, observation, préconisation, corps d'état, **coût en € HT**). Exemple : école élémentaire Abeilles, 67 fiches, 50 chiffrées, 192 280 € HT.
- **Arrondissements 2 à 5 et 13 à 16 — second prestataire.** Fichiers `<n°>_Synthese_<type>_<nom>.pdf` (2 pages, export Excel, **texte propre** : note par poste, moyenne par famille, numéro d'équipement, numéro d'UPEP) et un zip par site (30 à 40 Mo) dont le contenu reste à inspecter (urgences et coûts probables).

Le numéro en tête de fichier est le **numéro d'équipement de la Ville** (ex. 1277, 1279) ; il est commun aux deux formats.

### Liens morts

Les 1 497 liens testés le 2026-12-01 : les 167 fichiers des arrondissements **1 à 5 répondent** ; **les 1 330 des arrondissements 6 à 16 redirigent vers `/erreur/maintenance.php`**, soit 229 sites sur 288. Aucune copie sur archive.org. Liste : `docs/marseille/audit-2019-liens-indisponibles.csv`.

Décision du porteur : **extraire maintenant ce qui est accessible, publier la liste de ce qui ne l'est pas, et signaler à la Ville** (le porteur écrit lui-même au service open data). Quand des liens reviennent, on relance l'extraction.

Couverture accessible aujourd'hui, en croisant prestataires et liens morts : Qualiconsult → seulement le 1er arrondissement (≈ 8 bâtiments) ; second prestataire → arrondissements 2 à 5 (≈ 76 synthèses) ; rien pour les arrondissements 6 à 16.

## Découpage décidé (porteur, 2026-12-01)

- **Rôle des sources** (après la découverte des fichiers de la carte) : les **fichiers de la carte sont le cœur** (ce qui a été fait depuis 2023, toute la ville) ; l'audit 2019 est le contexte « avant », sur la couverture disponible.
- **Maintenant** : le mécanisme figé, y compris les **relevés datés** ; l'extraction des fichiers de la carte ; le lecteur du **second format** (synthèses, arrondissements 2 à 5) ; l'archivage en release de tout ce qui répond ; le rattachement et sa relecture ; la source amiante ; la liste du Plan Écoles ; l'onglet de la fiche école ; l'onglet de la page Marseille **sans agrégats par arrondissement** ; la section Méthode. Pour les 8 bâtiments Qualiconsult accessibles, seuls la date de visite, la catégorie, l'effectif et le lien vers le PDF archivé sont repris (pas de notes : la synthèse Qualiconsult est en images).
- **Reporté** tant que les arrondissements 6 à 12 ne répondent pas : le lecteur du rapport complet Qualiconsult (`constats.csv`, `reglementaire.csv`, urgences, coûts) et les agrégats par arrondissement de la page Marseille. Les tables et colonnes concernées sont décrites ci-dessous pour que le format pivot ne change pas le jour où on les ajoute.

## Objectifs

1. Un mécanisme générique de **données figées** : convention de dossier, format de provenance, lecture par le pipeline sans collecte nocturne.
2. L'audit 2019 extrait dans ce format pour tous les sites accessibles, la liste des indisponibles comprise.
3. Les PDF et zip utilisés archivés dans une **release GitHub** dédiée.
4. Le diagnostic amiante ajouté comme **source normale** (collecte nocturne, référentiel avec UAI).
5. Les fichiers de la carte « Votre école » en **relevés datés** (travaux du quotidien, Plan Écoles, équipements), qui remplacent la saisie à la main de la liste des vagues.
6. Affichage sur la **fiche école** (écoles publiques de Marseille concernées) et sur la **page commune de Marseille** (13055).
7. Une section de la page Méthode.

## Non-objectifs

- Paris et Lyon (aucun jeu équivalent école par école ; le jeu parisien des travaux avec budgets est une autre étape).
- Le « suivi du traitement des criticités » annoncé dans la description du jeu d'audit : aucune donnée publiée, seulement les pourcentages de la description (20 %, 55 %, 67 % des 843 criticités 1). On peut les citer en texte, avec leur date, sans plus.
- Relire les PDF à chaque collecte nocturne.
- Recalculer ou compléter les montants du Plan Écoles : seuls ceux publiés dans les fichiers de la carte (42 écoles) sont affichés.
- Collecter automatiquement les fichiers de la carte (protection anti-robot) : relevés manuels seulement, jusqu'à une éventuelle publication en open data.

## Anti-objectifs

- Présenter l'audit de 2019 comme l'état actuel d'une école. Chaque affichage porte la date de la visite et rappelle que des travaux ont pu être faits depuis (l'école peut figurer dans une vague du Plan Écoles : le dire à côté).
- Un classement des « pires écoles ». On montre l'état d'une école et des agrégats par arrondissement, pas de palmarès.
- Mélanger les deux formats sans le dire : ce que le second prestataire ne donne pas (urgence, coût) s'affiche comme non publié, jamais comme zéro.
- Des chiffres dont on ne peut pas retrouver le PDF d'origine.

## Approches considérées

- **A. Mécanisme générique de données figées (retenue par le porteur).** Script d'extraction lancé à la main, format pivot versionné dans le dépôt, provenance par fichier, archive en release GitHub, lecture par le pipeline comme une source sans collecte. Réutilisable pour la prochaine donnée figée.
- **B. Lecteur propre à Marseille.** Plus rapide aujourd'hui, à refaire au prochain cas ; contraire à la volonté du porteur d'avoir une approche réutilisable.
- **Écartée : extraction dans la collecte nocturne.** Traitement lourd et fragile pour des données qui ne bougent plus, cassé dès que les liens tombent.

Archive : release GitHub (décision du porteur), comme les versions des sources aujourd'hui (`pipeline/src/depot.ts`). Ni PDF dans Git, ni disque externe.

## Conception

### 1. Convention « données figées »

```
donnees-figees/
  <id>/                       ex. marseille-audit-2019
    provenance.json
    <table>.csv               une ou plusieurs tables pivot
    LISEZMOI.md               ce que c'est, comment ça a été extrait, comment relancer
```

`provenance.json` :

```json
{
  "id": "marseille-audit-2019",
  "titre": "Audit technique des écoles de Marseille (2019)",
  "producteur": "Ville de Marseille",
  "licence": "Licence ouverte 2.0",
  "pageUrl": "https://www.data.gouv.fr/datasets/marseille-audit-des-ecoles-et-suivi-traitement-des-criticites",
  "dateDonnees": "2019-12",
  "extraitLe": "2026-12-..",
  "script": "scripts/figees/marseille-audit-2019.ts",
  "release": "figee-marseille-audit-2019",
  "fichiers": [
    {
      "url": "https://documents.e-mrs.fr/…",
      "nom": "rapport_1277-Ecole élémentaire-Abeilles.pdf",
      "statut": "extrait",            // extrait | indisponible | ignore
      "sha256": "…",
      "archive": "https://github.com/<dépôt>/releases/download/figee-marseille-audit-2019/…",
      "essaiLe": "2026-12-.."
    }
  ]
}
```

- Le pipeline gagne un type de source `figee` (registre des sources, page Sources, mentions de licence) : pas de collecte, pas d'alerte de millésime, la « version » est l'empreinte du dossier. Les tables sont lues par DuckDB depuis le dépôt.
- **Archivage : tout ce qui répond** (synthèses, rapports, zip), même ce dont on ne tire rien pour l'instant, pour le sauver avant que ses liens ne meurent (≈ 1,8 Go pour les arrondissements 2 à 5). *Décision de conception, validée par le porteur.*
- Le script d'extraction est **idempotent** : il réutilise le cache local (`.cache/figees/<id>/`, déjà ignoré par Git), ne retélécharge que les fichiers absents ou indisponibles, réessaie les indisponibles, téléverse dans la release les fichiers nouvellement obtenus et réécrit les tables. Relancé sans changement côté Ville, il ne modifie rien (diff vide).
- Une table saisie à la main (Plan Écoles) suit la même convention, avec `"script": null` et une URL de page web comme source.

### 2. Tables pivot de l'audit

`sites.csv` — un bâtiment audité par ligne :
`equipement` (n° Ville), `site`, `type` (école maternelle, élémentaire, primaire, réfectoire, gymnase…), `arrondissement`, `adresse`, `lat`, `lon`, `prestataire`, `date_visite`, `categorie_erp`, `effectif`, `uai` (vide si non rattaché), `rattachement` (`auto-nom-distance`, `auto-amiante`, `manuel`, `aucun`), `verifie` (booléen, relu par un humain), `statut` (`extrait` / `indisponible`).

`postes.csv` — un bâtiment × un poste par ligne :
`equipement`, `code` (`02A`…`14B`), `famille` (`upep` / `locaux` / `equipement`), `note` (1–5, décimale pour les moyennes de locaux du second format, vide si SO), `urgence` (1–4, vide si non publiée), `montant_ht` (vide si non publié).

`constats.csv` — Qualiconsult seulement, une fiche de constat par ligne :
`equipement`, `fiche`, `code`, `localisation`, `etat`, `preconisation`, `corps_etat`, `cout_ht`.
(Les textes d'observation détaillée ne sont pas repris : trop longs, peu utiles à l'affichage ; le lien vers le PDF suffit.)

`reglementaire.csv` — Qualiconsult seulement : contrôle des rapports obligatoires (`equipement`, `code` `01A1`…, `libelle`, `note` 1–5).

Si l'inspection d'un zip du second prestataire montre des urgences et des coûts en texte, ils alimentent les mêmes colonnes ; sinon elles restent vides pour ces sites.

### 3. Extraction

- Deux lecteurs, un par format, sur la sortie `pdftotext -layout` (poppler, déjà installé sur le poste ; aucune dépendance Python, comme le reste du pipeline Bun/DuckDB).
- Tests sur des extraits texte réels mis en fixtures (Abeilles pour Qualiconsult, Belle de Mai pour le second format) : nombre de postes, notes, urgences, total des coûts (192 280 € HT pour Abeilles).
- Contrôles à l'extraction : chaque bâtiment extrait a au moins 20 postes notés ; une note hors 1–5 fait échouer le fichier (statut `indisponible` avec motif, pas de valeur inventée) ; le numéro d'équipement du nom de fichier égale celui du contenu.
- Politesse envers le serveur de la Ville : une requête à la fois, pause entre deux.
- En fin d'exécution, le script écrit la liste des fichiers indisponibles (`indisponibles.csv` : site, arrondissement, nom, URL) que le porteur joint à son signalement à la Ville.

### 4. Rattachement aux écoles

L'audit n'a pas d'UAI. Ordre de rattachement :
1. **Fichier amiante** (UAI + nom de l'école + bâtiment) : rapprochement par nom normalisé dans le même arrondissement.
2. **Annuaire de l'éducation** (UAI, nom, coordonnées) : école publique du même type (maternelle / élémentaire / primaire) à moins de 150 m et de nom proche.
3. **Manuel** : les cas restants, saisis dans `sites.csv`.

Les réfectoires, gymnases et conciergeries sont rattachés à l'école du même site quand il y en a une (même `SITE`), sinon restent sans UAI et ne comptent que dans les agrégats de la page Marseille. Chaque rattachement automatique est relu (`verifie`) avant publication ; le pipeline n'affiche sur une fiche école que les lignes `verifie = true`.

**Relecture (décision du porteur)** : le script produit une liste à valider (`a-relire.csv` : bâtiment audité, école proposée, UAI, distance, noms des deux côtés, méthode). Le porteur et Claude la relisent ensemble ; les lignes validées passent à `verifie = true` dans `sites.csv`. **La relecture conditionne la publication, pas la fusion du code** : tant qu'elle n'est pas faite, les fiches n'affichent rien de l'audit.

### 5. Amiante (source normale)

Source `marseille_dta` (CSV datasud.fr, `api: API_FICHIER`, référentiel, colonnes requises `ETAB_CODE_UAI`, `DTA_ANNEE`, `DTA_URL`). Sur la fiche école : année du diagnostic par bâtiment et lien vers la fiche récapitulative. Pas d'interprétation (la fiche dit où il y a de l'amiante, pas si c'est dangereux).

### 6. Fichiers de la carte : relevés datés

Variante de la convention figée pour une source **vivante mais non collectable** : chaque relevé est un instantané figé.

```
donnees-figees/marseille-carte-ecoles/
  provenance.json        un bloc par relevé : date, fichiers, sha256, URL d'origine, fichier joint de la release
  ecoles.csv             identifiant Ville → UAI (rattachement relu, commun à tous les relevés)
  releves/<date>/
    plan.csv             id_ville, vague, spem, type_gros_travaux, livraison, montant_spem
    travaux.csv          id_ville, periode, categories (liste séparée par « | »), montant   (une ligne par école × période)
    equipements.csv      id_ville, classes, refectoire_places, ulis, …  (base_information9)
```

- Le script lit le dossier `.cache/figees/marseille-carte-ecoles/<date>/` déposé par le porteur, vérifie que ce sont des CSV (et non la page de vérification), calcule les empreintes, téléverse les fichiers bruts dans la release `figee-marseille-carte-ecoles` et écrit le relevé. Un relevé identique au précédent (mêmes empreintes) n'est pas réécrit.
- Le site affiche le **dernier relevé**, avec sa date (« relevé le 1er décembre 2026 sur marseille.fr ») ; les relevés précédents sont gardés pour l'historique.
- **Périodes retenues : celles qu'affiche la Ville.** Le code de la fiche école de marseille.fr (lu le 2026-12-01) n'affiche que `intervention<année>` / `Montant<année>` pour 2023, 2024, 2025 et 2026, sous le titre « Travaux réalisés en <année> », avec « Non communiqué » si le montant manque, et découpe les interventions sur la virgule. On reprend exactement ces quatre années. Les colonnes de travail (`interventonete2025`, `interventiontoussaint25`, `interventionhiver25`, `Travaux fevrier 2026`, `Old_*`, `SPLIT*`, `Précision travaux 2024`) sont gardées dans le relevé brut archivé mais **ni extraites ni affichées** ; elles ne s'additionnent d'ailleurs pas à `Montant2025` (≈ 16,7 M€ contre ≈ 20,4 M€). Le montant d'une année est publié pour l'année entière : jamais réparti entre catégories. Libellé repris de la Ville : « Travaux réalisés en <année> ».
- **Montants** affichés « tels que publiés par la Ville », sans mention HT/TTC tant que la Ville ne l'a pas précisé ; `Montant trx SPEM` est affiché comme « montant indiqué par la Ville » avec la date du relevé, jamais additionné aux travaux du quotidien.
- Les textes HTML de `base_vague6.csv` ne sont pas repris (contenu éditorial) ; le lien vers la fiche de la Ville suffit. `base_securite4.csv` est archivé mais pas affiché (hors du sujet bâti et investissement).
- **Rattachement** : l'identifiant Ville se rapproche de l'UAI par les jeux « Écoles élémentaires / maternelles 2024 » de la Ville (UAI + nom + coordonnées), puis l'annuaire de l'éducation ; même relecture que pour l'audit (`a-relire.csv`, publication conditionnée). Le même `ecoles.csv` sert de pont pour l'audit (par le nom et la position).

### 7. Affichage

**Fiche école** (écoles publiques de Marseille ayant au moins une donnée), onglet « Bâtiment » (même mécanique d'onglets que les lycées, composant voisin de `BlocBatiment.astro`) :
- **Plan Écoles** (si l'école y figure) : vague, type de gros travaux, maître d'ouvrage (SPEM ou Ville), livraison, montant indiqué par la Ville, lien vers la fiche de la Ville ;
- **Travaux du quotidien** : tableau par période (2023 → 2026) avec les catégories de travaux et le montant de la période ; date du relevé ;
- **État en 2019** (audit) : bandeau « État constaté lors de l'audit de la Ville, visite du 18/11/2019 ; des travaux ont pu être faits depuis » ;
- trois cartes (Structure, Locaux, Équipement) : moyenne de la famille et postes notés 1 ou 2 en clair (« Évacuation en cas d'urgence : 1 – dégradation critique ») ;
- Qualiconsult : nombre de postes en urgence immédiate / à programmer ; coût total estimé des travaux préconisés (€ HT 2019) ; rapports réglementaires absents ;
- amiante : année du dernier diagnostic, lien ;
- liens : PDF archivé (release) et URL d'origine ; si indisponible : « rapport indisponible sur le serveur de la Ville depuis le … ».

**Page commune de Marseille**, onglet « Écoles : état et Plan Écoles » :
- **travaux du quotidien** : par période, nombre d'écoles concernées et montant total, et par arrondissement (le fichier couvre toute la ville, donc pas de problème de couverture) ; catégories de travaux les plus fréquentes ;
- **Plan Écoles** : écoles par vague et par arrondissement, type de gros travaux, montants indiqués là où publiés (avec leur nombre) ;
- couverture de l'audit : sites extraits / indisponibles, par arrondissement ;
- *(reporté, voir Découpage)* par arrondissement : part des postes notés 1 ou 2, nombre de postes en urgence immédiate (là où publié), coût estimé total (là où publié) — toujours avec le nombre de sites couverts et de chaque format. Règle du seuil (*décision de conception*) : « noté 1 ou 2 » s'applique à la note publiée ; pour les locaux du second format, qui sont des moyennes, cela veut dire moyenne ≤ 2,0 ; écrit dans la Méthode ;
- les chiffres officiels du Plan Écoles (1,5 Md€, 188 écoles…) cités et datés, à côté de ce que montrent les fichiers ;
- les chiffres de la description du jeu (843 criticités 1, taux de traitement 2020-2021) cités comme tels.

**Recette** : pour quelques écoles (dont Saint-Antoine Centre maternelle, Solidarité élémentaire, Aygalades-Oasis), comparer nos années, catégories et montants avec la fiche de marseille.fr (le porteur fournit des captures).

**Méthode** : section `#marseille` (sources, deux formats, échelle des notes, rattachement, liens morts, date des données).

## Contraintes

- Pipeline Bun/DuckDB, sans Python.
- Plafond de fichiers du site (phase Écoles) : aucun nouveau fichier par école ; les données passent dans les fiches existantes.
- Pages commune limitées aux communes avec école : Marseille est une seule commune (13055), arrondissements rattachés.
- Licence ouverte : republication des PDF autorisée avec mention de la source.

## Laissé au constructeur

- Le découpage exact des lecteurs `pdftotext` (expressions, gestion des cellules sur plusieurs lignes).
- L'inspection d'un zip du nord et la décision d'en extraire ou non urgences et coûts.
- Les libellés exacts (dans `shared/src/libelles.ts`, comme le reste).
- Le seuil de similarité des noms pour le rattachement automatique.

## Suite hors de ce travail

- Signalement des liens morts à la Ville (le porteur, avec `indisponibles.csv`).
- Relancer l'extraction quand des liens reviennent.
- Paris : jeu « Travaux engagés sur les équipements publics » (budgets, arrêté en 2023), sur le même modèle figé.
