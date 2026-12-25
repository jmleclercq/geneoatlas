# GeneoAtlas — cahier des charges (version 1)

## 1. Objet

Explorer une généalogie sur une carte, à partir d'un fichier GEDCOM importé par l'utilisateur.

## 2. Public et supports

- Tout généalogiste : GEDCOM 5.5.1 et 7, quel que soit le logiciel d'origine.
- Ordinateur et téléphone, avec la même application.
- Interface en anglais, français et espagnol ; d'autres langues par fichier JSON.

## 3. Forme technique

Application web installable (PWA), sans serveur ni compte ; le GEDCOM et les photos restent sur l'appareil. Détails : [ARCHITECTURE.fr.md](ARCHITECTURE.fr.md). La démonstration publique est publiée sur GitHub Pages à chaque mise à jour, dès que le dépôt est public ; `?demo` l’ouvre directement.

Le numéro de version, lié aux notes de la version, est affiché sur l’écran d’accueil et au bas du menu.

### Démonstration
- Une famille inventée de 29 personnes, des portraits générés par IA et signalés comme tels à l’écran (jamais des photos de personnes réelles présentées comme des ancêtres), des adresses réelles à Paris avec des photos d’Eugène Atget (domaine public, créditées).
- Les images de la démonstration sont lues depuis le site : elles ne sont jamais écrites dans les données de l’utilisateur. Un visiteur qui revient voit la démonstration à jour.

## 4. Fonctions de la version 1

### Import
- Glisser-déposer ou choix du fichier.
- Localisation des lieux à la demande, rapport des lieux douteux ou introuvables, correction à la main sur la carte. Les coordonnées du fichier sont utilisées quand elles existent. Une commune n'est rapprochée que d'une commune ou d'un hameau, jamais d'une rue ou d'un bâtiment qui porte son nom ; les autres noms d'une commune sont aussi essayés (celui entre parenthèses, les anciennes graphies françaises des villes flamandes). L'ordre des champs de lieu déclaré par le fichier (Heredis, Ancestris) est suivi : un lieu-dit ou une rue est lu comme une adresse. Les accents sont lus en UTF-8, UTF-16, ANSEL et encodages Windows. Les différentes écritures d'une même commune sont regroupées sous un seul nom (le fichier n'est pas modifié) et listées dans les notes pour les harmoniser à la source. La liste des lieux est rangée en trois groupes repliables : à situer, à vérifier, situés. Le lieu consulté ressort sur la carte, avec son nom. Le menu s'ouvre au-dessus des panneaux et se ferme d'un clic à côté ou avec la touche Échap.
- Les domiciles et lieux de naissance écrits dans les notes sont proposés, à valider.

### Parcours de vie
- Recherche d'une personne ; frise, et un petit personnage qui suit le trajet. C'est une illustration, pas un fait généalogique.
- Le trajet suit la naissance, les domiciles datés, le mariage et le décès. La naissance d'un enfant est listée sans déplacer personne, l'inhumation non plus. Les événements sans date sont listés à part en attendant d'être datés.
- Les professions n'ont pas de lieu : là où l'on a travaillé se note comme un domicile.
- Domiciles ajoutables partout dans le monde, avec recherche d'adresse ou clic sur la carte. Le nom d'un lieu plus petit qu'une commune (lieu-dit, quartier, station) est conservé.
- Le lieu, l'adresse et la date d'un événement du fichier sont corrigeables.

### Lignée
Tous les ancêtres d'une personne, colorés par branche de grand-parent ; isolement d'une branche, limite de générations.

### Villes
Bulles proportionnelles et classement, jusqu'à une année choisie, chaque personne comptant une fois par ville.

### Lieux et photos
- Le panneau s'ouvre dès qu'une personne est choisie. Sur un parcours, il ne montre que ses adresses et ses photos ; ailleurs, chaque adresse indique à qui elle appartient.
- Une image actuelle de chaque adresse : la façade quand une photo de rue la montre, sinon la vue aérienne (France). Pas de cartes anciennes dans cette version.
- Une adresse n'est retenue que si la rue et la commune concordent ; sinon elle est signalée introuvable.
- Les photos sont chargées par l'utilisateur (pas de prise de vue dans l'application). La vue d'une adresse s'enregistre d'un clic : elle rejoint les photos et le dossier de travail, garde son crédit, et ne peut pas être enregistrée deux fois. Une fois enregistrée, elle n’est affichée qu’une fois, parmi les photos de l’adresse ; la mention grisée reste.
- Images liées dans le GEDCOM, Wikimedia Commons (autour du lieu et par nom de ville), liens vers Google Images, Delcampe, Flickr, Europeana et une vue de rue.

### Personnes vivantes
Masquées par défaut. Est présumée vivante une personne sans décès ni inhumation, née il y a moins de 100 ans ou sans date permettant de l'estimer.

### Apparence
Thèmes clair, sombre et parchemin ; thèmes personnels chargés depuis un fichier JSON.

### Sauvegarde et réutilisation
- L'utilisateur choisit où travailler, un dossier sur l'ordinateur ou le navigateur seul : la question est posée une fois à l'ouverture d'un premier GEDCOM (seulement là où un dossier est possible), le bouton du haut rappelle le choix et permet d'en changer à tout moment ; quitter le dossier n'y efface rien.
- On ne rattache pas une photo en choisissant un nom dans une liste : la photo d'une adresse concerne ceux qui y ont habité, celle ajoutée depuis un parcours concerne cette personne, les autres sont des photos de la ville. Sur un parcours avec une adresse, le seul bouton d'ajout est celui de cette adresse.
- Tout est aussi conservé dans le navigateur. L'enregistrement et la reprise sont dans la fenêtre Dossier : sans dossier de travail, le travail s'enregistre dans un fichier et se reprend, y compris sur un autre appareil ; avec un dossier, l'enregistrement est automatique et seule la reprise est proposée.
- Dossier de travail : la liste des modifications à reporter à la main dans le logiciel de généalogie (Markdown, une case par modification), et les photos ; les fichiers propres à l'application (sauvegardes) sont rangés à part dans `geneoatlas-data/`, avec un court mode d'emploi. La liste de notes et ce mode d'emploi sont écrits dans la langue de l'interface, et réécrits quand elle change. L'application n'écrit jamais de GEDCOM. Export ZIP partout ; dossier automatique en local (tout navigateur) ou avec Chrome et Edge.

### Réimporter un fichier plus récent
- Au premier import il n’y a rien à comparer : le nom et la date du fichier sont notés. Un fichier identique, la démonstration ou une autre généalogie (moins d’une personne sur cinq retrouvée) ne déclenchent aucune comparaison.
- Sinon, les personnes sont retrouvées même renumérotées ou renommées, puis leurs événements, même si d’autres ont été insérés.
- Une adresse écrite devant la ville (`[adresse] - Ville`, comme Geneanet) est reconnue. Dans les notes, un couple suit l’un des conjoints.
- Photos jointes dans le logiciel : la fenêtre de comparaison demande s’il faut les retirer toutes de la liste ; la fenêtre Dossier permet de le faire ou de les y remettre. Rien n’est ajouté sous les photos.
- **Reporté** : ce que le fichier contient désormais quitte la liste (domicile, correction, photo dont le fichier cite le nom). La position exacte reste pour la carte.
- **À reporter** : le reste est conservé, et reste dans le fichier de notes.
- **À vérifier** : date ou adresse différente dans le fichier, domicile avec une autre année, événement ou personne introuvable. Rien n’est appliqué sans réponse ; ces points restent accessibles par le bouton Dossier et figurent dans les notes.
- Avant la comparaison, le travail est copié dans `geneoatlas-data/geneoatlas-backup.before-import.json` et l’ancienne liste dans `geneoatlas-notes-previous.md`. Le fichier de notes indique son GEDCOM, sa date et le bilan.
- Rien de deviné par l'application n'est écrit dans les fichiers exportés.

### Fichiers de toute qualité
L'application accepte les fichiers peu renseignés (des noms et quelques lieux) comme les fichiers détaillés : adresses avec ou sans lieu, structurées ou libres, nombre quelconque de résidences.

### Limites de cette version
- Certains vieux fichiers écrivent « Of, Commune » (« originaire de ») : « Of » est alors pris pour le nom de la commune.
- Un texte saisi dans un champ de lieu sans en être un (une date, une remarque) est traité comme un lieu. Il se corrige dans le logiciel de généalogie.

### Lecture de la carte
- La vue est cadrée dans la partie de l'écran laissée libre par les panneaux.
- Les points qui se cacheraient sont regroupés : les numéros d'un parcours s'écrivent ensemble, les autres points disent combien ils en représentent en plus ; un clic zoome pour les distinguer.
- La lignée part de la personne consultée dans son parcours, jamais d'une personne vivante masquée.

### Panneaux
- À droite : l'adresse, les photos de l'utilisateur prises à cette adresse puis ses vues automatiques, ensuite les autres photos ; les autres images (Wikimedia, sites externes) et les personnes passées là sont repliées. Elles s'ouvrent quand il n'y a pas d'adresse à montrer (images) ou hors d'un parcours (personnes).
- Une image du GEDCOM n'est montrée que si son fichier est propre à une personne : un fichier partagé par plusieurs est une image par défaut.
- La liste des lieux s'ouvre quand il n'y a rien à corriger, et se parcourt par une recherche.

### Accueil et téléphone
- L'écran d'accueil met en avant le fichier de l'utilisateur et dit ce qui quitte l'appareil. La reprise d'un travail est proposée à part.
- Sur téléphone, le panneau a une poignée : trois hauteurs, en la tirant ou en la touchant.
- Un bouton ramène à la vue d'ensemble de la carte.

## 5. Hors périmètre

- Partage en ligne (la copie d'écran suffit).
- Modification des liens de parenté et des noms.

## 6. Plus tard

Cartes et photos aériennes de l'époque de chaque événement, trajets suivant les routes actuelles, migrations animées, export PDF ou vidéo, fichiers joints du GEDCOM.

## 7. À confirmer

- Droits de réutilisation et conditions d'accès de chaque source d'images.
- Choix du service de géocodage (limites d'usage).
