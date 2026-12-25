# GeneoAtlas — specifications (version 1)

French version: [SPECIFICATIONS.fr.md](SPECIFICATIONS.fr.md)

## Purpose
Explore a family tree on a map, from a GEDCOM file supplied by the user.

## Audience and devices
- Any genealogist: GEDCOM 5.5.1 and 7, whatever software produced it.
- Computer and phone, same application.
- Interface in English, French and Spanish; more languages through a JSON file.

## Technical form
Installable web application (PWA), no server, no account; the GEDCOM file and photos stay on the device. Details: [ARCHITECTURE.md](ARCHITECTURE.md). The public demo is published to GitHub Pages on each update, once the repository is public; `?demo` opens it directly.

The version number, linked to its release notes, is shown on the welcome screen and at the bottom of the menu.

### Demonstration
- An invented family of 29 people, AI-generated portraits, said so on screen (never photographs of real people presented as ancestors), real Paris addresses with photographs by Eugène Atget (public domain, credited).
- The pictures of the demonstration are read from the site: they are never written into the user's data. A returning visitor sees the current demonstration.

## Features

### Import
- Drag and drop or file choice.
- Places are located on request, with a report of doubtful or missing ones and manual correction on the map. Coordinates found in the file are used. A town is only ever matched with a town or a hamlet, never with a street or a building bearing its name; the other names of a town are tried too (the one in brackets, the old French spellings of Flemish towns). The order of the place fields declared by the file (Heredis, Ancestris) is followed: a hamlet or street is read as an address. Accents are read in UTF-8, UTF-16, ANSEL and Windows encodings. Several writings of one town are grouped under one name (the file is not changed) and listed in the notes to unify them at the source. The list of places is folded into three groups: to be located, to be checked, located. The place being looked at stands out on the map, with its name. The menu opens above the panels and closes on a click elsewhere or with Escape.
- Residences and birth places written in the notes are suggested, for the user to confirm.

### Life journey
- Search a person; timeline, and a little walking character following the route. It is an illustration, not a genealogical fact.
- The route is drawn by birth, dated homes, marriage and death. A child’s birth is listed but moves nobody; a burial does not either. Events without a date are listed apart until they get one.
- Occupations have no place: where someone worked is recorded as a home.
- Homes can be added anywhere in the world, with an address search or a click on the map. The name of a place smaller than a town (hamlet, district, resort) is kept.
- The place, address and date of an event from the file can be corrected.

### Lineage
All ancestors of a person, coloured by grandparent branch; one branch can be isolated, and generations limited.

### Towns
Proportional bubbles and ranking, up to a chosen year, each person counted once per town.

### Places and photos
- The panel opens as soon as a person is chosen. On a journey it only shows that person’s addresses and photos; elsewhere, each address is listed with the people it belongs to.
- One picture of each address as it is today: the front of the house when a street photo shows it, else an aerial view (France). No historical maps in this version.
- An address is only matched when both street and town agree; anything else is reported as not found.
- Photos are loaded by the user (no capture button). The view of an address can be saved in one click: it joins the photos and the work folder, keeps its credit, and cannot be saved twice. Once saved, it is shown only once, among the photos of the address; the greyed mention stays.
- Pictures linked in the GEDCOM, Wikimedia Commons (around the place, and by town name), links to Google Images, Delcampe, Flickr, Europeana and a street view.

### Living people
Hidden by default. Presumed living: no death or burial record, and born less than 100 years ago or no way to estimate it.

### Appearance
Light, dark and parchment themes; custom themes from a JSON file.

### Saving and reuse
- The user chooses where to work, a folder on the computer or the browser only: asked once when a first GEDCOM is opened (only where a folder is possible), shown by the button at the top, and changeable there at any time; leaving the folder erases nothing in it.
- A picture is never attached by picking a name in a list: a picture of an address concerns those who lived there, one added from a journey concerns that person, the others are pictures of the town. On a journey with an address, the only button to add a photo is the one of that address.
- Everything is also kept in the browser. Saving and resuming are in the Folder window: without a work folder, the work can be saved to one file and resumed, also on another device; with a folder, saving is automatic and only resuming is offered.
- Work folder: the list of changes to enter by hand in the genealogy software (Markdown, one box per change), and photos; the application’s own files (backups) are kept apart in `geneoatlas-data/`, with a short explanation file. The notes and that file are written in the language of the interface, and rewritten when it changes. The application never writes a GEDCOM file. ZIP export everywhere; automatic folder when run locally (any browser) or on Chrome and Edge.

### Importing a newer file
- A first import has nothing to compare with: the file name and date are noted. An identical file, the demonstration or another genealogy (fewer than one person in five found) trigger no comparison.
- Otherwise people are found even when renumbered or renamed, then their events, even when others were inserted.
- An address written before the town (`[address] - Town`, as Geneanet does) is recognised. In the notes, a couple follows one of the spouses.
- Photos attached in the software: the comparison window asks whether to remove them all from the list; the Folder window does it too, or puts them back. Nothing is added under the photos.
- **Carried over**: what the file now holds leaves the list (home, correction, photo whose file name it cites). The exact position is kept for the map.
- **To carry over**: the rest is kept, and stays in the notes file.
- **To check**: another date or address in the file, a home with another year, an event or person not found. Nothing is applied without an answer; these points stay available from the Folder button and appear in the notes.
- Before comparing, the work is copied to `geneoatlas-data/geneoatlas-backup.before-import.json` and the old list to `geneoatlas-notes-previous.md`. The notes file names its GEDCOM, date and tally.
- Nothing guessed by the application is written in the exported files.

### Files of any quality
The application accepts sparse files (names and a few places) as well as detailed ones: addresses with or without a place, structured or free, any number of residences.

### Limits of this version
- Some old files write “Of, Town” (“native of”): “Of” is then taken for the name of the town.
- A text typed in a place field that is not a place (a date, a remark) is treated as one. It is to be corrected in the genealogy software.

### Reading the map
- The view is framed in the part of the screen left free by the panels.
- Points that would hide one another are grouped: the numbers of a journey are written together, other points say how many more they stand for; a click zooms in to tell them apart.
- The lineage starts from the person looked at on their journey, never from a masked living person.

### Panels
- On the right: the address, the user’s photos of that address then its automatic views, then the other photos; other pictures (Wikimedia, external sites) and the people who passed there are folded. They are open when there is no address to show (pictures) or outside a journey (people).
- A picture of the GEDCOM is shown only when its file belongs to one person: a file shared by several is a placeholder.
- The list of places opens when there is nothing to fix, and can be searched.

### Welcome and phone
- The welcome screen puts the user’s file first and says what leaves the device. Resuming earlier work is offered apart.
- On a phone the panel has a handle: three heights, by dragging or tapping it.
- A button brings back the whole view of the map.

## Out of scope
Online sharing, editing relationships or names.

## Later
Historical maps and aerial photos of the time of each event, routes following today’s roads, animated migrations, PDF or video export, GEDCOM attached files.
