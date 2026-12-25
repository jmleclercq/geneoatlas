# GeneoAtlas

**English** · [Français](README.fr.md) · [Español](README.es.md)

Explore your family tree on a map.

## Features
- Import a GEDCOM file and locate its places
- Animated life journey of each person, on foot, on horseback, by train, car, boat or plane
- Ancestors coloured by branch
- Towns where your family was most numerous
- Photos of houses and shops, taken or added on the spot
- English, French, Spanish · light, dark and parchment themes

## Privacy
There is no server and no account. Your GEDCOM file and photos stay in your browser. These requests do leave your device:
- place names, sent to [Photon](https://photon.komoot.io) to find their position (only when you ask)
- map tiles from [OpenFreeMap](https://openfreemap.org) and IGN
- image searches on Wikimedia Commons, and pictures linked in your GEDCOM (only when you ask)

Living people are hidden by default. Make backups: a browser can erase its stored data.

## Run it locally
Requires Node.js 22 or later.

```bash
npm install
npm run dev     # development server
npm test
npm run build   # static site in dist/
```

## Contribute
Translations only need one JSON file, and themes too: see [CONTRIBUTING.md](CONTRIBUTING.md). Specifications: [docs/SPECIFICATIONS.md](docs/SPECIFICATIONS.md).

Never attach a real GEDCOM file to an issue: it contains personal data.
