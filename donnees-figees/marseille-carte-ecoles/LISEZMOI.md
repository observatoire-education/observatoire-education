# Carte « Votre école » de marseille.fr

Fichiers CSV chargés par les fiches école et la carte du Plan Écoles de marseille.fr
(`https://www.marseille.fr/sites/default/files/contenu/ecoles/fichier/`). Ils ne sont publiés sur aucun portail
open data et n'affichent pas de licence ; le serveur refuse les clients automatisés : **relevés à la main**.

## Faire un relevé

1. Ouvrir dans un navigateur et enregistrer les cinq fichiers : `base_10_09_26.csv`, `base_vague6.csv`,
   `base_information9.csv`, `base_securite4.csv`, `base_ecole_121225.csv` (si la Ville renomme un fichier, mettre à jour
   `FICHIERS_CARTE` dans le script).
2. Les déposer tels quels dans `.cache/figees/marseille-carte-ecoles/<AAAA-MM-JJ>/`.
3. `bun scripts/figees/releve-marseille-carte.ts <AAAA-MM-JJ>` : archive les bruts dans la release
   `figee-marseille-carte-ecoles` (préfixe `<date>_`), écrit `releves/<date>/plan.csv` et `travaux.csv`, met à jour
   `ecoles.csv` et `a-relire.csv`.
4. Relire `a-relire.csv` : dans `ecoles.csv`, passer `verifie` à `true` (ou corriger `uai` et mettre `methode` à
   `manuel`), puis relancer la même commande : la liste à relire se vide.

## Tables

- `ecoles.csv` : identifiant de la Ville → UAI (`methode` : auto-nom, auto-nom-distance, manuel, aucun ; `verifie`).
- `releves/<date>/plan.csv` : Plan Écoles (vague, SPEM, type de gros travaux, livraison, montant indiqué).
- `releves/<date>/travaux.csv` : travaux du quotidien, une ligne par école et par année (2023 à 2026), catégories
  séparées par « | », montant tel que publié (vide = non communiqué). Seules les colonnes annuelles affichées par la
  fiche école de la Ville sont reprises.
