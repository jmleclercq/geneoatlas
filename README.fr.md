<p align="center"><img src="docs/images/banner.svg" alt="GeneoAtlas" width="100%"></p>

<div align="center">

[English](README.md) · **Français** · [Español](README.es.md)

[![CI](https://github.com/jmleclercq/geneoatlas/actions/workflows/ci.yml/badge.svg)](https://github.com/jmleclercq/geneoatlas/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/jmleclercq/geneoatlas?color=4338ca)](https://github.com/jmleclercq/geneoatlas/releases/latest)
[![Licence](https://img.shields.io/badge/licence-PolyForm%20Noncommercial-green)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)
![GEDCOM](https://img.shields.io/badge/GEDCOM-5.5%20%C2%B7%207-f59e0b)
![Languages](https://img.shields.io/badge/i18n-EN%20%C2%B7%20FR%20%C2%B7%20ES-ec4899)
[![Soutenir](https://img.shields.io/badge/%E2%99%A5-Soutenir-db2777)](https://github.com/sponsors/jmleclercq)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-10b981)](CONTRIBUTING.md)

### Chaque ancêtre avait une porte d’entrée. Allez la voir.

## [▶ Essayer la démo en ligne](https://jmleclercq.github.io/geneoatlas/?demo)

[📦 Dernière version](https://github.com/jmleclercq/geneoatlas/releases/latest)

</div>

Un logiciel de généalogie dit *quand* vos ancêtres ont vécu. **GeneoAtlas montre leur vie comme un parcours** : le village de leur naissance, la rue où ils ont ouvert boutique, la ville où ils ont fini leurs jours. Chargez votre fichier GEDCOM et suivez-les sur la carte.

La démo suit les Martel, une famille inventée de 29 personnes : boulangers à Paris, marins pêcheurs en Bretagne, vignerons en Alsace, dockers à Gênes et un pâtissier parti à New York. Leurs portraits sont générés par IA : ces personnes n’existent pas.

## En images

![Une adresse, hier et aujourd’hui : votre photo de la boutique au-dessus de la rue actuelle](docs/images/address.jpg)
*Une adresse, hier et aujourd’hui : votre photo de la boutique au-dessus de la rue actuelle*

![Le parcours d’une vie](docs/images/journey.jpg)
*Le parcours d’une vie*

| ![Les ancêtres, une couleur par branche](docs/images/lineage.jpg) | ![Là où la famille était la plus nombreuse](docs/images/towns.jpg) |
|:---:|:---:|
| Les ancêtres, une couleur par branche | Là où la famille était la plus nombreuse |

<p align="center"><img src="docs/images/phone.jpg" alt="Sur téléphone" width="260"><br><em>Sur téléphone</em></p>

<sub>Cartes © contributeurs d’OpenStreetMap, OpenFreeMap. Photos anciennes : Eugène Atget, domaine public ([crédits](public/demo/CREDITS.md)).</sub>

## Ce qu’elle fait

- 🚶 **Parcours de vie** animés, avec un petit personnage qui marche
- 🌳 **Lignées** : les ancêtres colorés par branche, génération par génération
- 🏘️ **Villes de la famille** : où étaient les vôtres, année après année
- 🏠 **Adresses** : vue du ciel ou façade d’aujourd’hui, enregistrée en un clic
- 📷 **Vos photos** de maisons et de commerces, rattachées à leur adresse
- 🔎 **Les indices de vos notes** transformés en lieux à confirmer
- ✏️ **Corrections et domiciles** partout dans le monde, avec la liste à reporter dans votre logiciel
- 🔁 **Réimportez** votre fichier mis à jour : ce qui est reporté quitte la liste, le reste demeure
- 📁 **Votre travail reste à vous** : dans le navigateur ou dans un dossier de votre choix
- 🎨 **Trois thèmes** et les vôtres · 🌍 français, anglais, espagnol et la vôtre
- 📱 **Ordinateur et téléphone**

## Privée par conception

Pas de compte, pas de serveur à nous. Votre fichier GEDCOM et vos photos restent sur votre appareil, et les personnes vivantes sont masquées par défaut. Pour dessiner la carte, certaines informations en sortent :

- les noms de lieux et les adresses, envoyés aux géocodeurs de l’[IGN](https://geoservices.ign.fr), [Nominatim](https://nominatim.openstreetmap.org) et [Photon](https://photon.komoot.io)
- la position des lieux affichés, envoyée à l’IGN (vues du ciel), à Panoramax (photos de rue) et à Wikimedia Commons
- les fonds de carte d’[OpenFreeMap](https://openfreemap.org), les images liées dans votre GEDCOM
- les autres sites d’images, seulement quand vous cliquez sur leur lien

Un navigateur peut effacer ses données : choisissez un dossier de travail, ou enregistrez votre travail dans un fichier (bouton Dossier).

## État du projet

GeneoAtlas est jeune. Sa lecture du GEDCOM a été essayée sur **plus d’une centaine de fichiers publics** issus de divers logiciels, mais les fichiers de généalogie sont d’une diversité merveilleuse et **il reste sûrement des erreurs**. Les images d’adresses sont les plus riches en France ; ailleurs elles dépendent de ce que contiennent Wikimedia Commons et Panoramax.

## Coups de main bienvenus

- 🧪 **Testez avec votre fichier** et [dites-nous ce qui cloche](https://github.com/jmleclercq/geneoatlas/issues/new/choose) (ne joignez jamais un vrai GEDCOM : décrivez, ou fabriquez un petit exemple)
- 🌍 **Traduisez** : un seul fichier JSON
- 🎨 **Dessinez un thème** : un seul fichier JSON
- ⭐ Mettez une étoile si elle vous a fait rencontrer un ancêtre

Mode d’emploi : [CONTRIBUTING.md](CONTRIBUTING.md) (en anglais).

## L’installer chez soi

Node.js 22 ou plus récent est nécessaire.

```bash
npm install
npm run dev     # serveur de développement
npm test
npm run build   # site statique dans dist/
```

Servie ainsi sur votre ordinateur, l’application peut enregistrer votre travail dans un dossier de votre choix (bouton **📁 Dossier**), quel que soit le navigateur. Avec `--host`, d’autres appareils peuvent ouvrir l’application mais pas écrire dans ce dossier.

## Documentation

[Cahier des charges](docs/SPECIFICATIONS.fr.md) · [Architecture](docs/ARCHITECTURE.fr.md) · [Journal des versions](CHANGELOG.md) · [Sécurité](SECURITY.md)

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE) © jmleclercq. Libre pour vos recherches familiales, l’étude, les associations, les écoles et les organismes publics. **L’usage commercial n’est pas permis** ; pour cela, demandez à l’auteur.
