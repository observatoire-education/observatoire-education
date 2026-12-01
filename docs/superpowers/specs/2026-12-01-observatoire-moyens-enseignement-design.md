# Observatoire citoyen de l'éducation : heures d'enseignement financées et taille des groupes

Date : 2026-12-01. Statut : à valider par le porteur.
Complète : `2026-11-23-observatoire-citoyen-education-design.md` (la spec), `2026-11-24-observatoire-phase2-territoires-design.md` (territoires) et `2026-11-24-observatoire-phase3-budget-design.md` (budget, onglet « Moyens »). En cas de conflit sur ce périmètre, ce document l'emporte.

## 1. Intention

L'onglet « Moyens » d'une fiche ne montre aujourd'hui que ce que dépense la collectivité (département ou région) par élève. Ce que finance l'État, c'est-à-dire les heures de cours, n'y apparaît pas. L'onglet « Enseignants » donne des personnes (ETP, statuts, âges), pas des heures.

La DEPP publie, pour chaque collège et lycée public ou privé sous contrat et pour chaque niveau de formation, deux indicateurs d'encadrement :

- **H/E** : heures d'enseignement hebdomadaires financées par le ministère, rapportées au nombre d'élèves. « 1,5 » veut dire 150 heures par semaine pour 100 élèves.
- **E/S** : nombre moyen d'élèves devant un enseignant (classe entière ou groupe), pondéré par les heures.

Les mettre sur la fiche, à côté du budget de la collectivité, permet de lire **les deux financements côte à côte** et de situer l'établissement par rapport à son département et à la France, niveau par niveau. L'observatoire reprend ces chiffres avec leur source ; il ne dit pas si un établissement est « bien » ou « mal » doté.

Choix de faire ce jeu en premier parmi les trois vérifiés le 2026-12-01 (éloignement, moyens, Inserjeunes) : porteur, le 2026-12-01, parce que c'est le seul qui publie numérateurs et dénominateurs, donc le seul qui respecte la règle des moyennes Σ / Σ.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Sur la fiche d'un collège, d'un lycée ou d'un EREA : H/E et E/S de la dernière rentrée publiée, **pour chaque niveau de formation de l'établissement**, avec les moyennes du département et de la France, public et privé sous contrat, calculées en Σ / Σ.
- Sur les pages département, académie, région et France : les mêmes moyennes, par niveau de formation et par secteur.
- Archiver les trois rentrées publiées (2023, 2024, 2025) et les suivantes, comme toute source.

**Non-objectifs**
- Pas d'évolution affichée : trois rentrées, c'est trop court pour une courbe. Les données sont archivées ; l'évolution est une idée gardée (section 9).
- Pas d'ajout dans la fiche imprimable A4 ni dans la synthèse de la fiche.
- Pas de H/E « tous niveaux confondus » pour un établissement (voir approche B, écartée).
- Pas de page commune : une commune compte le plus souvent un ou deux établissements par niveau, la « moyenne » y redirait la valeur de la fiche.

**Anti-objectifs**
- **Un palmarès.** Pas de rang, pas de mise en couleur des écarts, pas de mot comme « sous-doté », « sur-doté », « favorisé ». L'écart à la moyenne s'affiche comme les autres ratios de la fiche, en nombre signé, sans jugement.
- **Une comparaison trompeuse entre niveaux.** Un lycée professionnel coûte mécaniquement plus d'heures par élève qu'un lycée général ; un petit établissement aussi. Comparer un H/E de lycée pro à une moyenne de lycées généraux, ou à une moyenne tous niveaux mêlés, serait faux. Chaque niveau se compare à la moyenne du même niveau.

## 3. Contraintes

- Règle du site : chaque moyenne est Σ numérateurs / Σ dénominateurs sur les établissements du territoire, jamais une moyenne de ratios.
- Chaque chiffre porte sa source, son millésime et un lien vers la donnée brute archivée.
- Le jeu publie une ligne **par UAI et par niveau**, alors que le modèle d'indicateurs actuel (`pipeline/src/indicateurs.ts`) ne connaît qu'une mesure par UAI, avec des moyennes par famille d'établissement (`college`, `legt`, `lpo`, `lp`, `erea`).
- Les SEGPA n'ont pas d'UAI propre dans ce jeu : leur ligne porte l'UAI du collège (vérifié : 1 373 lignes SEGPA en 2025, toutes sous l'UAI d'un collège).

## 4. Sources (vérifiées le 2026-12-01)

Deux jeux DEPP, même structure, sur data.education.gouv.fr, Licence Ouverte 2.0 :

| Id proposé | Jeu | Lignes établissement 2025 |
|---|---|---|
| `moyens_public` | `fr-en-moyens_enseignants_2d_public` | 12 872 lignes, 7 815 UAI |
| `moyens_prive` | `fr-en-moyens_enseignants_2d_prive` | 4 107 lignes, 2 874 UAI |

**Colonnes** : `annee` (date), `periode_observation`, `uai`, `nom_etablissement`, `academie`, `code_departement`, `libelle_departement`, `niveau`, `numerateur_h_e_nb_heures_enseignement_hebdo_devant_eleves`, `denominateur_h_e_somme_eleves_en_division`, `h_e`, `numerateur_e_s_nb_eleves_structure_pondere_nb_heures_enseignement_structure`, `denominateur_e_s_nb_heures_enseignement_hebdo_devant_eleves`, `e_s`.

**Ce qui a été vérifié** :
- **Millésime** : `annee = 2023-01-01` est la rentrée 2023. Les élèves du niveau « Collège » égalent nos effectifs de la même rentrée pour 78 % des collèges, contre 17 % avec la rentrée d'avant ou d'après ; même résultat pour les SEGPA.
- **Rentrées publiées** : 2023, 2024, 2025.
- **Niveaux** : Collège, Segpa, Lycée général et technologique, Lycée professionnel, STS, CPGE, Prépa seconde, Établissement régional d'enseignement adapté (public seulement).
- **Lignes de total** : le jeu contient des lignes « Total Département … » et « Total Académie … » (tous niveaux confondus) dont **toutes les colonnes**, `uai` compris, portent le libellé du total. Elles sont à exclure des mesures (`niveau like 'Total%'`) et servent de contrôle.
- **Contrôle Σ / Σ** : en recalculant H/E par département à partir des lignes d'établissement, on retrouve le total publié à 0,016 près au plus, pour 100 à 103 départements sur 103 selon la rentrée ; E/S à 0,18 près. Les petits écarts viennent sans doute des lignes « ns ».
- **Valeurs** : numériques en texte ; `ns` (non significatif) pour environ 3 % des lignes (341 publiques et 118 privées sur trois rentrées). Le recalcul `h_e = num / den` ne montre aucune incohérence.
- **Rapprochement avec l'Annuaire** : 1 UAI public et 20 UAI privés absents en 2025.
- Pas de doublon `(uai, niveau, rentrée)`.

## 5. Approches envisagées

- **A. Une mesure par établissement et par niveau, moyennes par niveau (retenue).** On garde la ligne de la DEPP telle quelle. Chaque niveau d'un établissement se compare à la moyenne Σ / Σ du même niveau, dans le même secteur et le même territoire. Fidèle au jeu et seule comparaison honnête pour un lycée polyvalent ou un collège avec SEGPA. Coût : un module de calcul à part, sur le modèle de `resultats.ts`, plutôt qu'une entrée de plus dans `MESURES`.
- **B. Un H/E par établissement, tous niveaux additionnés, dans le modèle d'indicateurs existant.** Le moins de code : deux entrées dans `MESURES`, moyennes par famille. Écartée : un LPO avec STS et CPGE serait comparé à des LPO sans, et le H/E mêlerait voies générale et pro ; c'est l'anti-objectif « comparaison trompeuse ».
- **C. Afficher les seules valeurs de la DEPP, sans moyennes calculées, avec ses totaux départementaux.** Écartée : les totaux de la DEPP mêlent tous les niveaux et ne distinguent pas le secteur dans un même chiffre ; ils ne permettent pas de situer un niveau donné.

Choix de l'approche A : builder (le porteur a délégué le comment le 2026-12-01).

## 6. Ce qui est décidé

### 6.1 Collecte

- Deux sources au registre `pipeline/src/sources.ts`, avec `source()` (producteur MEN-DEPP).
- `colonnesRequises` : `annee`, `uai`, `niveau`, les quatre colonnes numérateur et dénominateur, `h_e`, `e_s`.
- `millesime` : `{ colonne: "annee", cles: ["uai", "niveau"] }`, pour la détection des corrections de millésime.

### 6.2 Normalisation

Table `moyens_enseignement` : `uai`, `secteur` (selon la source), `rentree` (année de `annee`), `niveau` (code court, ci-dessous), `heures` (numérateur H/E), `eleves` (dénominateur H/E), `eleves_ponderes` (numérateur E/S), `heures_structures` (dénominateur E/S), `h_e`, `e_s`.
- Lignes « Total… » exclues.
- `ns` → la valeur est nulle et la ligne garde un statut « non significatif » ; elle n'entre dans aucune moyenne.
- Un numérateur ou un dénominateur vide reste nul, jamais 0.
- Codes de niveau : `college`, `segpa`, `lgt`, `lp`, `sts`, `cpge`, `prepa_seconde`, `erea`. Un libellé inconnu fait échouer la normalisation : le registre doit être mis à jour, pas deviné.

### 6.3 Moyennes

Pour chaque `(niveau, secteur, territoire, rentrée)`, territoire = département, académie, région, France :
- H/E = Σ `heures` / Σ `eleves` ; E/S = Σ `eleves_ponderes` / Σ `heures_structures`.
- Seuls comptent les établissements **qui ont une fiche** (`fiches_etab`), dont la ligne n'est pas « ns » et dont le dénominateur est positif. Même règle que les indicateurs existants.
- Le nombre d'établissements de chaque moyenne est gardé (affiché en infobulle ou en note, comme ailleurs).
- **Contrôle** : pour chaque secteur, chaque rentrée et chaque département, H/E et E/S recalculés en Σ / Σ sur **toutes** les lignes d'établissement du jeu (pas seulement celles qui ont une fiche, pour retrouver le périmètre de la DEPP) sont comparés à la ligne « Total Département … ». Un écart supérieur à 0,05 pour H/E ou à 0,5 pour E/S s'affiche comme avertissement dans la sortie de `bun run data`, sans faire échouer le build.
- **Rentrée affichée** : la dernière rentrée du jeu (par secteur). Un établissement absent de cette rentrée est « non publié », même s'il figure dans une rentrée plus ancienne.

### 6.4 Fiche d'établissement

Nouvelle section en tête de l'onglet **« Moyens »**, avant le budget de la collectivité : **« Heures d'enseignement financées par l'État »**.

```
Heures d'enseignement financées par l'État                     2025-2026
                          Établ.   Dép. public  Dép. privé  France public  France privé
Collège
  Heures par élève         1,03    +0,02 (1,01) …           …              …
  Élèves par groupe        25,6    …
SEGPA
  Heures par élève         2,14    …
  Élèves par groupe        13,0    …
Source : MEN-DEPP, … ; moyennes Σ / Σ sur les établissements du même niveau
```

- Une ligne de groupe par niveau présent dans l'établissement, dans l'ordre : Collège, SEGPA, Lycée général et technologique, Lycée professionnel, Prépa seconde, STS, CPGE, EREA.
- Colonnes et rendu des écarts : **les mêmes que le tableau « Ratios et parts » de l'onglet Enseignants** (`COLONNES` de `FicheSecondDegre.astro`), avec la valeur entre parenthèses.
- Libellés : « Heures de cours par élève et par semaine » (H/E) ; « Élèves par classe ou groupe, en moyenne » (E/S). Le sigle de la DEPP (H/E, E/S) en petit, pour qui veut retrouver le jeu.
- Valeur « ns » : l'absence « non significatif » (nouveau libellé dans `shared/src/libelles.ts`).
- Établissement absent du jeu : absence « non publié », la section reste.
- Note sous le tableau, reprise de la notice de la DEPP : un petit établissement et les formations professionnelles ont mécaniquement plus d'heures par élève ; les cours en demi-groupe font baisser le nombre d'élèves par groupe sans changer le nombre d'élèves par classe.
- Différence avec « Élèves par ETP enseignant » (onglet Enseignants), en une phrase sous le tableau : l'un compte des heures de cours financées, l'autre des personnes.

### 6.5 Pages de territoire

À la fin des onglets « Collèges » et « Lycées » des pages département, académie, région et France : une section « Heures d'enseignement financées par l'État », un tableau par niveau de formation, colonnes public et privé sous contrat, lignes H/E et E/S, plus la référence France sur les pages autres que France. Rien sur les pages commune.

Niveaux de chaque onglet : Collèges ← `college`, `segpa` ; Lycées ← `lgt`, `lp`, `prepa_seconde`, `sts`, `cpge`, `erea` (l'onglet Lycées réunit déjà les EREA). Les moyennes sont par niveau de formation, pas par famille d'établissement : la moyenne `lgt` réunit les LEGT et la voie GT des LPO.

### 6.6 Page `/methode/`

Un paragraphe : définition des deux indicateurs (reprise de la DEPP), rentrée, calcul Σ / Σ par niveau, exclusion des « ns », contrôle par les totaux de la DEPP, mise en garde sur les petits établissements.

## 7. Tests

- Normalisation : lignes « Total… » exclues, `ns` → nul et statut, libellé de niveau inconnu → échec, rentrée tirée de `annee`.
- Moyennes : Σ / Σ et non moyenne de ratios, sur un jeu d'essai de trois établissements de tailles différentes ; un établissement sans fiche ne compte pas.
- Contrôle : un écart au total DEPP produit un avertissement au journal.
- HTML : un collège avec SEGPA montre deux groupes ; un LPO montre ses niveaux ; un établissement privé a ses colonnes ; « non significatif » s'affiche.
- Garde-fous de volume : la section pèse moins de 4 Ko pour un LPO à trois niveaux (environ 1,1 Ko par niveau, libellés complets répétés pour la lisibilité).

## 8. Calls du builder (à vérifier par le porteur)

- Approche A plutôt que B (section 5).
- Section dans l'onglet « Moyens » plutôt que dans « Enseignants » : le budget y est déjà ; l'onglet devient « ce que paient l'État et la collectivité ».
- Seule la dernière rentrée est affichée.
- Seuils du contrôle des totaux (0,05 et 0,5).
- Pas de page commune, pas de fiche A4.

## 9. Idées gardées pour plus tard

- Évolution sur plusieurs rentrées, quand il y en aura au moins quatre.
- Indice d'éloignement (collèges et lycées) et Inserjeunes, vérifiés le 2026-12-01 : chacun sa spec. Pièges notés : rupture de série en 2022 pour l'éloignement, rupture au cumul 2022-2023 pour Inserjeunes, et aucun effectif publié dans les deux cas (pas de moyenne Σ / Σ possible).

## 10. Laissé au builder

- Nom et emplacement du module de calcul (sur le modèle de `resultats.ts`) et format des nouveaux champs dans les fichiers de fiche et de territoire.
- Ordre d'affichage dans le tableau de territoire si une famille n'a qu'un niveau.
- Libellé exact de la note sur les petits établissements, tant qu'il reste fidèle à la notice de la DEPP.
