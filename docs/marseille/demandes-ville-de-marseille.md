# Demandes à la Ville de Marseille (open data)

Dossier de préparation du courrier au service open data de la Ville de Marseille.
On y ajoute les demandes au fil du travail ; le courrier final est rédigé à partir de ce fichier.

- **Destinataire** : `opendata@marseille.fr` (indiqué sur https://www.marseille.fr/open-data pour les demandes de publication).
- **Portails de la Ville** : data.gouv.fr (organisation « Ville de Marseille ») et datasud.fr.
- **Constats faits le** : 2026-12-01.

Les demandes sont classées de la plus importante à la moins importante pour l'observatoire.

---

## 1. Rétablir les liens des rapports de l'audit des écoles de 2019

**Jeu concerné** : « Marseille - Audit des écoles et suivi du traitement des criticités »
(https://www.data.gouv.fr/datasets/marseille-audit-des-ecoles-et-suivi-traitement-des-criticites, fichier `Marseille_audit_ecoles.csv` hébergé sur datasud.fr).

**Constat** : le fichier indexe 1 497 documents (rapports, synthèses et archives zip, 288 sites) hébergés sur `documents.e-mrs.fr`.
Vérification de **tous** les documents le 2026-12-01 : **1 330 sur 1 497 sont inaccessibles (89 %)**, soit **229 sites sur 288**.
La coupure suit exactement les arrondissements : tous les documents des **1er à 5e** répondent (167), **aucun des 6e à
16e** (de 20 documents dans le 16e à 196 dans le 8e), quartiers nord compris.
Les documents indisponibles redirigent vers `https://documents.e-mrs.fr/erreur/maintenance.php`. Aucune copie n'existe sur archive.org.

**Demande** : rétablir l'accès à ces documents, ou les republier (par exemple en pièces jointes du jeu sur datasud.fr).

**Pièce jointe** : `audit-2019-liens-indisponibles.csv` (arrondissement, site, nom du fichier, URL), dans ce dossier.

## 2. Publier en open data les fichiers de la carte « Votre école »

**Constat** : les pages https://www.marseille.fr/ecoles/ecole?… et la carte des travaux
(https://www.marseille.fr/education/actualites/renovation-ecoles-travaux-du-quotidien) s'appuient sur des fichiers CSV
servis depuis `https://www.marseille.fr/sites/default/files/contenu/ecoles/fichier/` :

| Fichier | Contenu |
|---|---|
| `base_10_09_26.csv` | 484 écoles : travaux du quotidien par période (2023, 2024, été, Toussaint et hiver 2025, février 2026, 2026) avec nature et montant ; Plan Écoles (vague, type de gros travaux, SPEM, livraison, montant) |
| `base_vague6.csv` | Écoles des vagues du Plan Écoles et texte d'avancement |
| `base_information9.csv` | Nombre de classes, réfectoire, ULIS, AESH, accueils du matin et du soir, études |
| `base_securite4.csv` | Dispositifs de sécurité (petits piétons, rue des enfants, alarmes, vidéoprotection, zone 30, conciergerie…) |
| `base_ecole_121225.csv` | Version antérieure du premier fichier |

Ces fichiers ne figurent sur aucun portail, ne portent pas de licence, et le serveur refuse les accès automatisés
(page de vérification JavaScript), ce qui empêche une réutilisation régulière.

**Demande** : publier ces fichiers comme jeux de données sur datasud.fr / data.gouv.fr, sous Licence ouverte, à une
adresse stable, avec leur date de mise à jour, idéalement mis à jour à chaque nouvelle période de travaux.

## 3. Ajouter le code UAI des écoles

**Constat** : ni l'index de l'audit 2019 ni les fichiers de la carte ne donnent le code UAI (ex-RNE) des écoles,
alors que les jeux « Écoles élémentaires 2024 » et « Écoles maternelles 2024 » de la Ville le donnent. Le
rapprochement doit se faire par le nom et la position, avec un risque d'erreur.

**Demande** : ajouter une colonne UAI à ces fichiers (et le numéro d'équipement Ville déjà utilisé dans l'audit).

## 4. Documenter les colonnes et les montants des fichiers de travaux

Questions précises sur `base_10_09_26.csv` :

- **Identifiants en double** : `ID ECOLE` désigne deux écoles différentes pour `MAT_CHATEAU_SEC` (Château Sec, 13009, et
  Château Saint-Cyr, 13010), `MAT_LUMINY` (élémentaire et maternelle de Luminy), `MAT_PARC_KALLISTE` et
  `ELEM_PARC_KALLISTE` (Parc Kallisté et Parc Kallisté Nouvelle). Un identifiant unique par école serait nécessaire.
- **Montants HT ou TTC ?** Exemple : école Aygalades-Oasis, colonne « Montant trx SPEM » = 16 000 000 €, alors que le
  texte de la même école indique « 25 millions d'euros TTC » ; écoles Bouge : 12 000 000 € contre « 19,6 millions
  d'euros TTC ». Que mesure la colonne (coût des travaux seuls, enveloppe, part SPEM…) ?
- **Nature des montants des travaux du quotidien** : budget voté, engagé, ou dépense réalisée ?
- **Colonnes 2025** : la fiche école de marseille.fr n'affiche que `Montant2025`. Confirmer que c'est le total de
  l'année et que les colonnes par période (`Montantete2025`, `Montanttoussaint25`, `Montanthiver25`), `Old_Montant2025`
  et `SPLIT intervention2025` sont des colonnes de travail (leur somme, ≈ 16,7 M€, ne correspond pas à `Montant2025`,
  ≈ 20,4 M€).
- **« Travaux réalisés en 2026 »** : la fiche affiche ce titre pour 2026 ; s'agit-il de travaux réalisés ou programmés ?
- **Montants manquants** : 42 écoles des vagues ont un montant SPEM sur 85 ; les autres sont-ils à venir ?
- Un dictionnaire des colonnes serait idéal.

## 5. Mettre à jour le suivi du traitement des criticités de l'audit

**Constat** : le titre du jeu annonce un « suivi du traitement des criticités », mais le jeu n'a pas changé depuis le
23/03/2021 et ne contient que l'index des rapports. Le suivi n'existe que dans la description (843 criticités de
niveau 1 ; 20 % traitées au 01/07/2020, 55 % au 01/12/2020, 67 % au 16/02/2021 ; objectif de 90 % en 2021).
La description mentionne un classeur des préconisations et signalements.

**Demande** : publier ce classeur (une ligne par préconisation ou signalement, avec sa criticité, son école et son
état de traitement) et la situation actuelle du traitement.

## 6. Publier les diagnostics amiante actualisés

**Constat** : le jeu « Marseille - Diagnostic Technique Amiante des écoles » (mis à jour le 22/10/2024) indique que les
fiches datent pour beaucoup de 2021 et sont « en cours d'actualisation en 2024 ».

**Demande** : publier les fiches actualisées et les dater dans le fichier (colonne `DTA_ANNEE`).

---

## Courrier

**À** : opendata@marseille.fr
**Objet** : Données ouvertes des écoles : documents de l'audit 2019 inaccessibles et publication des données de travaux
**Pièce jointe** : `audit-2019-liens-indisponibles.csv`

---

Bonjour,

Je suis à l'origine de l'Observatoire citoyen de l'éducation (https://observatoireeducation.fr), un site indépendant et non commercial qui présente, école par école et collège par collège, les données publiques sur l'éducation : effectifs, indice de position sociale, moyens des collectivités, bâtiments et travaux.

La Ville de Marseille publie sur ses écoles des informations qu'aucune autre grande ville ne publie sous cette forme, et nous les reprenons désormais sur les fiches des écoles marseillaises, en citant systématiquement la Ville et la date de nos relevés. En les exploitant, nous avons relevé plusieurs points sur lesquels je me permets de vous solliciter.

**1. Les documents de l'audit des écoles de 2019 sont en grande partie inaccessibles**

Le jeu « Marseille - Audit des écoles et suivi du traitement des criticités » indexe 1 497 documents (synthèses, rapports et archives) hébergés sur documents.e-mrs.fr. Au 1er décembre 2026, 1 330 d'entre eux (89 %) redirigent vers une page de maintenance (https://documents.e-mrs.fr/erreur/maintenance.php). La coupure suit exactement les arrondissements : tous les documents du 1er au 5e répondent, aucun du 6e au 16e. Vous trouverez la liste complète en pièce jointe (arrondissement, site, fichier, adresse).

Pourriez-vous rétablir l'accès à ces documents, ou les republier, par exemple en pièces jointes du jeu sur datasud.fr ? Pour les documents encore accessibles, nous avons conservé une copie, citée avec sa source, conformément à la Licence ouverte.

**2. Publier en données ouvertes les fichiers de la carte « Votre école »**

Les fiches école de marseille.fr et la carte des travaux s'appuient sur des fichiers CSV très riches, servis depuis https://www.marseille.fr/sites/default/files/contenu/ecoles/fichier/ : travaux du quotidien de 2023 à 2026 avec leur montant, Plan Écoles (vague, nature des travaux, maîtrise d'ouvrage, livraison, montant), équipements et sécurité des écoles.

Ces fichiers ne figurent sur aucun portail de données ouvertes et n'indiquent pas de licence ; leur serveur n'en permet pas non plus la récupération automatique. Nous les relevons donc à la main, ce qui limite leur mise à jour. Serait-il possible de les publier sur datasud.fr ou data.gouv.fr, sous Licence ouverte, à une adresse stable et avec leur date de mise à jour ?

**3. Ajouter le code UAI des écoles**

Ni l'index de l'audit ni les fichiers de la carte ne donnent le code UAI (ex-RNE) des écoles, alors que vos jeux « Écoles élémentaires 2024 » et « Écoles maternelles 2024 » le donnent. Nous rapprochons donc les écoles par leur nom et leur position, ce qui reste source d'erreurs. Une colonne UAI dans ces fichiers réglerait la question.

**4. Quelques questions sur les fichiers de travaux** (`base_10_09_26.csv`)

- Plusieurs identifiants `ID ECOLE` désignent deux écoles différentes : `MAT_CHATEAU_SEC` (Château Sec, 13009, et Château Saint-Cyr, 13010), `MAT_LUMINY` (élémentaire et maternelle), `MAT_PARC_KALLISTE` et `ELEM_PARC_KALLISTE` (Parc Kallisté et Parc Kallisté Nouvelle). Un identifiant unique par école serait précieux.
- Les montants sont-ils hors taxes ou toutes taxes comprises ? Pour l'école Aygalades-Oasis, la colonne « Montant trx SPEM » indique 16 000 000 €, alors que le texte de présentation parle de 25 millions d'euros TTC ; pour Bouge, 12 000 000 € contre 19,6 millions d'euros TTC. Que recouvre cette colonne ?
- Les montants des travaux du quotidien sont-ils des budgets votés, des engagements ou des dépenses réalisées ?
- Pour 2025, la fiche école n'affiche que la colonne `Montant2025`. Pouvez-vous confirmer qu'il s'agit du total de l'année, et que les colonnes par période (été, Toussaint, hiver) et les colonnes `Old_` et `SPLIT_` sont des colonnes de travail ? Leur somme (environ 16,7 M€) ne correspond pas à `Montant2025` (environ 20,4 M€).
- Pour 2026, la fiche indique « Travaux réalisés » : s'agit-il de travaux réalisés ou programmés ?
- Sur les 85 écoles des vagues du Plan Écoles, 42 ont un montant : les autres sont-ils à venir ?

Un dictionnaire des colonnes répondrait à la plupart de ces questions.

**5. Le suivi du traitement des criticités de l'audit**

Le titre du jeu annonce un suivi du traitement des criticités, mais le fichier n'a pas changé depuis mars 2021 et ce suivi ne figure que dans sa description (843 criticités de niveau 1, dont 67 % traitées au 16 février 2021). La description mentionne un classeur des préconisations et signalements : serait-il possible de le publier, avec la situation actuelle du traitement ?

**6. Les diagnostics amiante actualisés**

Le jeu « Diagnostic technique amiante des écoles » indique que les fiches, datant pour beaucoup de 2021, étaient en cours d'actualisation en 2024. Les fiches actualisées pourront-elles être publiées ?

Je reste à votre disposition pour échanger sur ces points, et je vous remercie pour le travail d'ouverture déjà réalisé, qui rend possible ce suivi école par école.

Bien cordialement,

[Prénom Nom]
Observatoire citoyen de l'éducation — https://observatoireeducation.fr
[Adresse électronique de contact]
