# GeneoAtlas — specifications (version 1)

French version: [SPECIFICATIONS.fr.md](SPECIFICATIONS.fr.md)

## Purpose
Explore a family tree on a map, from a GEDCOM file supplied by the user.

## Audience and devices
- Any genealogist: GEDCOM 5.5.1 and 7, whatever software produced it.
- Computer and phone, same application.
- Interface in English, French and Spanish; more languages through a JSON file.

## Architecture
- Installable web application (PWA), no server, no account.
- The GEDCOM file and photos stay on the device.
- What leaves the device: place names (geocoding), map areas viewed (tiles), image searches.
- Public demo on GitHub Pages with a fictitious family.

## Features
- **Import:** drag and drop or file choice; geocoding with a report of doubtful or missing places; manual correction; coordinates from the file are used when present.
- **Life journey:** animated trip and timeline; only birth, dated homes, marriage and death draw the route (children’s births are listed; occupations have no place); homes can be added anywhere in the world with an address search or a click on the map; a walking character follows the route. It is an illustration, not a genealogical fact.
- **Lineage:** all ancestors of a person, coloured by grandparent branch; branch and generation filters.
- **Towns:** proportional bubbles and ranking, period filter, each person counted once per town.
- **Places and photos:** people and events per place, exact address, photos loaded by the user, GEDCOM picture links, worldwide picture search (Wikimedia Commons nearby and by name, Google Images, Delcampe, Flickr, Europeana), one picture of each address today: the house front from street photos, else an aerial view (France); no historical maps in this version, street view link.
- **Living people:** hidden by default. Presumed living: no death or burial record, and born less than 100 years ago or no way to estimate it.
- **Appearance:** light, dark and parchment themes; custom themes from a JSON file.
- **Persistence:** everything is kept in the browser; backup and restore through a file, which is also how to move between devices.

- **Corrections:** places and addresses of events can be corrected; nothing is guessed in the exported file.
- **Work folder:** enriched GEDCOM (original plus corrections, nothing removed), photos and backup; ZIP export everywhere, automatic folder when run locally (any browser) or on Chrome and Edge.

## Out of scope
Online sharing, editing relationships, names or dates.

## Later
Trips following today's roads, animated migrations, historical map overlays, PDF or video export, GEDCOM attached files, ANSEL encoding.
