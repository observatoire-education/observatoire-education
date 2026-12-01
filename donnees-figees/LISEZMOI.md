# Données figées

Une donnée **figée** ne change plus (un audit arrêté à une date, des PDF) ou ne peut pas être collectée
automatiquement (un fichier protégé contre les robots, relevé à la main). On l'extrait **une fois** dans un format
pivot à nous, versionné ici, avec sa provenance ; la collecte nocturne ne la touche jamais et le pipeline
(`bun run data`) la relit comme les autres données.

## Convention

```
donnees-figees/<id>/
  provenance.json   titre, producteur, licence, page, commune, date des données, script, release, relevés
  <table>.csv       tables pivot (UTF-8, virgule, en-tête)
  LISEZMOI.md       ce que c'est, comment c'est extrait, comment relancer
```

- Les fichiers d'origine (PDF, zip, CSV bruts) ne vont **jamais** dans Git : ils sont archivés dans la release
  GitHub nommée par `release` (`OBS_DEPOT=local` pour un essai dans `.cache/depot`). `provenance.json` relie chaque
  fichier à son URL d'origine, son empreinte `sha256` et son fichier joint dans la release.
- Un **relevé** est l'état des fichiers d'origine à une date. Une source figée une fois pour toutes en a un seul ;
  une source relevée à la main en a un par relevé, tous gardés, et le site affiche le plus récent.
- Les scripts d'extraction sont dans `scripts/figees/`. Ils sont **idempotents** : relancés sans changement côté
  producteur, ils ne modifient aucun fichier.
- Un rattachement automatique à un UAI n'est affiché qu'une fois **relu** (`verifie = true`) ; les cas à relire sont
  listés dans `a-relire.csv`.
- Aucun outil propre au poste (`pdftotext`) n'est appelé par le pipeline, le build ou la CI : seulement par les
  scripts de `scripts/figees/`.

## Jeux

- `marseille-carte-ecoles/` : fichiers de la carte « Votre école » de marseille.fr (travaux 2023-2026, Plan Écoles),
  relevés à la main.
- `marseille-audit-2019/` : audit technique des écoles de Marseille (2019), synthèses extraites des PDF.
