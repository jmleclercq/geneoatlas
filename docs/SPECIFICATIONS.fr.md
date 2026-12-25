# GeneoAtlas — cahier des charges (version 1)

## 1. Objet

Explorer une généalogie sur une carte, à partir d'un fichier GEDCOM importé par l'utilisateur.

## 2. Public et supports

- Tout généalogiste : GEDCOM 5.5.1 et 7, quel que soit le logiciel d'origine.
- Ordinateur et téléphone, avec la même application.
- Interface en anglais, français et espagnol ; d'autres langues par fichier JSON.

## 3. Forme technique

- Application web installable (PWA), sans serveur ni compte.
- Le GEDCOM et les photos restent sur l'appareil.
- Sortent de l'appareil : les noms de lieux (géocodage), les zones de carte consultées (fond de carte) et les recherches d'images.
- Démo publique sur GitHub Pages avec une famille fictive, une fois le dépôt public.

## 4. Fonctions de la version 1

### Import
- Glisser-déposer ou choix du fichier.
- Géocodage des lieux, rapport des lieux ambigus ou introuvables, correction à la main sur la carte.
- Utilisation des coordonnées du fichier quand elles existent.

### Parcours de vie
- Recherche d'une personne, trajet animé et frise chronologique.
- Trajets en arc suivis par un petit personnage. C'est une illustration, pas un fait généalogique.
- Le trajet suit la naissance, les domiciles datés, le mariage et le décès ; les naissances des enfants sont listées sans déplacer la personne ; les professions n'ont pas de lieu.
- Domiciles ajoutables partout dans le monde, avec recherche d'adresse ou clic sur la carte.

### Lignée
- Tous les ancêtres d'une personne, colorés par branche de grand-parent.
- Isolement d'une branche, filtre par génération.

### Villes
- Bulles proportionnelles et classement, filtre par période.
- Chaque personne compte une fois par ville.

### Lieux et photos
- Fiche par lieu : personnes, événements, adresse précise (maison, magasin).
- Ajout des photos par l'utilisateur.
- Images du GEDCOM (liens et fichiers joints).
- Sources extérieures mondiales : Wikimedia Commons (autour du lieu et par nom), Google Images, Delcampe, Flickr, Europeana ; une image actuelle de chaque adresse : la façade d'après les photos de rue, sinon la vue aérienne (France) ; pas de cartes anciennes dans cette version, lien vers une vue de rue.

### Personnes vivantes
- Masquées par défaut, avec affichage possible sur demande.
- Est présumée vivante une personne sans décès ni inhumation, née il y a moins de 100 ans ou sans date permettant de l'estimer.

### Apparence
- Thèmes clair, sombre et parchemin ; thèmes personnels chargés depuis un fichier JSON.

### Sauvegarde
- GEDCOM, corrections et photos enregistrés dans le navigateur : ils sont retrouvés à la réouverture.
- Demande de stockage persistant et rappel de sauvegarde : le navigateur peut effacer ses données (nettoyage, navigation privée, manque de place).
- Export et import d'un fichier contenant corrections, adresses et photos.
- C'est aussi le moyen de passer du téléphone à l'ordinateur : pas de synchronisation automatique.

### Corrections et réintégration
- Lieux et adresses des événements corrigeables ; rien de deviné dans le fichier exporté.
- Dossier de travail : GEDCOM enrichi (fichier d'origine plus corrections, rien n'est retiré), photos et sauvegarde ; export ZIP partout, dossier automatique en local (tout navigateur) ou avec Chrome et Edge.

## 5. Hors périmètre

- Partage en ligne (la copie d'écran suffit).
- Modification des liens de parenté, des noms ou des dates.

## 6. Plus tard

Trajets suivant les routes actuelles, migrations animées, cartes anciennes en superposition, export PDF ou vidéo, fichiers joints du GEDCOM, encodage ANSEL.

## 7. À confirmer

- Droits de réutilisation et conditions d'accès de chaque source d'images.
- Choix du service de géocodage (limites d'usage).
