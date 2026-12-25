# GeneoAtlas

**English** · [Français](README.fr.md) · [Español](README.es.md)

Explore your family tree on a map.

## Features
- Import a GEDCOM file and locate its places
- Animated life journey of each person, on foot, on horseback, by train, car, boat or plane
- Ancestors coloured by branch
- Towns where your family was most numerous
- Addresses found in your notes, for you to confirm
- Photos of houses and shops, taken or added on the spot
- Enriched GEDCOM and photos to take back to your genealogy software
- English, French, Spanish · light, dark and parchment themes

## Privacy
There is no server and no account. Your GEDCOM file and photos stay in your browser. These requests do leave your device:
- place names, sent to find their position (only when you ask): French ones to the [IGN geocoder](https://geoservices.ign.fr), the others to [Nominatim](https://nominatim.openstreetmap.org), and to [Photon](https://photon.komoot.io) as a last resort
- map tiles from [OpenFreeMap](https://openfreemap.org) and IGN
- the position of the place on screen, sent to Wikimedia Commons to show views around it, and pictures linked in your GEDCOM
- the addresses of the place on screen, sent to the IGN and Nominatim geocoders, and their positions, sent to IGN (aerial views), Panoramax (street photos) and Wikimedia Commons
- address searches (only when you ask), and other image sites only when you click their link

Living people are hidden by default. Make backups: a browser can erase its stored data.

## Run it locally
Requires Node.js 22 or later.

```bash
npm install
npm run dev     # development server
npm test
npm run build   # static site in dist/
```

Served this way on your computer, the application can save your work into a folder of your choice (**📁 Folder** button), whatever the browser. With `--host`, other devices can open the application but cannot write into that folder.

## Contribute
Translations only need one JSON file, and themes too: see [CONTRIBUTING.md](CONTRIBUTING.md). Specifications: [docs/SPECIFICATIONS.md](docs/SPECIFICATIONS.md).

Never attach a real GEDCOM file to an issue: it contains personal data.
