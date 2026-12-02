# Classes multiniveaux : part par territoire

Date : 2026-12-02. Conception validée par Ludovic le 2026-12-02.

## Intention

Un article du *Monde* (« Comment se porte l'école en France ? », novembre 2026) cite un rapport de l'IGÉSR : près de la moitié des classes de primaire sont multiniveaux, conséquence directe de la baisse démographique et des fermetures de classes. L'observatoire collecte déjà la typologie des classes de chaque école (`classes_ecoles`), mais ne l'affiche que sur la fiche école. Le but est de rendre ce constat lisible à chaque échelle, de la commune à la France, là où il parle le plus : localement.

## Ce que disent les données (vérifié le 2026-12-02)

- Jeu `fr-en-typologie-des-classes-dans-les-etablissements-du-premier-degre_v2` : **une seule rentrée, 2025**. L'ancien jeu (sans `_v2`) ne contient lui aussi que 2025. Aucune série possible aujourd'hui.
- La maternelle est un type unique `Preel` : les classes PS-MS, MS-GS, etc. sont invisibles. Une classe est multiniveaux quand son type contient un tiret (`CP-CE1`, `Preel-CP`, `CE2-CM1-CM2`…).
- France, rentrée 2025 : 189 212 classes hors `Preel`, dont 82 135 multiniveaux (**43,4 %**) ; 31 622 écoles sur 35 018 ayant des classes élémentaires en ont au moins une.
- Effet taille : 93 % des classes élémentaires sont multiniveaux dans les écoles de 1 à 3 classes élémentaires, 55 % de 4 à 6, 36 % de 7 à 10, 14 % à partir de 11.
- Départements : de 3 % (Mayotte) et 12 % (Seine-Saint-Denis) à 79 % (Lozère), médiane 55 %.

## Objectifs

- Afficher, pour la commune, le département, l'académie, la région et la France, la **part de classes élémentaires multiniveaux** de la rentrée 2025.
- Donner les éléments qui empêchent une lecture fautive : nombre d'écoles concernées, répartition selon la taille de l'école, public / privé sous contrat.
- Permettre la comparaison entre territoires voisins dans les listes des pages département, académie, région et France.

## Non-objectifs

- Pas de série dans le temps tant que le producteur ne publie qu'une rentrée. Le manifeste d'archives garde déjà chaque version publiée ; construire la série sera un travail distinct, quand une deuxième rentrée existera.
- Pas de multiniveaux en maternelle : la donnée n'existe pas.
- Pas de changement de la fiche école, qui garde son détail par type de classe.
- Pas de carte dédiée.

## Anti-objectifs

- Présenter le multiniveaux comme un jugement de qualité : l'encart reste descriptif, sans couleur d'alerte, ni « bon » ni « mauvais ».
- Laisser croire que la maternelle est incluse ou qu'il existe une évolution.

## Conception

**Calcul (pipeline).** À partir de `classes_types` (dernière rentrée), par école : classes élémentaires = toutes sauf `Preel` ; classes multiniveaux = types contenant un tiret. Agrégation Σ/Σ par territoire (commune, département, académie, région, France) et par secteur (public, privé sous contrat, ensemble), comme les autres agrégats du premier degré (`pipeline/src/territoires.ts`, type `ParSecteur`). Pour chaque territoire :
- classes élémentaires, classes multiniveaux, part ;
- écoles ayant au moins une classe élémentaire, écoles ayant au moins une classe multiniveaux ;
- part de multiniveaux par tranche de taille d'école, la taille étant le nombre de classes élémentaires de l'école : 1-3, 4-6, 7-10, 11 et plus ;
- rentrée de la donnée.

Seules les écoles qui ont une fiche entrent dans le calcul (même règle que le reste du premier degré). Les écoles sans ligne dans la typologie ne sont pas comptées, et ce nombre figure en note, sur le modèle de `sansClasses`.

**Affichage (site).** Un encart « Classes multiniveaux » dans le bloc Écoles (`BlocPremierDegre`), sur les pages commune, département, académie, région et France :
- chiffre principal : part des classes élémentaires multiniveaux, avec la part du territoire parent le plus proche pour comparaison (dernier élément de `parents` : département pour une commune, académie pour un département, etc. ; rien pour la France) ;
- « N écoles sur M ont au moins une classe multiniveaux » ;
- petite table par taille d'école (tranche, classes élémentaires, part multiniveaux) ;
- public / privé sous contrat ;
- note : « Classes élémentaires seulement : la maternelle n'est publiée que d'un bloc. Rentrée 2025, seule rentrée publiée. »

Dans les listes de sous-territoires (`ListeTerritoires` : académies de la France, départements d'une académie, etc.), une colonne « Classes multiniveaux ». La liste des communes d'un département n'est qu'une liste de liens : elle reste inchangée.

Une commune sans classe élémentaire n'affiche pas l'encart. Une tranche sans classe affiche un tiret, jamais 0 %.

**Méthode.** Une section « Classes multiniveaux » dans `methode.astro` : définition (type à tiret), exclusion de la maternelle, Σ/Σ, tranches de taille, rentrée unique.

**Exports.** La colonne de part multiniveaux s'ajoute aux CSV de sous-territoires existants (`departements.csv`, etc.).

## Approches envisagées

1. **Encart dans le bloc Écoles + colonne dans les listes** (retenue) : réutilise l'agrégation `ParSecteur` et les blocs existants ; contexte de taille d'école intégré.
2. Indicateur générique dans `indicateurs.ts` (comme `eleves_par_classe`) : moins de code, mais ne porte ni la répartition par taille ni le décompte d'écoles, indispensables pour ne pas confondre effet rural et autre chose.
3. Page ou carte nationale dédiée : plus visible, mais duplique la navigation par territoire et met en avant une donnée sans série.

## Laissé au constructeur

- Forme exacte des types partagés (`shared/src/donnees.ts`) et des libellés (`shared/src/libelles.ts`).
- Place précise de l'encart dans `BlocPremierDegre` et rendu sur mobile.
- Tests : calcul sur un petit jeu fictif (école à classe unique, `Preel-CP`, école sans élémentaire, tranches), et rendu de l'encart.
