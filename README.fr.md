# GeneoAtlas

[English](README.md) · **Français** · [Español](README.es.md)

Explorez votre généalogie sur une carte.

## Fonctions
- Import d'un fichier GEDCOM et localisation des lieux
- Parcours de vie animé, suivi par un petit personnage
- Ancêtres colorés par branche
- Villes où la famille était la plus nombreuse
- Adresses repérées dans vos notes, à valider
- Ajout de domiciles partout dans le monde, correction des lieux et des dates
- Une image de chaque adresse, façade ou vue aérienne, enregistrable d'un clic
- Photos des maisons et des magasins, que vous ajoutez
- La liste de vos modifications à reporter dans votre logiciel de généalogie, et vos photos
- Anglais, français, espagnol · thèmes clair, sombre et parchemin

## Confidentialité
Pas de serveur ni de compte. Le GEDCOM et les photos restent dans votre navigateur. Ces requêtes sortent de l'appareil :
- les noms de lieux, envoyés pour les situer (à votre demande seulement) : les lieux français au [géocodeur de l'IGN](https://geoservices.ign.fr), les autres à [Nominatim](https://nominatim.openstreetmap.org), et à [Photon](https://photon.komoot.io) en dernier recours
- le fond de carte d'[OpenFreeMap](https://openfreemap.org)
- la position du lieu affiché, envoyée à Wikimedia Commons pour montrer des vues autour, et les images liées dans le GEDCOM
- les adresses du lieu affiché, envoyées aux géocodeurs IGN et Nominatim, et leurs positions, envoyées à l'IGN (vues du ciel), à Panoramax (photos de rue) et à Wikimedia Commons
- les recherches d'adresses (à votre demande seulement) ; les autres sites d'images ne s'ouvrent qu'au clic sur leur lien

Les personnes vivantes sont masquées par défaut. Un navigateur peut effacer ses données : choisissez un dossier de travail, ou enregistrez votre travail dans un fichier (bouton Dossier).

## Lancer en local
Node.js 22 ou plus récent.

```bash
npm install
npm run dev     # serveur de développement
npm test
npm run build   # site statique dans dist/
```

Servie ainsi sur votre ordinateur, l'application peut enregistrer votre travail dans le dossier de votre choix (bouton **📁 Dossier**), quel que soit le navigateur. Avec `--host`, d'autres appareils peuvent ouvrir l'application mais pas écrire dans ce dossier.

## Contribuer
Une traduction ou un thème tient dans un seul fichier JSON : voir [CONTRIBUTING.md](CONTRIBUTING.md) (en anglais). Cahier des charges : [docs/SPECIFICATIONS.fr.md](docs/SPECIFICATIONS.fr.md) · Architecture : [docs/ARCHITECTURE.fr.md](docs/ARCHITECTURE.fr.md).

Ne joignez jamais un vrai fichier GEDCOM à un ticket : il contient des données personnelles.
