# Quotidien : constats du quotidien dans les écoles et établissements — conception

Date : 2026-12-15 · Statut : approuvé par le porteur le 2026-12-15
Nom : **Quotidien** · adresse : `quotidien.observatoireeducation.fr`
Point de départ : note du porteur du 15 décembre 2026 (« module de signalements »), reprise et tranchée ici.

## 1. Intention

Une application web, pensée d'abord pour le téléphone, où parents, élèves de 15 ans et plus et personnels déclarent ce qui ne fonctionne pas au quotidien dans leur école ou leur établissement : heures de cours perdues, fermetures, bâtiment (froid, chaleur, fuites, sanitaires), transport scolaire, internat, accueil.

Les déclarations deviennent des **chiffres par école et par établissement**, publiés sur une fiche publique, pour que les représentants de parents (RPE au conseil d'école, parents élus au CA) et les syndicats puissent s'en servir en instance et dans leurs démarches.

**Principe directeur : minorer.** Chaque règle retient l'hypothèse la plus basse. Tout chiffre publié porte la mention « au minimum ».

**Rapport à l'observatoire.** Même projet, même domaine, même dépôt, mais **deux applications séparées**. L'observatoire reste un site statique de données officielles et opposables ; Quotidien publie du déclaratif. Aucune intégration au lancement. Si on intègre un jour, ce sera par un **onglet dédié** sur les fiches de l'observatoire, jamais dans la Synthèse, alimenté par un export daté traité comme une source.

## 2. Public

- Représentants de parents élus : RPE (premier degré), parents élus au CA (second degré).
- Syndicats et personnels.
- Déclarants : parents, élèves de 15 ans et plus, personnels.

## 3. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Déclarer un constat en moins d'une minute depuis un téléphone, en arrivant par le QR code ou le lien de son école.
- Une fiche publique par école et par établissement avec des volumes « au minimum ».
- Lancement national, premier et second degré (lycées compris) ; communication de lancement en **Loire-Atlantique**.

**Non-objectifs (lancement)**
- Mode hors connexion.
- Texte libre (pas de modération à faire, aucun risque de nommer quelqu'un).
- Intégration à l'observatoire.
- Détail des motifs ou des matières sur les fiches.

**Anti-objectifs**
- **Un palmarès.** Pas de liste, pas de carte, pas de tri des écoles côte à côte. Chaque fiche est consultable seule.
- **Nommer ou désigner une personne.** Jamais de nom ; pas de détail par classe ni par matière en public (dans une école à deux classes, « CM1, 4 jours » désigne quelqu'un).
- **Un zéro qui n'en est pas un.** Sans constat confirmé, on affiche un tiret et « pas assez de constats confirmés ».
- **Gonfler.** Toute ambiguïté se résout vers le chiffre le plus bas.

## 4. Ce qu'on déclare

### 4.1 Modèle commun

**Un constat = un établissement (UAI) + un type + des cases cochées dans un calendrier + une quantité si le type en a une.**

- **Pas de date de début ni de fin** : le déclarant coche exactement les **demi-journées** (premier degré, et types comptés en demi-journées) ou les **journées** (second degré, bâtiment, transport, accueil ; **nuits** pour l'internat) concernées. On compte exactement les cases cochées, rien d'autre.
- Les cases non cochables sont hachurées : jours à venir, week-ends, jours fériés, vacances de la zone (calendrier scolaire officiel), mercredi après-midi. **Pas de prolongation automatique** : un problème qui dure se déclare en revenant cocher les nouveaux jours.
- **Mercredi matin** : toujours cochable (si quelqu'un le coche, l'école travaille ce jour-là). **Samedi matin** : colonne ajoutée par un lien « L'école a classe le samedi matin » sous la grille.

**Grille du calendrier** (maquette validée par le porteur le 2026-12-15) :

```
 ‹          Décembre 2026          ›
 lun    mar    mer    jeu    ven
 ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐
 │ 7  │ │ 8  │ │ 9  │ │ 10 │ │ 11 │
 │matin│ │████│ │matin│ │    │ │    │   ← 44 px par demi-journée
 ├────┤ ├────┤ ├────┤ ├────┤ ├────┤
 │a.-m.│ │████│ │////│ │    │ │    │   //// = non cochable
 └────┘ └────┘ └────┘ └────┘ └────┘
 + L'école a classe le samedi matin
```

- Un mois par écran, lundi → vendredi seulement (colonnes d'environ 65 px sur un téléphone de 375 px), mois précédent par la flèche ‹.
- Chaque demi-journée fait **au moins 44 px de haut** sur toute la largeur du jour ; flèches et liens ont la même zone de toucher.
- **Glisser pour cocher** : un toucher coche ou décoche une case ; en glissant, on coche ou décoche toutes les cases parcourues, selon l'état de la première.
- Le jour même est entouré ; un total « N demi-journées, au minimum » se met à jour sous la grille.
- Second degré et types à la journée : même grille avec une seule case par jour.

**Absence de professeur au collège et au lycée** (validé par le porteur) : classe (ou niveau), matière, jours cochés, puis **un total d'heures perdues** (pas de saisie jour par jour).

```
Prof absent non remplacé · Collège Jean Moulin, Nantes
Classe   [ 4e B          ▾ ]   (ou seulement le niveau)
Matière  [ Mathématiques ▾ ]
Jours sans cours   (grille, une case par jour)
Heures de cours perdues  [ 6 ] h   — sur 3 jours cochés : 18 h au plus
[ Envoyer ]
```

### 4.2 Types de constat

| Famille | Types | Quantité | Unité publiée |
|---|---|---|---|
| Heures perdues | professeur absent non remplacé ; fermeture (totale ou partielle, classe renvoyée) | 2nd degré : **total d'heures perdues** saisi par le déclarant. 1er degré : demi-journées | heures (2nd), demi-journées par classe (1er) |
| Autres personnels absents | AESH ; AED / vie scolaire ; CPE ; infirmière ; ATSEM | — | jours sans le personnel, **ligne à part**, jamais ajoutée aux heures perdues |
| Bâtiment | trop froid ; trop chaud ; fuite / infiltration ; toilettes hors service ; pas d'eau chaude ; nuisibles ; panne d'électricité | froid / chaud : température relevée (°C) | jours avec un constat ; température |
| Transport scolaire | car absent ; car en retard ; élève non pris en charge | nombre de trajets | trajets |
| Internat | chambres trop froides / trop chaudes ; sanitaires hors service ; pas de surveillance la nuit ; internat fermé un soir de semaine ; élève sans place | — | nuits avec un constat |
| Accueil | cantine ou périscolaire sans place ; cantine fermée ; élève sans affectation | — | jours avec un constat |

*Choix du concepteur, à confirmer au fil de l'eau : la liste exacte des types.*

**Fermeture totale** (*choix du concepteur*) : convertie en heures ou demi-journées par classe quand le nombre de classes de l'établissement est connu (effectifs de l'observatoire) ; sinon publiée sur une ligne à part en demi-journées de fermeture, jamais estimée.

Pas de type « Autre » : un lien « Il manque un problème ? » renvoie au formulaire de contact de l'observatoire, et les types sont ajoutés au fil des demandes.

Le formulaire demande aussi, pour usage interne seulement :
- **Heures perdues** : la classe (ou le niveau) et la matière, pour rapprocher les confirmations. Jamais publiés.
- **Fermetures** : le motif (manque de personnel, grève, blocus, bâtiment, intempéries, sécurité, sanitaire, inconnu). Collecté, **jamais affiché** : la fiche publie un volume d'heures perdues, quelle que soit la raison.
- **Température** : le lieu (salle de classe, couloir, cantine, gymnase, dortoir) et la demi-journée.

### 4.3 Règles de minoration

- **Second degré** : le déclarant coche les journées puis saisit le total d'heures perdues. Plafond de vraisemblance : au plus 6 h par journée cochée (*valeur à confirmer*), au-delà le chiffre est ramené au plafond.
- **Premier degré** : une demi-journée déclarée = une demi-journée, par classe.
- **Unité de compte : la classe.** Plusieurs déclarants d'une même classe = une seule absence. Un même professeur absent dans deux classes = deux absences.
- **Confirmations (« moi aussi »)** : avant de créer un constat, l'appli propose ceux qui existent déjà pour le même établissement, le même type et (pour les heures) la même classe et la même matière, avec des cases en commun. Confirmer ne change pas l'ampleur : on retient les **cases cochées par les deux** et la **plus petite quantité**. Pour le froid, la température retenue est la **plus haute** ; pour la chaleur, la **plus basse**.
- **Motifs divergents** (fermetures) : motif « non établi » en interne.
- **Pas de double compte** : pour une même classe, une demi-journée ou une heure couverte à la fois par une fermeture et par une absence n'est comptée qu'une fois.
- **Problème qui dure** (*choix du concepteur*) : on revient cocher les nouveaux jours sur le même constat (relance par e-mail). Une case n'entre dans les chiffres que si elle est elle-même confirmée (deux comptes ou un personnel vérifié).

### 4.4 Fiabilité : ce qui entre dans un chiffre publié

Un constat entre dans les chiffres publiés seulement s'il est **confirmé** :
- déclaré ou confirmé par **au moins deux comptes différents**, ou
- déclaré ou confirmé par **un compte personnel vérifié** (adresse académique) de l'établissement.

Un constat non confirmé est enregistré, compté nulle part en public.

**Petites écoles** : le volume d'heures perdues n'est pas publié pour une école ou un établissement de **moins de 3 classes** (il désignerait l'enseignant). Il reste compté dans les chiffres des territoires. Même logique pour la ligne « autres personnels » : on ne détaille jamais le type de personnel en public.

### 4.5 Périmètre (*choix du concepteur*)

Toutes les écoles et tous les établissements de l'annuaire de l'Éducation nationale, publics et privés sous contrat, premier et second degré, EREA compris, en métropole et dans les DROM (calendriers propres). Hors contrat exclus, comme dans l'observatoire. Lycées agricoles et MFR : seulement s'ils figurent dans l'annuaire Éducation nationale ; pas de source dédiée au lancement.

## 5. Comptes et identité

- **Connexion par lien envoyé par e-mail**, Turnstile au moment de la demande de lien ; ensuite session longue sur le téléphone.
- Profil déclaré : parent, élève (15 ans et plus), personnel. **Pas de comptes élèves de moins de 15 ans** (consentement parental ingérable) : au premier degré et au collège, ce sont les parents qui déclarent.
- **Personnel vérifié** : adresse sur un domaine académique (`@ac-*.fr`, liste à établir, éventuellement `@education.gouv.fr`). Les personnels du privé sous contrat sans adresse académique sont des comptes ordinaires.
- **Rattachements** : un compte se rattache à **5 écoles ou établissements au plus** (une famille peut avoir des enfants de la maternelle au lycée). On ne déclare et ne confirme que pour ses rattachements. Un rattachement ne se remplace qu'une fois par an.
- **Poids du personnel vérifié** (*choix du concepteur*) : un compte académique indique pour quels rattachements il est personnel (2 au plus, dans son académie). Ailleurs, il compte comme un compte ordinaire.
- **Messageries jetables refusées** (liste de domaines jetables tenue à jour).
- **Limitation** : plafond de déclarations par compte et par jour (*valeur au choix du builder*).

**Adresses e-mail conservées** (décision du porteur), pour relancer et informer :
- **Chiffrées** (secret serveur) et rangées dans une table à part des déclarations ; une empreinte (HMAC) sert à reconnaître le compte et à compter les comptes distincts. Les adresses ne servent qu'à envoyer des messages.
- **Relances de service** : « Le problème dure-t-il toujours ? » sur ses propres constats en cours, présentées à l'inscription, avec un lien pour les arrêter.
- **Lettre mensuelle** (statistiques de ses écoles) : consentement séparé, case à cocher par la personne, désinscription en un clic.
- **Suppression automatique** de l'adresse après 12 mois sans connexion ; les déclarations restent, rattachées à un compte devenu anonyme.
- Registre de traitement, mentions d'information, droits d'accès et de suppression à mettre en place avant le lancement.

## 6. Ce qu'on affiche

### 6.1 Fiche d'une école ou d'un établissement

Publique, accessible par recherche (nom, commune) ou par lien direct / QR code. Pas de liste, pas de carte.

```
Collège Jean Moulin — Nantes
Constats du quotidien · année 2026-2027 · au minimum

Heures de cours perdues            ≥ 312 h
Autres personnels absents  ≥ 11 jours

Bâtiment         ≥ 18 jours avec un constat
  dont froid : relevé le plus chaud 14 °C
Transport        ≥ 9 trajets non assurés
Internat         ≥ 4 nuits avec un constat
Accueil          —  pas assez de constats confirmés

Déclarations confirmées par au moins deux personnes
ou par un personnel de l'établissement.
Méthode ›   Signaler un problème ›
```

- Année scolaire en cours ; années précédentes consultables dès qu'elles existent.
- *Choix du concepteur : pas de ratio « par élève » au lancement.* Des heures cumulées par classe divisées par l'effectif total donneraient un chiffre trompeur ; un ratio par classe demanderait le nombre de divisions. À reprendre plus tard. Premier degré : demi-journées perdues, total.
- Bouton « Signaler » sur la fiche ; le QR code de l'école ouvre la fiche. L'appli propose de télécharger ou d'imprimer ce QR code (affichage à l'entrée, communication des RPE).

### 6.2 Territoires

Commune, département, académie, France : volumes agrégés, affichés seulement quand **assez d'établissements sont couverts** ; le taux de couverture (établissements avec au moins un constat confirmé / établissements du territoire) figure à côté. *Seuil laissé au builder, à proposer au porteur.* Les territoires ne listent pas leurs établissements.

### 6.3 Page Méthode

Règles de minoration, de confirmation et de comptage, en langage simple.

## 7. Parcours

1. Arrivée par QR code ou lien d'école → fiche de l'école.
2. « Signaler » → connexion par e-mail si nécessaire (une seule fois par téléphone).
3. Choix de la famille puis du type, cases du calendrier, quantité.
4. Si un constat équivalent existe : « C'est le même ? → Moi aussi ». Sinon création.
5. Écran « Mes constats » : ses déclarations, en cours, à confirmer de nouveau si le problème dure.

## 8. Technique

- **Application séparée** : dossier `quotidien/` du dépôt actuel, son propre fichier Wrangler, son propre Worker sur `quotidien.observatoireeducation.fr` (même compte Cloudflare, zone déjà chez Cloudflare).
- **Astro en rendu serveur sur le Worker** (adaptateur Cloudflare). Réutilise `obs.css`, les composants pertinents et `shared/` (libellés, territoires). Formulaires qui marchent sans JavaScript.
- **Installable (PWA)** : manifeste et service worker minimal pour l'installation, **sans mode hors connexion**.
- **Navigation type appli sur smartphone** (barre d'onglets en bas : Mon école, Signaler, Mes constats) ; navigation de site sur grand écran.
- **Base Cloudflare D1** propre à Quotidien.
- **Référentiels chargés dans D1** par un script qui réutilise la collecte de l'observatoire : annuaire (UAI, nom, commune, degré, nature, zone de vacances, internat), effectifs. **Deux sources nouvelles à ajouter**, absentes de la collecte actuelle : le calendrier scolaire officiel par zone (data.education.gouv.fr, DROM et Corse compris) et les jours fériés (calendrier officiel des jours fériés, ou calcul). Mise à jour régulière (*rythme au choix du builder ; l'annuaire change un peu chaque jour*).
- **Calcul des chiffres** : agrégats recalculés périodiquement ou à l'écriture (*au choix du builder*) ; fiches en cache court.
- **E-mail** : Cloudflare Email Sending depuis le sous-domaine d'envoi déjà configuré. **Turnstile** : widget existant ou nouveau widget pour le sous-domaine.
- **Déploiement** (*choix du concepteur*) : un job GitHub Actions dédié (installation des dépendances, build Astro, `wrangler deploy` avec le fichier de Quotidien), déclenché par les changements sous `quotidien/` et `shared/`, indépendant de la publication de l'observatoire.

## 9. Approches envisagées

1. **Astro rendu serveur sur Worker + D1** — retenue. Même cadre que l'observatoire, réutilisation du style et du code partagé, formulaires robustes, fiches calculées à la demande.
2. Worker écrit à la main (HTML généré, routeur léger) — très léger mais tout le gabarit est à réécrire ; pénible dès que l'appli grandit.
3. Application monopage installable + API — installable et hors connexion, mais tout en JavaScript et fiches publiques non générables à l'avance ; le hors connexion n'intéresse pas le porteur. L'installation est récupérée dans l'approche 1.

## 10. Laissé au builder

- Schéma D1, rapprochement exact des constats « équivalents », rythme des agrégats et du cache.
- Plafond de déclarations par compte et par jour, durée de session.
- Seuil de couverture des territoires (à proposer au porteur).
- Liste précise des domaines académiques.

## 11. Plus tard

- Protocole de relevé de température plus complet (relevés réguliers d'une salle, campagnes).
- Intégration à l'observatoire en onglet dédié, par export daté.
- Texte libre modéré, si le besoin se confirme.
