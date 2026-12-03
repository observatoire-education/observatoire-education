# Contributions scolaires des communes : versées et reçues

Date : 2026-12-03. Conception en attente de validation.

## Intention

Sur une page commune, l'onglet « Moyens de la commune » ne montre que les dépenses pour les écoles publiques de la commune. Ce que la commune verse au compte 6558 (autres contributions obligatoires) est retiré du calcul depuis la phase Écoles, sans être affiché nulle part. Pourtant ce compte porte deux dépenses qui intéressent les habitants :

- le **forfait communal** des écoles privées sous contrat (art. L442-5 du Code de l'éducation) ;
- les **frais de scolarité** versés à d'autres communes pour des enfants de la ville scolarisés ailleurs (art. L212-8), y compris, sous conditions, dans le privé d'une autre commune (art. L442-5-1).

Le porteur veut que ce montant réapparaisse, au total, avec une mention claire de ce qu'il mêle. Il veut aussi savoir ce que la commune **reçoit** d'autres communes. Quand la commune ne publie pas ces sommes dans ses fonctions de l'enseignement, la page doit le dire et inviter le lecteur à en demander le détail à sa mairie.

## Ce que disent les données (vérifié le 2026-12-03, exercice 2025)

- **Le compte 6558 des communes, par fonction.**
  - Fonctions des écoles (211, 212, 213 et variantes) : 1 196 communes, 271 M€.
  - Services communs de l'enseignement (20, 201) : 295 communes, 41 M€.
  - Administration générale (020) : 755 communes, 22 M€.
  - Autres fonctions : 916 communes, 60 M€.
- **Croisement avec les écoles privées sous contrat de la commune** (élèves à la rentrée 2024, commune de l'Annuaire).
  - Écoles : 81 % des communes ont une école privée ; montant médian de 575 € par élève du privé.
  - Services communs (20, 201) : 78 % ont une école privée ; médiane de 415 €. Seulement 0,6 M€ dans des communes sans école privée.
  - Administration générale (020) : 49 % ont une école privée ; médiane de 51 €. Environ 90 communes, pour 12 M€, ont un profil de forfait (300 à 1 500 € par élève du privé) ; le reste correspond à d'autres contributions.
- **Thouars (79329).** Rien au 6558 dans les fonctions 20, 201 ou 21x de 2023 à 2025, mais 231 796 € en fonction 020 en 2025, soit environ 850 € par élève de son école privée (273 élèves).
- **Paris (75056, catégorie `PARIS`, hors des chiffres ci-dessus).** 33,9 M€ au 6558 en fonction `93213` en 2025, soit le forfait des écoles privées sous contrat (voir « Points tranchés »).
- **Recettes reçues des communes** (74741 communes membres du GFP, 74748 autres communes) : environ 22 M€ dans les fonctions des écoles (environ 1 000 communes), 4,6 M€ en 20 et 201, 14 M€ en 020.
- **Aucune source ouverte ne sépare le forfait du privé des frais de scolarité.**
  - Il n'existe pas de base nationale des actes budgétaires : data.gouv la classe « non disponible ».
  - Dans le XML d'Autun (CA 2024), l'annexe des concours aux tiers ne liste que les comptes 6574, 6573, 204 et 2324, jamais le 6558.
  - Dans le PDF d'Angers (CA 2023), l'annexe ne liste que les subventions facultatives aux associations des écoles privées (OGEC) en 6574, et pas le forfait (2,9 M€ au 6558).
  - Les délibérations qui fixent le forfait existent, mais seulement au cas par cas.

## Objectifs

- Sur la page commune, onglet « Moyens de la commune » : le **total versé au compte 6558** et le **total reçu d'autres communes** (74741 et 74748), dans les fonctions de l'enseignement du premier degré (21x) et des services communs de l'enseignement (20, 201). Exercices 2020 à 2025, en euros.
- Une mention qui dit, sans ambiguïté, ce que mêle chaque montant.
- Quand la commune n'a rien à ces comptes dans ces fonctions, une phrase qui l'explique et renvoie vers la mairie.

## Non-objectifs

- **Pas de montant par élève**, ni de moyenne France, ni d'écart. Aucun dénominateur n'est juste : la somme mêle des élèves du privé de la commune et des élèves scolarisés dans d'autres communes, et le nombre d'enfants résidents n'est pas publié.
- **Pas d'estimation du forfait** (élèves du privé × coût par élève) : ce serait un chiffre de l'observatoire présenté comme une dépense.
- **Pas de reprise de la fonction 020** : la moitié de son 6558 n'a rien à voir avec l'école.
- **Pas de changement des montants par élève des écoles publiques** : le 6558 et le 2042 en restent exclus, et les fonctions 20 et 201 n'y entrent pas (elles restent hors du calcul, comme aujourd'hui).
- Pas de bloc sur la fiche d'une école privée.
- Pas de syndicats ni d'intercommunalités : leurs contributions ne sont attribuées à aucune commune (même règle que le budget des écoles).

## Anti-objectifs

- Faire lire le 6558 comme « ce que la commune donne au privé ».
- Faire lire une absence comme « la commune ne verse rien ».
- Un ton de soupçon envers la commune : la phrase d'absence est informative, pas accusatrice.

## Conception

**Collecte.** Le filtre des communes (`FILTRE_BUDGET`, `pipeline/src/sources.ts`) s'élargit à la fonction 20 et à tout code qui commence par 20, seul ou précédé d'un chapitre 90 à 94 (20, 201, 9020…). Attention : `020` (administration générale) ne commence pas par `20` et reste exclu. Pour ne pas alourdir l'extrait, l'élargissement est limité aux comptes `6558`, `74741` et `74748` (et à leurs éventuels sous-comptes). Les six exercices sont recollectés. La section 9 de `docs/budget-controles.md` est complétée avec les volumes constatés.

**Calcul (pipeline).** Une table des contributions, par commune (Paris : 75056, comme le budget des écoles) et par exercice, en dépense ou recette réelle (même formule que le reste du budget) :
- **versé** : somme du 6558 sur 21x, 20 et 201 ;
- **reçu** : somme des 74741 et 74748 sur les mêmes fonctions ;
- un indicateur « la commune a des lignes dans ces fonctions » pour distinguer une commune absente des balances (message existant, inchangé) d'une commune présente mais sans ces comptes ;
- le nombre d'écoles privées sous contrat ouvertes dans la commune (Annuaire, comme le reste du site).

Les exercices d'une commune fusionnée après l'exercice suivent la règle existante : ils sont marqués et non affichés, car la balance ne porte que l'ancienne commune.

**Affichage (site).** Dans l'onglet « Moyens de la commune » de la page commune, sous le bloc des écoles publiques, un encart « Contributions scolaires entre collectivités », dans ce gabarit :

```
Contributions scolaires                                    exercices 2020 → 2025
                                   2020   2021   2022   2023   2024   2025
Versé (compte 6558)                 …      …      …      …      …    231 k€
Reçu d'autres communes              …      …      …      …      …       —
Versé : forfait des écoles privées sous contrat et frais de scolarité versés à
d'autres communes pour des enfants de la commune ; les comptes ne séparent pas
ces deux dépenses. Reçu : participations d'autres communes, en général pour
des enfants scolarisés ici.
```

- Les montants sont en euros, sans ratio. Un exercice sans ligne affiche un tiret ; un exercice non publié ou fusionné affiche l'absence habituelle.
- **Commune sans école privée sous contrat** : une précision s'ajoute. « Aucune école privée sous contrat dans la commune : le montant versé concerne des enfants scolarisés dans d'autres communes, dans le public ou le privé. » (Le privé hors de la commune est possible, art. L442-5-1.)
- **Commune présente dans les balances, mais sans 6558 ni 7474x dans ces fonctions sur tous les exercices** (cas de Thouars). L'encart reste, sans table, avec la phrase :
  > « Les comptes de la commune ne rattachent ni forfait des écoles privées sous contrat ni frais de scolarité à l'enseignement. Elle peut les classer dans une autre rubrique, comme l'administration générale, où ils ne se distinguent pas d'autres dépenses. Ces montants sont connus de la mairie : vous pouvez lui demander le détail (délibération fixant le forfait, compte administratif). »
- Commune absente des balances : rien de plus que le message actuel du bloc.

La fiche d'une école publique garde son onglet actuel, sans cet encart (décision de l'auteur de la conception : l'encart concerne la commune, pas l'école).

**Méthode.** Dans `methode.astro`, section du budget des écoles : comptes et fonctions retenus, ce que mêle le 6558, pourquoi pas de montant par élève, pourquoi la fonction 020 n'est pas reprise, et la phrase sur l'absence de source qui sépare forfait et frais de scolarité.

**Exports.** Deux colonnes, `contributions_versees` et `contributions_recues`, dans le CSV des communes s'il existe un CSV budget par commune ; sinon, rien.

## Points tranchés après relecture (décisions de l'auteur de la conception)

- **Comptes exacts.** `6558`, `74741` et `74748`, sans sous-comptes. En 2025, il n'en existe aucun chez les communes ni à Paris (vérifié le 2026-12-03). Le retrait du 6558 des écoles publiques (`compte = '6558'`) reste donc cohérent : rien n'est compté deux fois et les montants publiés ne changent pas.
- **Présence dans les balances.** Une commune est présente si elle a au moins une ligne en 21x, 20 ou 201. En 2025, 9 communes ont du 6558 ou du 7474x en 20 ou 201 sans aucune ligne 21x (1,6 M€). Pour elles, l'onglet « Moyens de la commune » apparaît : le bloc des écoles publiques affiche son message d'absence actuel, et l'encart des contributions s'affiche normalement. La phrase d'absence de type Thouars ne s'applique qu'aux communes présentes, sans aucun de ces comptes sur tous les exercices. Une commune sans école n'a pas de page : ce trou est accepté.
- **« Sans école privée sous contrat ».** La condition est vraie si aucune école privée sous contrat de la commune n'a été ouverte à un moment depuis le 1er janvier 2020. On la calcule avec l'Annuaire et les établissements fermés déjà collectés (`fermes`). La précision vaut alors pour toute la série. Si cette reconstitution s'avère impossible pour les fermetures, on se limite aux écoles ouvertes aujourd'hui et la phrase dit « aujourd'hui ».
- **Paris (75056).** Les lignes 21x, 20 et 201 de la catégorie `PARIS` sont reprises, chapitre 90 à 94 compris, comme pour le budget des écoles. Paris vote par chapitre : ses fonctions sont précédées de `93`. Son 6558 est en `93213` :

  | Exercice | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
  |---|---|---|---|---|---|---|
  | Montant | 35,52 M€ | 35,35 M€ | 34,73 M€ | 34,49 M€ | 34,21 M€ | 33,91 M€ |

  Paris n'a aucun 7474x dans ces fonctions. Recoupement : le forfait voté en novembre 2020, gelé depuis, est de 1 109 € par élève de maternelle et 954 € par élève d'élémentaire. Ce sont les chiffres du cabinet de l'adjoint à l'éducation, cités par *20 Minutes* le 19 janvier 2024, avec « 36 millions d'euros à l'année ». Appliqués aux élèves des 107 écoles privées sous contrat parisiennes à la rentrée 2020 (10 764 en maternelle, 25 033 en élémentaire), ils donnent environ 35,8 M€. La série suit donc les effectifs à forfait constant, et le 6558 parisien est pour l'essentiel le forfait du privé. La page n'en tire pas de montant par élève (non-objectif) ; la méthode peut citer ce recoupement comme contrôle. Le 6558 du second degré parisien (forfait des collèges privés, `93221` 655111 et 655112) reste dans le budget des collèges, hors de cet encart.
- **Fonctions précédées d'un chapitre partout.** Tous les calculs et contrôles de cette conception portent sur 21x, 20 et 201, seuls ou précédés d'un chapitre 90 à 94. Le premier relevé des chiffres oubliait ces formes pour Paris. Le décompte des 9 communes sans ligne 21x est à refaire avec ces formes.

## Approches envisagées

1. **Total en euros, fonctions 21x + 20/201, versé et reçu** (retenue) : fait brut, opposable, sans dénominateur inventé ; la mention porte l'ambiguïté du compte.
2. Montant par élève du privé de la commune : plus parlant, mais faux dès qu'une partie de la somme part vers d'autres communes. Écartée.
3. Reprise de la fonction 020 avec un seuil par élève du privé pour garder les communes « type Thouars » : couvrirait environ 90 communes de plus, mais le tri serait une règle de l'observatoire que la source ne fait pas. Écartée.

## Laissé au constructeur

- Forme exacte des types partagés (`shared/src/donnees.ts`) et des libellés (`shared/src/libelles.ts`), dont l'arrondi des montants (k€ ou euros entiers).
- Table ou petit graphique pour la série ; place précise de l'encart ; rendu sur mobile.
- Tests : calcul sur un jeu fictif (6558 en 212 et en 201, 6558 en 020 ignoré, recette 74748, commune sans ces comptes, commune absente, commune fusionnée), libellés selon la présence d'une école privée, rendu de la phrase d'absence.
