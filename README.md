<p align="center"><img src="docs/images/banner.svg" alt="GeneoAtlas" width="100%"></p>

<div align="center">

**English** · [Français](README.fr.md) · [Español](README.es.md)

[![CI](https://github.com/jmleclercq/geneoatlas/actions/workflows/ci.yml/badge.svg)](https://github.com/jmleclercq/geneoatlas/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/jmleclercq/geneoatlas?color=4338ca)](https://github.com/jmleclercq/geneoatlas/releases/latest)
[![Licence](https://img.shields.io/badge/licence-PolyForm%20Noncommercial-green)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)
![GEDCOM](https://img.shields.io/badge/GEDCOM-5.5%20%C2%B7%207-f59e0b)
![Languages](https://img.shields.io/badge/i18n-EN%20%C2%B7%20FR%20%C2%B7%20ES-ec4899)
[![Sponsor](https://img.shields.io/badge/%E2%99%A5-Sponsor-db2777)](https://github.com/sponsors/jmleclercq)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-10b981)](CONTRIBUTING.md)

### Every ancestor had a front door. Go and see it.

## [▶ Try the live demo](https://jmleclercq.github.io/geneoatlas/?demo)

[📦 Latest release](https://github.com/jmleclercq/geneoatlas/releases/latest)

</div>

Genealogy software tells you *when* your ancestors lived. **GeneoAtlas shows you their life as a journey**: the village where they were born, the street where they opened a shop, the town where they ended their days. Load your GEDCOM file and walk through it on a map.

The demo follows the Martels, an invented family of 29 people: bakers in Paris, fishermen in Brittany, winegrowers in Alsace, dockers in Genoa and a pastry cook who left for New York. Their portraits are AI-generated: these people do not exist.

## See it

![An address, then and now: your photo of the shop above today’s street](docs/images/address.jpg)
*An address, then and now: your photo of the shop above today’s street*

![The journey of a life](docs/images/journey.jpg)
*The journey of a life*

| ![Ancestors coloured by branch](docs/images/lineage.jpg) | ![Where the family was most numerous](docs/images/towns.jpg) |
|:---:|:---:|
| Ancestors coloured by branch | Where the family was most numerous |

<p align="center"><img src="docs/images/phone.jpg" alt="On a phone" width="260"><br><em>On a phone</em></p>

<sub>Maps © OpenStreetMap contributors, OpenFreeMap. Old photographs: Eugène Atget, public domain ([credits](public/demo/CREDITS.md)).</sub>

## What it does

- 🚶 **Life journeys**, animated, with a little walking character
- 🌳 **Lineages**: ancestors coloured by branch, generation by generation
- 🏘️ **Family towns**: where your people were, year after year
- 🏠 **Addresses**: aerial view or house front of today, saved in one click
- 📷 **Your photos** of houses and shops, tied to their address
- 🔎 **Clues in your notes** turned into places for you to confirm
- ✏️ **Corrections and homes** anywhere in the world, with a to-do list for your genealogy software
- 🔁 **Re-import** your updated file: what you carried over leaves the list, the rest stays
- 📁 **Your work stays yours**: in the browser or in a folder of your choice
- 🎨 **Three themes** and your own · 🌍 English, French, Spanish and your own
- 📱 **Computer and phone**

## Private by design

No account, no server of ours. Your GEDCOM file and your photos stay on your device, and living people are hidden by default. To draw the map, some things do leave it:

- place names and addresses, sent to the [IGN](https://geoservices.ign.fr), [Nominatim](https://nominatim.openstreetmap.org) and [Photon](https://photon.komoot.io) geocoders
- positions of the places on screen, sent to IGN (aerial views), Panoramax (street photos) and Wikimedia Commons
- map tiles from [OpenFreeMap](https://openfreemap.org), pictures linked in your GEDCOM
- other image sites only when you click their link

A browser can erase its stored data: choose a work folder, or save your work to a file (Folder button).

## Status

GeneoAtlas is young. Its GEDCOM reader has been run on **more than a hundred public GEDCOM files** from various genealogy programs, but genealogy files are wonderfully diverse and **there are surely errors left**. Address pictures are richest in France; elsewhere they depend on what Wikimedia Commons and Panoramax hold.

## Help wanted

- 🧪 **Test it with your own file** and [tell us what went wrong](https://github.com/jmleclercq/geneoatlas/issues/new/choose) (never attach a real GEDCOM: describe, or make up a small example)
- 🌍 **Translate it**: one JSON file
- 🎨 **Draw a theme**: one JSON file
- ⭐ Star the project if it helped you meet an ancestor

How: [CONTRIBUTING.md](CONTRIBUTING.md).

## Run it yourself

Requires Node.js 22 or later.

```bash
npm install
npm run dev     # development server
npm test
npm run build   # static site in dist/
```

Served this way on your computer, the application can save your work into a folder of your choice (**📁 Folder** button), whatever the browser. With `--host`, other devices can open the application but cannot write into that folder.

## Documentation

[Specifications](docs/SPECIFICATIONS.md) · [Architecture](docs/ARCHITECTURE.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE) © jmleclercq. Free for your family research, study, associations, schools and public institutions. **Commercial use is not permitted**; for that, ask the author.
