# Observatoire citoyen de l'éducation : centres de formation d'apprentis (CFA)

Conception du 2026-12-02. Suite du lot « insertion des voies professionnelles, lycées agricoles et maisons familiales
rurales » (`2026-12-02-observatoire-insertion-voies-pro-design.md`, fusionné le 2026-12-02), dont elle reprend les
règles et les composants.

## 1. Intention

Le porteur veut que l'apprentissage soit visible sur l'observatoire. Son besoin, dit en ses mots : « par département,
des statistiques sur ce que deviennent les apprentis ». Le lecteur visé est celui qui regarde un territoire : quels CFA
existent dans ce département, et que deviennent leurs apprentis (poursuite d'études, emploi à 6 mois, valeur ajoutée).

Trouver un CFA près de chez soi (carte, commune) n'est pas le but : les adresses des CFA ne sont pas publiées sous
Licence Ouverte, et le porteur a choisi le département comme échelle.

## 2. Objectifs, non-objectifs, anti-objectifs

Objectifs :
- une fiche réduite par CFA : nom, département, bloc « Insertion des sortants » (taux, valeur ajoutée, répartition des
  sortants, cumul et source), sources de la page ;
- un onglet « Centres de formation d'apprentis » sur chaque page de département : liste des CFA avec leurs taux,
  téléchargeable en CSV ;
- le nombre de CFA sur les pages d'académie, de région et de France, avec un lien vers les listes des départements ;
- la recherche trouve un CFA par son nom ;
- les établissements qui ont déjà une fiche (maisons familiales rurales, lycées, établissements agricoles) et qui
  figurent dans Inserjeunes CFA affichent en plus les taux de leurs apprentis.

Non-objectifs (ce lot) :
- carte, adresse, page commune des CFA ;
- historique des cumuls (courbes) ;
- nombre d'apprentis par CFA (aucun jeu ouvert ne le publie) ;
- taux de contrats interrompus : la colonne existe mais est vide pour tout le cumul 2023-2024 (à reprendre si elle se
  remplit) ;
- budget régional de l'apprentissage (lot suivant prévu).

Anti-objectifs (ce qui serait un échec même si ça marche) :
- une moyenne, une médiane ou un classement des taux d'insertion d'un département, d'une région ou de la France :
  Inserjeunes ne publie que des taux, sans effectifs (règle du lot précédent, inchangée) ;
- une commune ou une adresse inventée ou devinée pour un CFA ;
- des CFA comptés dans les synthèses du second degré, les totaux d'élèves, la part du privé, les moyennes, le budget
  par élève, les voisins ou les nuages ;
- un CFA présenté comme public ou privé sous contrat sans que la source le dise.

## 3. Contraintes

- Règles du projet : une valeur absente reste null, jamais 0 ; toute moyenne est Σ/Σ (ici aucune) ; chaque chiffre
  porte sa source et son millésime ; textes en français exact avec accents ; Licence Ouverte seulement (l'export ONISEP
  Idéo, sous ODbL, reste écarté comme au lot précédent).
- Même cadre technique que le lot précédent : source déclarée dans `pipeline/src/sources.ts`, étape SQL DuckDB,
  fixtures CSV dans `tests/fixtures/<sourceId>.csv`, site Astro statique.

## 4. Sources (vérifiées le 2026-12-02)

- **Inserjeunes CFA** (`fr-en-inserjeunes-cfa`, data.education.gouv.fr, Licence Ouverte 2.0), 11 314 lignes, une par
  UAI et par cumul, de « cumul 2018-2019 » à « cumul 2023-2024 ». Colonnes : `annee`, `uai`, `libelle`, `region`
  (texte en capitales), `part_en_poursuite_d_etudes`, `part_en_emploi_6_mois_apres_la_sortie`,
  `part_des_autres_situations`, `taux_contrats_interrompus` (texte), `taux_poursuite_etudes`, `taux_emploi_6_mois`,
  `taux_emploi_6_mois_attendu`, `va_emploi_6_mois`, `taux_emploi_12_mois`, `taux_emploi_18_mois`,
  `taux_emploi_24_mois`. Pas de colonne `dont_apprentis_eple` : toutes les lignes portent sur des apprentis.
  - Cumul 2023-2024 : 2 758 UAI ; 1 973 ont un taux d'emploi à 6 mois et une valeur ajoutée ; 2 193 ont la
    répartition des sortants ; `taux_contrats_interrompus` vide partout.
  - Rupture au cumul 2022-2023 (emploi public ajouté), comme les autres jeux Inserjeunes.
  - Pas de commune ni d'adresse, ni de statut public / privé.
- **Recoupement avec nos référentiels** (cumul 2023-2024) :
  - 2 306 UAI absentes de l'Annuaire de l'éducation et de RefEA ;
  - 292 maisons familiales rurales et 12 IREO, qui ont déjà une fiche (famille `mfr`) ;
  - environ 140 UAI de RefEA d'autres natures (« CFA » 95, « CFPC » 17, « CFA privé » 10, « CFP » 6, « FC Autres » 4,
    « FPA » 3, « UAI atypique » 2, « Chambre d'Agriculture » 1, « Sans objet » 1), donc avec adresse et commune ;
  - 9 UAI de l'Annuaire (lycées), qui ont déjà une fiche.
  - Les taux d'Inserjeunes CFA ne sont pas ceux d'Inserjeunes lycée pro / agricole pour la même UAI (1 égalité sur 102
    paires comparables) : ce sont ceux des seuls apprentis.
- **Département depuis l'UAI** : les trois premiers caractères de l'UAI donnent le département (« 001 » → « 01 »,
  « 620 » → « 2A », « 720 » → « 2B », « 971 » à « 974 » tels quels). Vérifié sur l'Annuaire. Le cumul 2023-2024 couvre
  100 départements, aucun dans le Pacifique.
- Écartées : liste publique des organismes de formation (pas d'UAI), liste Dares des CFA (arrêtée en 2018-2019),
  ONISEP Idéo (ODbL), jeux régionaux (une seule région).

## 5. Approches envisagées

- **A. Une fiche réduite par CFA et une liste par département** (retenue par le porteur) : même modèle que les maisons
  familiales rurales ; un CFA peut être cherché, cité, partagé.
- B. Une liste par département, sans fiche : plus léger, mais ni lien, ni recherche, ni citation.
- C. Comme A, avec l'historique des cumuls : plus riche, mais la rupture de 2022-2023 doit être signalée sur chaque
  courbe ; gardé pour plus tard.

## 6. Ce qui est décidé

### 6.1 Collecte

- Nouvelle source `inserjeunes_cfa` (producteur MEN-DEPP, titre « Insertion des apprentis par centre de formation
  d'apprentis (Inserjeunes) »), collectée comme `inserjeunes_pro`, avec le même traitement du millésime (année de
  début du cumul, libellé « cumul AAAA-AAAA » via `estCumul`, qui couvre déjà les ids `inserjeunes_*`).
- Colonnes requises : `annee`, `uai`, `libelle`, `region`, et les colonnes de taux et de parts lues par l'étape
  d'insertion.

### 6.2 Établissements : famille `cfa`

- Nouvelle famille `cfa`, hors `FAMILLES_SECOND_DEGRE` et hors écoles, comme `mfr` (helper `estCfa`). Libellé
  « Centre de formation d'apprentis », pluriel « Centres de formation d'apprentis ».
- Une fiche `cfa` est créée pour chaque UAI du **dernier cumul** d'Inserjeunes CFA qui n'a pas déjà de fiche
  (Annuaire, ou RefEA via la famille `mfr`). Une UAI qui a déjà une fiche garde sa famille et sa fiche.
- **Identité** :
  - UAI présente dans RefEA (autres natures, voir §4) : nom, adresse, commune, coordonnées et tutelle « agriculture »
    de RefEA, comme une MFR ; réseau et publics non affichés (propres aux MFR).
  - Sinon : nom = `libelle` d'Inserjeunes ; département et académie déduits de l'UAI ; commune, code commune, adresse,
    coordonnées absents (null). Aucune commune devinée.
  - Secteur et contrat : non publiés par la source → absents, affichés « non renseigné » là où une fiche du second
    degré afficherait le secteur. Tutelle : « agriculture » si RefEA, sinon non renseignée (aucune valeur inventée).
    Le builder rend `secteur`, `tutelle`, `commune`, `codeCommune`, `adresse`, `codePostal` optionnels ou nullables
    pour la famille `cfa` de la façon la moins intrusive pour les autres familles.
- **Disparition** : un CFA absent du dernier cumul suit le mécanisme des pages conservées du registre, avec la mention
  « n'apparaît plus dans Inserjeunes » (équivalent de la mention RefEA des MFR).
- **Exclusions** (comme `mfr`) : aucun indicateur, hors synthèses par famille, totaux d'élèves, part du privé,
  moyennes, budget par élève, moyens, voisins, nuages, cartes ; n'ouvre pas de page commune.

### 6.3 Insertion

- `inserjeunes_cfa` alimente la même table d'insertion que les autres jeux, avec un seul public : apprentis.
- Sur toute fiche dont l'UAI figure dans Inserjeunes CFA (fiche `cfa`, MFR, lycée, établissement agricole), le bloc
  « Insertion des sortants » montre une section « Inserjeunes (apprentissage), cumul AAAA-AAAA », en plus des sections
  existantes. Mêmes colonnes, même répartition des sortants, mêmes notes et lien « Comment lire ces taux ».
- Même règle de cumul que le lot précédent : dernier cumul de la source ; une UAI absente de ce cumul est « non
  publiée pour ce cumul ».

### 6.4 Fiche d'un CFA

- Composant réduit sur le modèle de `FicheMfr` : en-tête (nom, badge « Centre de formation d'apprentis », département,
  commune et adresse seulement si RefEA), bloc Insertion, sources. Pas d'onglets, pas de fiche A4, pas d'Alentours,
  pas de carte (sauf coordonnées RefEA si le composant MFR l'affiche déjà).
- Fil d'Ariane : France › région › académie › département (› commune seulement si elle a une page).
- Meta description sans secteur inventé.

### 6.5 Pages de territoire

- Département : onglet « Centres de formation d'apprentis » (après « Maisons familiales rurales »), liste triée par
  nom, colonnes Établissement, Poursuite d'études, Emploi à 6 mois, VA emploi, avec la note de cumul toujours
  affichée (`noteCumuls`). CSV du département avec les mêmes colonnes.
- Académie, région, France : panneau de compte « N centres de formation d'apprentis » avec lien vers les listes des
  départements (comme le panneau des MFR).
- Aucune moyenne, médiane, ni classement ; aucune couleur sur les taux.
- Les MFR et lycées présents dans Inserjeunes CFA restent dans leur onglet ; ils ne sont pas répétés dans l'onglet CFA.

### 6.6 Recherche, méthode, sources

- Recherche : famille `cfa` dans `site/public/js/recherche.js` ; un CFA sans commune affiche son département.
- Page Méthode : périmètre (les CFA viennent d'Inserjeunes CFA ; département déduit de l'UAI ; pas d'adresse publiée
  sous Licence Ouverte) et section `#insertion` complétée (jeu `fr-en-inserjeunes-cfa`, taux des seuls apprentis).
- La page Sources liste la nouvelle source (générée depuis `sources.json`).

## 7. Vérifications

- Tests : décodage UAI → département (dont 620 → 2A, 720 → 2B, 974) ; fiche `cfa` sans commune ; CFA RefEA avec
  commune ; UAI déjà dans l'Annuaire ou MFR non dupliquée et enrichie d'une section apprentissage ; exclusions des
  calculs (même forme que `tests/mfr-exclusions.test.ts`) ; onglet et CSV du département ; compte région ; recherche.
- Build réel : nombre de fiches `cfa` (attendu de l'ordre de 2 400 à 2 450) ; poids des pages de département les plus
  chargées (Paris : environ 190 CFA ; La Réunion : environ 140) ; aucune page commune créée par un CFA ; contrôle
  navigateur d'une fiche CFA sans commune, d'une fiche CFA RefEA, d'une MFR enrichie, de l'onglet du département 75 à
  375 px.

## 8. Laissé au builder

- Représentation exacte des champs absents dans les types (`Identite`), en limitant l'impact sur les autres familles.
- Ordre des sections dans le bloc Insertion quand une fiche en a trois.
- Plafonds de poids des pages de département à relever si besoin, mesurés et justifiés.

## 9. Idées gardées pour plus tard

- Historique des cumuls sur les fiches (avec la rupture de 2022-2023).
- Taux de contrats interrompus, si la colonne se remplit.
- Effectifs d'apprentis par département (`fr-en-cap_specialite_sexe_statut_departement`, CAP seulement) ou par région.
- Budget régional de l'apprentissage et de la formation professionnelle (lot suivant).
