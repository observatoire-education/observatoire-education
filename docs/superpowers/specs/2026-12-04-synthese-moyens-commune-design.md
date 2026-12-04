# Synthèse des moyens de la commune — conception

Date : 4 décembre 2026. Suite de `2026-12-03-observatoire-contributions-scolaires-communes-design.md` (encart des contributions scolaires, fusionné et poussé le 3 décembre).

## Intention

En haut de la page commune, le lecteur doit avoir **d'un coup d'œil l'échelle** de ce que la commune dépense pour ses écoles (public, privé sous contrat) et du nombre d'élèves (public, privé sous contrat), avant d'entrer dans le détail. Ça aide à comprendre le reste de la page. L'onglet « Moyens de la commune » donne **tous les chiffres**, en détail.

Demande de l'utilisateur : « sur la synthèse on a en un coup d'œil une échelle de valeur », « que tous les chiffres soient bien indiqués dans la page moyens », chiffres bruts, sans barre.

## Faits qui cadrent le dessin

- Le compte 6558 mêle le forfait des écoles privées sous contrat et les frais de scolarité versés à d'autres communes ; aucune source ouverte ne les sépare. Mais les frais entre communes sont **une petite part** : en 2025, les communes **sans aucune école privée** (284) versent 4,7 M€ au 6558 en tout (médiane 4 560 €), contre 341,7 M€ pour les 1 137 communes qui en ont une ; les communes déclarent recevoir 26,5 M€ d'autres communes (74741/74748), contre 346,3 M€ versés, soit de l'ordre de 8 %. Le montant est donc présenté comme **le forfait des écoles privées sous contrat**, avec les autres communes en précision.
- La commune ne paie pas les enseignants (État), ni les AESH (État). Les agents de cantine relèvent de la restauration scolaire (fonction 251), exclue des moyens des écoles. Les comptes donnent des euros, pas d'effectifs d'agents : **aucun nombre d'agents** n'est affiché.
- Le budget d'un exercice N se rapporte aux élèves de la rentrée N − 1 (règle existante des montants par élève). Les élèves affichés à côté d'un exercice sont donc ceux de la **rentrée N − 1**.
- Les élèves du privé sous contrat des écoles ne sont pas comptés aujourd'hui dans les données du budget (`elevesParCollectivite` ne garde que les écoles publiques, à juste titre pour les montants par élève).

## Objectifs

1. **Synthèse de la page commune** : la case « Fonctionnement par élève » de la commune est remplacée par deux cases en chiffres bruts :
   - **Dépenses de la commune pour ses écoles · exercice N** : total en euros = fonctionnement des écoles publiques + versé au 6558 ; en dessous, une ligne par part.
   - **Élèves des écoles · rentrée N − 1** : total, puis « X public · Y privé s. c. ».
2. **Onglet Moyens de la commune** : un tableau récapitulatif en tête, pour le dernier exercice, qui donne tous les chiffres (élèves, fonctionnement avec et sans personnel en total et par élève, investissement, versé, reçu, total).
3. L'encart des contributions et la méthode présentent le 6558 comme le forfait des écoles privées sous contrat, les autres communes en précision (environ 8 % au niveau national).

## Non-objectifs

- Pas de barre ni de graphique dans la synthèse (refusé par l'utilisateur).
- Pas de montant par élève du privé (toujours impossible : 6558 mêlé, décision du 3 décembre).
- Pas d'effectif d'agents, pas de restauration scolaire, pas de nouvelle collecte.
- Pas de changement des autres niveaux (département, région, France) ni des fiches d'établissement.
- Pas de changement des montants par élève existants (`budget_postes`).

## Anti-objectifs

- Mettre côte à côte des parts en % d'euros et d'élèves qui inviteraient à conclure « le privé reçoit X % de l'argent pour Y % des élèves » : le forfait ne couvre pas les mêmes dépenses que le public.
- Présenter un total qui laisserait croire que c'est le coût complet de l'école (enseignants exclus) : le libellé dit « dépenses de la commune ».

## Approches

- **A. Cases avec barre de proportion** : rejetée par l'utilisateur (« pas de barre comme ça »).
- **B. Deux cases en chiffres bruts** : **choisie**.
- Anneau, case unique euros + élèves : écartés (illisible en petit ; force la comparaison trompeuse).

## Dessin

### Données (pipeline)

Nouveau champ de `BudgetTerritoire` pour la page commune : `elevesEcoles?: ElevesEcolesRentree[]`, une entrée par rentrée N − 1 des exercices du budget (2019 à 2024 aujourd'hui), avec `{ rentree, public, prive }` (nombres ou null). Compte : fiches d'écoles localisées, secteur `public` ou `prive_sous_contrat` (hors contrat exclu), valeur de l'indicateur « eleves » pour la rentrée, rattachées à la commune actuelle (comme les élèves du budget). Une valeur null si aucune école du secteur n'a d'effectif publié pour cette rentrée.

### Synthèse

Exercice affiché : le dernier exercice du budget « écoles » de la commune.

- **Fonctionnement public** : « personnel compris » si son statut est `ok`, sinon « hors personnel » si `ok` (le libellé le dit) ; sinon la case garde l'absence actuelle (`absenceBudget`).
- **Versé** : le `verse` des contributions pour le même exercice.
  - Commune avec une école privée (pas `sansEcolePrivee`) : ligne « écoles privées sous contrat¹ », note ¹ « dont une petite part de frais de scolarité versés à d'autres communes ».
  - `sansEcolePrivee` : ligne « élèves scolarisés dans d'autres communes ».
  - `verse` null ou ≤ 0 : pas de ligne ; une note courte « forfait du privé non rattaché aux écoles dans ses comptes » si la commune a une école privée, rien sinon.
- **Total** : public + versé (versé compté seulement s'il est > 0).
- **Élèves** : entrée `elevesEcoles` de la rentrée N − 1 ; total = somme des valeurs non nulles ; ligne « X public · Y privé s. c. » (secteur à 0 ou null : « — »). Case absente s'il n'y a ni public ni privé.

Montants de la synthèse avec `euros` de `shared/src/format.ts` (« 720 000 € » sous le million, « 29,7 M€ » au-delà).

### Onglet Moyens de la commune

Tableau « En résumé · exercice N (élèves de la rentrée N − 1) » en tête de l'onglet, avant le bloc du budget : élèves du public, élèves du privé sous contrat, fonctionnement personnel compris (total, par élève), dont hors personnel (total, par élève), investissement (total, par élève), versé aux écoles privées sous contrat (compte 6558, total, pas de montant par élève), reçu d'autres communes (total), total des dépenses de fonctionnement (public + versé). Une cellule sans valeur porte le libellé d'absence habituel (`absence(statut)` ou « — »).

### Textes de l'encart et de la méthode

- Encart : ligne versée « Écoles privées sous contrat (compte 6558) » ; note qui commence par le forfait du privé et donne la petite part des autres communes (de l'ordre de 8 % au niveau national en 2025). La phrase `sansPrive` reste.
- Méthode, section `contributions-scolaires` : les chiffres de 2025 ci-dessus (284 communes / 4,7 M€ ; 26,5 M€ reçus contre 346,3 M€ versés).

## Laissé au constructeur

Mise en forme exacte des cases (classes CSS existantes `kpis`, `k`, `v`, `c`), placement du tableau récapitulatif dans le gabarit, nom des fonctions utilitaires.
