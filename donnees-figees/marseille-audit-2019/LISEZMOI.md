# Audit technique des écoles de Marseille (2019)

Jeu « Marseille - Audit des écoles et suivi du traitement des criticités » (Ville de Marseille, Licence ouverte 2.0) :
un index de 1 497 documents (synthèses, rapports complets, archives zip) hébergés sur `documents.e-mrs.fr`.
Au 2026-12-01, seuls ceux des arrondissements 1 à 5 répondent ; les autres redirigent vers une page de maintenance.

## Relancer

    bun scripts/figees/marseille-audit-2019.ts [AAAA-MM-JJ]

Archive dans la release `figee-marseille-audit-2019` tout document qui répond (préfixe : 8 premiers caractères de son
identifiant), lit les synthèses avec `pdftotext -layout` (poppler, sur le poste), écrit les tables. Une seconde de pause
entre deux téléchargements ; le cache `.cache/figees/marseille-audit-2019/` évite de redemander un document.
Relecture des rattachements : comme pour la carte (`verifie` dans `sites.csv`, puis relancer).

## Tables

- `sites.csv` : un bâtiment par synthèse (numéro d'équipement de la Ville), prestataire, date de visite, catégorie et
  effectif (Qualiconsult), UAI rattaché, statut (`extrait` / `indisponible`), URL d'origine et archive de la synthèse.
- `postes.csv` : notes de 1 (dégradation critique) à 5 (parfait) des 35 postes de la grille, vide = sans objet ; second
  prestataire seulement (arrondissements 2 à 5 et 13 à 16) : la synthèse Qualiconsult est en images.
- `indisponibles.csv` : documents inaccessibles (à joindre au signalement à la Ville).

Non produits pour l'instant (reportés tant que les arrondissements 6 à 12 ne répondent pas) : urgences, coûts et
constats des rapports complets Qualiconsult.
