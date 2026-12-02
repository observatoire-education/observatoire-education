# Observatoire citoyen de l'éducation : insertion des voies professionnelles, lycées agricoles et maisons familiales rurales

Date : 2026-12-02. Statut : à valider par le porteur.
Complète : `2026-11-23-observatoire-citoyen-education-design.md` (la spec), `2026-11-24-observatoire-phase2-territoires-design.md` (territoires), `2026-11-24-observatoire-phase4-reussite-design.md` (onglet « Résultats »). En cas de conflit sur ce périmètre, ce document l'emporte.

## 1. Intention

Le porteur juge important que l'observatoire couvre aussi les voies professionnelles et l'apprentissage, et pas seulement le général. Aujourd'hui :

- Les lycées professionnels de l'Éducation nationale ont des effectifs, un IPS, les résultats au bac pro et des moyens. On ne sait pas en revanche **ce que deviennent leurs élèves** après le diplôme.
- Les **lycées agricoles** (ministère de l'Agriculture) ont une fiche, mais elle est vide : aucune source actuelle ne les couvre. Elle les présente comme « Lycée polyvalent » sans dire « agricole ».
- Les **maisons familiales rurales (MFR)**, qui forment beaucoup par alternance, n'ont **pas de fiche** : l'Annuaire de l'éducation ne les recense pas.

Ce lot ajoute l'**insertion** des sortants (Inserjeunes) sur les fiches et dans les listes territoriales. Il dit « agricole » là où c'est le cas. Il crée des **fiches réduites** pour les MFR à partir du répertoire du ministère de l'Agriculture (RefEA). C'est aussi la première donnée de l'observatoire sur les **apprentis** : Inserjeunes distingue, dans un même lycée, les sortants scolaires et les sortants apprentis.

Décisions du porteur, le 2026-12-01 et le 2026-12-02 :
- Faire ce lot (pistes « Inserjeunes lycées pro » et « Inserjeunes lycées agricoles ») avant le budget de la formation professionnelle et les CFA.
- Créer des fiches réduites pour les MFR (option B, plutôt que de les laisser de côté).
- Sur les territoires : **liste seule**, sans chiffre global (option A).
- Faire entrer les MFR dans la table commune des établissements, comme une nouvelle famille (approche 1, section 5).

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Sur la fiche de chaque établissement présent dans Inserjeunes (lycée pro, lycée polyvalent, lycée agricole, MFR, et toute autre fiche dont l'UAI y figure) : un bloc **« Insertion »** pour le dernier cumul publié, qui montre :
  - le taux de poursuite d'études ;
  - le taux d'emploi à 6 mois ;
  - le taux d'emploi à 12, 18 et 24 mois quand ils sont publiés ;
  - la valeur ajoutée de l'emploi à 6 mois ;
  - la répartition des sortants (poursuite / emploi à 6 mois / autres situations) ;
  - la ligne **scolaires / apprentis** quand elle est publiée.
- Les fiches des lycées agricoles et des MFR disent « agricole » et la tutelle (« ministère de l'Agriculture »).
- Environ 365 fiches réduites de MFR et d'IREO, présentes partout où les fiches le sont : la recherche, le fil d'Ariane, les listes de la commune et du département, le plan du site et la carte.
- Sur les pages département et commune : les colonnes d'insertion dans les listes de lycées, et une liste à part pour les MFR. Pas de moyenne.
- Archiver les trois sources comme les autres (journal, manifest, corrections de millésime).

**Non-objectifs**
- Pas de CFA. Ils feront un lot suivant, avec le Référentiel de l'apprentissage et la même mécanique de famille.
- Pas de budget « formation professionnelle et apprentissage » des régions. C'est un lot suivant.
- Pas de détail par diplôme (jeux « formation-fine » et « examen »). C'est une idée gardée (section 9).
- Pas de courbe d'évolution. Les cumuls précédents sont archivés, mais la rupture de 2022-2023 (section 4) rend la courbe trompeuse.
- Pas d'ajout dans la fiche A4 ni dans la synthèse. *Appel du concepteur, révisable : rester dans l'esprit des lots précédents.*
- Pas de moyenne d'insertion, ni par territoire, ni par famille, ni pondérée, ni médiane.
- Pas de données de RefEA autres que l'identité (nom, adresse, commune, coordonnées, tutelle, affiliation, publics accueillis, internat). Les téléphones, courriels et réseaux sociaux ne sont pas repris.

**Anti-objectifs**
- **Un palmarès de l'insertion.** Pas de rang, pas de couleur sur les taux, pas de mot comme « bon » ou « mauvais ». La liste est triable, comme les autres, mais triée par nom par défaut.
- **Une moyenne inventée.** Inserjeunes ne publie pas d'effectifs. Toute moyenne serait une moyenne de taux, ce qui va contre la règle Σ / Σ du site. On n'en calcule aucune, même « à titre indicatif ».
- **Mélanger les séries.** Les séries Éducation nationale et Agriculture viennent de deux jeux, avec des cumuls différents. Le cumul affiché est celui de la source de l'établissement, nommé à côté du chiffre.
- **Des fiches MFR qui ont l'air vides.** Une fiche réduite ne montre pas d'onglets « non disponible » pour l'IPS, les effectifs ou les enseignants. Elle dit, une fois, ce qui n'est pas publié pour ces établissements.

## 3. Contraintes

- Chaque chiffre porte sa source, son millésime (ici le cumul) et un lien vers la donnée brute archivée.
- Une valeur absente reste absente : jamais un zéro.
- Les familles d'établissement sont typées (`FamilleSecondDegre` dans `shared/src/types.ts`) et plusieurs calculs filtrent par famille. Les compteurs de l'accueil (`site/src/pages/index.astro`), les moyennes d'indicateurs (`pipeline/src/indicateurs.ts`), le budget par élève et les moyens ne doivent pas changer à cause des MFR.
- Le nom du jeu RefEA change chaque année scolaire (`refea-liste-des-etablissements-proposant-des-formations-agricoles-2026-2027`). Le mécanisme existe déjà pour les balances comptables : dictionnaire des jeux connus, puis découverte au catalogue.
- RefEA est hébergé sur un autre portail Opendatasoft : `https://enseignement-agricole.opendatasoft.com`. Il faut une constante d'API de plus, comme `API_ECO` et `API_IDF`.
- Licences : Licence Ouverte pour les trois jeux. L'export ONISEP (ODbL) n'est pas utilisé.

## 4. Sources (vérifiées le 2026-12-01 et le 2026-12-02)

| Id proposé | Jeu | Portail | Volume |
|---|---|---|---|
| `inserjeunes_pro` | `fr-en-inserjeunes-lycee_pro` | data.education.gouv.fr | 6 cumuls (2018-2019 à 2023-2024), environ 2 950 UAI par cumul, 5 796 lignes au dernier |
| `inserjeunes_agri` | `fr-en-inserjeunes-lycee_pro_agri` | data.education.gouv.fr | 2 cumuls (2022-2023, 2023-2024), environ 800 UAI |
| `refea` | `refea-liste-des-etablissements-proposant-des-formations-agricoles-<année>` | enseignement-agricole.opendatasoft.com | 2 843 lignes, dont 1 403 avec un UAI Éducation nationale |

**Colonnes Inserjeunes** (les deux jeux) : `annee` (texte « cumul 2023-2024 »), `uai`, `libelle`, `region`, `dont_apprentis_eple`, `part_en_poursuite_d_etudes`, `part_en_emploi_6_mois_apres_la_sortie`, `part_des_autres_situations`, `taux_poursuite_etudes`, `taux_emploi_6_mois`, `taux_emploi_6_mois_attendu`, `va_emploi_6_mois`, `taux_emploi_12_mois`, `taux_emploi_18_mois`, `taux_emploi_24_mois`.

**Ce qui a été vérifié** :
- `dont_apprentis_eple` découpe un établissement en lignes :
  - jeu pro : « ensemble » (17 860 lignes sur six cumuls), « dont élèves en voie pro sco » (6 542) et « dont apprentis » (6 542) ;
  - jeu agricole : presque toujours « ensemble » seul (1 601 lignes), seulement 8 lignes « dont apprentis », et des variantes de libellé (« dont élèves en voie pro sco agri »).
  - Un libellé inconnu doit faire échouer la normalisation.
- Le taux d'emploi à 6 mois et la valeur ajoutée sont publiés pour environ 77 % des lignes. Ailleurs, ils sont nuls (secret statistique ou trop peu de sortants).
- `taux_emploi_24_mois` est vide pour tout le dernier cumul (2023-2024) : le recul manque.
- **Rupture** au cumul 2022-2023 (emploi public ajouté au champ de l'emploi), d'après la documentation du jeu. Cela n'affecte pas l'affichage du dernier cumul seul.
- Les taux d'un établissement **mélangent CAP, bac pro, mentions complémentaires, BP et BTS**.
- Appariement : presque toutes les UAI du jeu pro ont une fiche. Pour le jeu agricole, 448 UAI ont une fiche, et 341 sont dans RefEA sans être dans l'Annuaire.
- Il reste 13 UAI agricoles d'Inserjeunes sans fiche et absentes de RefEA, comme 0011361Z, une MFR fermée en 2022. Elles sont comptées comme ignorées, comme pour les résultats (`resultats_ignores`).
- RefEA, UAI Éducation nationale absentes de l'Annuaire, par nature :
  - MFREO : 352, dont 318 dans Inserjeunes ;
  - IREO : 13, dont 12 dans Inserjeunes ;
  - LEAP : 2 ;
  - le reste n'est pas un établissement d'enseignement scolaire (CFA, CFPPA, CFPC, DRAF, enseignement supérieur, centres médico-éducatifs…).
- RefEA : `uai_fin_validite` vide pour toutes ces lignes. `uai_code_commune` est le code INSEE. `coordonnees_geo_` donne le point. `uai_eleve`, `uai_apprenti` et `uai_adulte` valent « Oui » ou « Non ». `uaiprive_orgaffiliation` vaut UNMFREO, CNEAP ou UNREP. `internat` est publié.

## 5. Approches envisagées

- **1. Les MFR entrent dans la table commune `etablissements` comme une nouvelle famille `mfr` (retenue par le porteur, le 2026-12-02).** RefEA alimente des lignes supplémentaires dans `pipeline/sql/01_normaliser.sql`. Le compilateur signale chaque endroit qui doit traiter la nouvelle famille. La recherche, le fil d'Ariane, les listes, le plan du site et la carte suivent sans branchement manuel. Risque : qu'une MFR entre dans un calcul qui ne la concerne pas. On le ferme par des tests (section 7). Cette approche prépare les CFA, qui deviendront une famille de plus.
- **2. Une table et un gabarit à part pour les MFR.** Le cœur n'est pas touché, mais la recherche, les listes, l'Ariane et la carte sont à brancher à la main. Écartée : double maintenance, et une troisième table pour les CFA.
- **3. Pas de fiche, seulement des lignes dans les listes territoriales.** Écartée : contraire à la décision des fiches réduites.

## 6. Ce qui est décidé

### 6.1 Collecte

- `inserjeunes_pro` et `inserjeunes_agri` passent par `source()` (producteur MEN-DEPP). Le millésime est `{ colonne: "annee", cles: ["uai", "dont_apprentis_eple"] }`, et les `colonnesRequises` reprennent les colonnes de la section 4.
- `refea` : producteur « Ministère de l'Agriculture (DGER) ». C'est un **référentiel** : on prend le jeu de l'année scolaire la plus récente et on le collecte chaque nuit, comme l'Annuaire.
  - Les jeux connus sont tenus dans un dictionnaire, comme `EXERCICES_BUDGET`. L'année suivante est découverte au catalogue du portail agricole.
  - Le téléchargement filtre sur `uai_code_educnationale is not null`.
  - Les colonnes de contact ne sont pas téléchargées.
- Le portail agricole n'a pas été testé depuis GitHub Actions. Si le serveur est injoignable depuis la CI, on met `collecteLocale: true`, comme pour les sources déjà concernées.

### 6.2 Établissements : tutelle et famille `mfr`

- Nouvelle colonne `tutelle` dans `etablissements`, qui vaut `education` ou `agriculture`. `agriculture` s'applique :
  - quand la nature de l'Annuaire est `LYCEE ENS GENERAL TECHNO PROF AGRICOLE` ;
  - ou quand le contrat est `SOUS CONTRAT ETABLISSEMENT AGRICOLE` ;
  - ou quand l'établissement vient de RefEA.
  - La famille des lycées agricoles de l'Annuaire ne change pas : un LEGTPA reste `lpo`.
- Nouvelle famille `mfr` (« Maison familiale rurale », pluriel « Maisons familiales rurales ») :
  - **périmètre** : les lignes RefEA de nature `MFREO` ou `IREO`, dont l'UAI Éducation nationale est absente de l'Annuaire, sans date de fin de validité, en France hors collectivités du Pacifique. Cela donne environ 365 établissements.
  - Les deux LEAP absents de l'Annuaire restent hors périmètre pour ce lot. *Appel du concepteur : deux lignes ne justifient pas une famille de plus.*
  - **secteur** : `prive_sous_contrat`, contrat « sous contrat (Agriculture) ». Les MFR sont associées à l'État par contrat avec le ministère de l'Agriculture.
  - **Champs** : nom (`uai_libelle_communication`, à défaut `uai_libelle_administratif`), adresse géographique, code postal, commune et département déduits du code INSEE par le COG (comme ailleurs), académie déduite du département, latitude et longitude. Les champs propres à l'Éducation nationale (EP, SEGPA, ULIS, PIAL, circonscription, RPI) restent nuls. Internat d'après RefEA.
  - **Publics accueillis** (élèves, apprentis, adultes) et **réseau** (UNMFREO) : gardés dans une petite table à part, affichés sur la fiche.
  - Une UAI qui figure à la fois dans l'Annuaire et dans RefEA garde la ligne de l'Annuaire. RefEA ne sert qu'à la tutelle.
- La famille `mfr` est exclue explicitement :
  - des synthèses par famille des territoires, sauf le compte (section 6.5) ;
  - des totaux du privé sous contrat ;
  - des compteurs de l'accueil ;
  - des moyennes d'indicateurs ;
  - des dénominateurs du budget par élève ;
  - des moyennes des moyens ;
  - des voisins et des nuages.
  - Ces calculs filtrent déjà par famille, mais chaque exclusion est écrite et testée, pour ne pas dépendre d'un oubli.

### 6.3 Insertion

- Table `insertion` : `uai`, `source` (`inserjeunes_pro` ou `inserjeunes_agri`), `cumul` (texte du cumul et année de fin), `public` (`ensemble`, `scolaires` ou `apprentis`), puis les dix taux et parts (nuls si absents).
- Seules les UAI qui ont une fiche entrent. Les autres sont comptées dans `insertion_ignores`.
- Une même UAI peut figurer dans les deux jeux : cela n'a pas été observé, mais il faut le vérifier au build. Dans ce cas, la fiche montre les deux blocs, chacun avec sa source. *Appel du concepteur.*
- **Cumul affiché** : le dernier cumul **de la source**, comme pour les résultats. Une UAI absente du dernier cumul est « non publiée pour ce cumul », même si elle figure dans un cumul plus ancien.

### 6.4 Fiche d'établissement

- **Bloc « Insertion des sortants »** dans l'onglet « Résultats », après les résultats aux examens :
  - en tête, le cumul et la source (« Inserjeunes, cumul 2023-2024, ministère de l'Éducation nationale / de l'Agriculture ») ;
  - un tableau dont les lignes sont *Ensemble* et, si elles sont publiées, *Élèves (voie scolaire)* et *Apprentis* ;
  - et dont les colonnes sont : poursuite d'études, emploi à 6 mois, valeur ajoutée, emploi à 12, 18 et 24 mois.
  - Les colonnes à 12, 18 et 24 mois ne s'affichent que si au moins une valeur est publiée.
- La **valeur ajoutée** s'affiche signée, telle que publiée, comme celle du bac, accompagnée d'une phrase : écart entre le taux d'emploi observé et le taux attendu compte tenu du profil des sortants et du territoire.
- **Note fixe sous le bloc** : les taux portent sur tous les sortants de l'établissement, du CAP au BTS. Ils couvrent les sortants de deux années, d'où le mot « cumul ». Ils ne se comparent pas d'un établissement à l'autre sans tenir compte des formations proposées.
- **Lycées agricoles** (`tutelle = agriculture`, de famille Annuaire) :
  - l'en-tête dit « Lycée agricole public » ou « Lycée agricole privé sous contrat » au lieu de « Lycée polyvalent » ou « Lycée professionnel » ;
  - la famille, qui sert aux comparaisons, ne change pas ;
  - une phrase unique, en tête des onglets, explique que les effectifs, l'IPS, les enseignants et les moyens ne sont pas publiés pour l'enseignement agricole.
- **Fiche réduite MFR** :
  - en-tête : nom, « Maison familiale rurale, privé sous contrat (Agriculture) », UAI, adresse, carte, réseau, publics accueillis (« élèves, apprentis ») ;
  - **pas d'onglets**, mais trois sections : Insertion, Alentours (si la mécanique existante le permet sans écrire de code propre aux MFR) et Sources ;
  - la phrase sur ce qui n'est pas publié ;
  - les boutons « Signaler une erreur » et « Copier le lien » comme partout. Pas de fiche A4.

```
Maison familiale rurale de Montluel
Maison familiale rurale · privé sous contrat (Agriculture) · UAI 0011170S
Réseau UNMFREO · accueille : élèves, apprentis · internat
<adresse> · carte

Insertion des sortants · Inserjeunes, cumul 2023-2024 (ministère de l'Agriculture)
                Poursuite   Emploi 6 mois   Valeur ajoutée
  Ensemble        41 %         58 %             +4

Effectifs, origine sociale et encadrement ne sont pas publiés pour l'enseignement agricole.
```

### 6.5 Pages de territoire

- Listes `lp` et `lpo` du département et de la commune : trois colonnes de plus, triables, sans chiffre global :
  - Poursuite d'études ;
  - Emploi à 6 mois ;
  - VA emploi.
  - L'en-tête de colonne porte le cumul.
  - Le chiffre retenu est celui de la ligne « ensemble » du dernier cumul de la source de l'établissement. Si les lycées d'une même liste n'ont pas tous le même cumul (Éducation nationale et Agriculture), une note le dit, comme `noteSessions` pour les résultats.
- **Nouvelle liste `mfr`** sur les pages département et commune, avec les colonnes : établissement, commune, publics accueillis, poursuite, emploi à 6 mois, VA emploi. Les colonnes Élèves, IPS, Réussite, etc., qui n'ont pas de sens ici, ne sont pas affichées.
- Les fichiers CSV `etablissements.csv` du département et de la commune prennent les mêmes colonnes.
- Les colonnes d'insertion apparaissent dans **toute liste de famille** (`legt`, `lpo`, `lp`, `erea`, `mfr`) où au moins un établissement a une valeur publiée. Exemple : un LEGT avec des BTS. Sinon, elles sont masquées. Le CSV les porte toujours. *Appel du concepteur.*
- Pas de bloc d'insertion sur les pages académie, région et France, qui ne listent pas d'établissements.
- **Synthèses par famille** (`familles()` dans `pipeline/src/territoires.ts`, à tous les niveaux) : la famille `mfr` n'a **pas** de bloc de synthèse (pas d'IPS, d'élèves, de distribution ni de moyennes). Elle n'apparaît que par **un compte**, sur les pages département, académie, région et France, par exemple « 12 maisons familiales rurales », avec un lien vers les listes des départements. Elle n'entre pas dans les totaux du privé sous contrat. *Appel du concepteur, révisable : c'est la traduction territoriale de « pas de fiche qui a l'air vide » et de « liste seule ».*

### 6.6 Méthode et sources

- Page Méthode, nouvelle section « Insertion des sortants » : définition des taux, du cumul et de la valeur ajoutée, mélange des diplômes, rupture de 2022-2023, absence de moyenne et pourquoi.
- Page Méthode, périmètre : ajouter les MFR et IREO (d'après RefEA) et la tutelle « Agriculture ». Le texte sur les sections et les lycées agricoles est à mettre à jour.
- Page Sources : les trois jeux, avec producteur et licence.

## 7. Vérifications

- **Tests de normalisation** : un libellé `dont_apprentis_eple` inconnu fait échouer, une valeur absente reste nulle, une UAI sans fiche est comptée comme ignorée.
- **Test de non-régression des familles** : les compteurs de l'accueil, les moyennes d'indicateurs par territoire, les dénominateurs du budget et les moyennes des moyens sont **identiques** avant et après l'ajout des MFR, sur les données en cache.
- **Test de construction** : une MFR a une page, apparaît dans `recherche.json`, dans le plan du site et dans la liste de sa commune et de son département. Sa page n'a ni onglet IPS ni onglet Enseignants.
- **Contrôle au build** (avertissement, sans échec) : nombre d'UAI agricoles d'Inserjeunes sans fiche.
  - On en attend **environ 24** (vérifié le 2026-12-02). 13 sont absentes de RefEA (fermées ou sans UAI active). 11 sont dans RefEA mais hors du périmètre `mfr` : 2 LEAP, 6 centres médico-éducatifs, 2 écoles du supérieur agricole et 1 CFP. Elles sont ignorées volontairement.
  - L'avertissement se déclenche au-delà de 40. Une forte hausse veut dire que le périmètre RefEA a bougé.
- Vérification dans le navigateur : une fiche de lycée pro, une de lycée agricole, une de MFR, une page département avec MFR.

## 8. Laissé au builder

- Le découpage exact des modules (`pipeline/src/insertion.ts` sur le modèle de `resultats.ts` ou de `moyens.ts`) et les noms de tables intermédiaires.
- La mise en page du bloc Insertion dans le style des blocs existants, et le libellé exact des colonnes.
- La façon de masquer les onglets pour la famille `mfr` dans `FicheSecondDegre.astro`, ou un gabarit dédié, s'il est plus simple, à condition de réutiliser l'en-tête, la carte, les sources et le signalement.
- La découverte annuelle du jeu RefEA (recherche au catalogue par préfixe du nom).

## 9. Idées gardées pour plus tard

- **CFA** : famille `cfa`, à partir du Référentiel de l'apprentissage ou de RefEA pour les CFA agricoles. Inserjeunes CFA (taux d'emploi, contrats interrompus).
- **Budget des régions** pour la formation professionnelle et l'apprentissage : la fonction est dans les balances, mais filtrée à la collecte (`FONCTIONS_BUDGET`).
- **Détail par diplôme** : jeux « formation-fine » et « examen ».
- **Évolution** de l'insertion sur six cumuls (Éducation nationale), avec la rupture de 2022-2023 marquée.
