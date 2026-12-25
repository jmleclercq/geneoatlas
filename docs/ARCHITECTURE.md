# Architecture

French version: [ARCHITECTURE.fr.md](ARCHITECTURE.fr.md)

A static web application written in TypeScript, with no framework, built by Vite. The map is drawn by MapLibre GL.
There is no application server: the only server code is an optional helper for the work folder, on your own computer.

## Modules

| File | Role |
|---|---|
| `src/main.ts` | Screens, state and user actions |
| `src/gedcom.ts` | Reads GEDCOM 5.5.1 and 7, dates included (French Republican calendar too) |
| `src/model.ts` | Life journey, ancestors, places, living people |
| `src/notes.ts` | Finds residences and birth places in notes |
| `src/sheet.ts` | Height of the panel on a phone |
| `scripts/make-demo.mjs` | Writes the demonstration family, its portraits and its photo list (`public/demo*`) |
| `.github/workflows/pages.yml` | Publishes the demonstration to GitHub Pages (skipped while the repository is private) |
| `src/geo.ts` | Geocoding and address search, distances, route curve |
| `src/around.ts` | Pictures of one address: matching, aerial view, street photo |
| `src/map.ts` | Map, markers, walking character |
| `src/store.ts` | Browser storage (IndexedDB) |
| `src/backup.ts` | Backup file and restore |
| `src/report.ts` | List of the user's changes, to enter in their software |
| `src/reimport.ts` | Comparison with a newer file: people, events, carried over / to carry over / to check |
| `src/export.ts` | Names and writing of the work folder files |
| `src/folder.ts`, `server/workfolder.ts` | Work folder |
| `src/i18n.ts`, `src/theme.ts` | Languages and themes, one JSON file each |
| `src/dom.ts` | Element builder |

## Data

The GEDCOM text is kept as imported and parsed again after each change. What the user does is stored beside it,
never inside it:

- `edits`: corrections of an event of the file (place, address, position, date), keyed by owner and event number;
- `added`: homes and birth places added by the user;
- `dismissed`: note suggestions set aside;
- `geo`: positions already found for place names;
- photos, in their own store.

The work folder gets these as a list (`geneoatlas-notes.md`). No GEDCOM file is written: genealogy software may
duplicate or damage data when importing a rewritten one. The folder holds that list, `media/`, a short explanation
and `geneoatlas-data/` (backup, daily copies); files left by earlier versions are moved there.

After the corrections, writings of the same town are given one name (`harmonisePlaces`): same town name, and no
part of one contradicting the other. When an event has an address but no place, the town is taken from the address.

## Rules of the route

Birth, dated homes, marriage and death draw it. Children's births, burials, occupations and undated events do not.
A position attached to an address wins for that step; the town position is used otherwise.

## External services

| Service | Sent | When |
|---|---|---|
| IGN geocoder, Nominatim, Photon | place names | "Locate places" |
| IGN geocoder, Nominatim | addresses | address search, or panel showing an address |
| OpenFreeMap | map area | always |
| IGN aerial pictures, Panoramax | position of an address | panel showing an address |
| Wikimedia Commons | position, street and town names | panel showing a place |
| Sites of pictures linked in the GEDCOM | picture request | panel of that person |
| Google, Delcampe, Flickr, Europeana | place or address | only on click |

## Security

- GEDCOM content is untrusted: elements are built with `h()`, never `innerHTML`.
- The work folder helper only answers the local computer (address, `Host` and `Origin` checks, custom header),
  writes allowed file names in a visible folder of the home directory, outside the project.
- The development server refuses to serve GEDCOM files, backups and `.env`.

## Tests

`npm test` (Vitest) covers reading, journey rules, address matching, export, language files and the work folder
helper. It does not cover the screens themselves.
