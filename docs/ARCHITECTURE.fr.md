# Architecture

Version anglaise : [ARCHITECTURE.md](ARCHITECTURE.md)

Application web statique écrite en TypeScript, sans framework, construite avec Vite. La carte est dessinée par MapLibre GL.
Il n'y a pas de serveur d'application : le seul code serveur est une aide facultative pour le dossier de travail, sur votre ordinateur.

## Modules

| Fichier | Rôle |
|---|---|
| `src/main.ts` | Écrans, état et actions de l'utilisateur |
| `src/gedcom.ts` | Lecture des GEDCOM 5.5.1 et 7, dates comprises (calendrier républicain aussi) |
| `src/model.ts` | Parcours de vie, ancêtres, lieux, personnes vivantes |
| `src/notes.ts` | Repère domiciles et lieux de naissance dans les notes |
| `src/sheet.ts` | Hauteur du panneau sur téléphone |
| `scripts/make-demo.mjs` | Écrit la famille de démonstration, ses portraits et la liste de ses photos (`public/demo*`) |
| `.github/workflows/pages.yml` | Publie la démonstration sur GitHub Pages (ignoré tant que le dépôt est privé) |
| `src/geo.ts` | Géocodage et recherche d'adresse, distances, courbe du trajet |
| `src/around.ts` | Images d'une adresse : concordance, vue aérienne, photo de rue |
| `src/map.ts` | Carte, repères, petit personnage |
| `src/store.ts` | Stockage du navigateur (IndexedDB) |
| `src/backup.ts` | Fichier de sauvegarde et restauration |
| `src/report.ts` | Liste des modifications à reporter dans le logiciel |
| `src/reimport.ts` | Comparaison avec un fichier plus récent : personnes, événements, reporté / à reporter / à vérifier |
| `src/export.ts` | Noms et écriture des fichiers du dossier de travail |
| `src/folder.ts`, `server/workfolder.ts` | Dossier de travail |
| `src/i18n.ts`, `src/theme.ts` | Langues et thèmes, un fichier JSON chacun |
| `src/dom.ts` | Construction des éléments |

## Données

Le texte du GEDCOM est conservé tel qu'importé et relu après chaque changement. Ce que fait l'utilisateur est rangé
à côté, jamais dedans :

- `edits` : corrections d'un événement du fichier (lieu, adresse, position, date), repérées par propriétaire et numéro d'événement ;
- `added` : domiciles et lieux de naissance ajoutés ;
- `dismissed` : suggestions de notes écartées ;
- `geo` : positions déjà trouvées pour les noms de lieux ;
- les photos, dans leur propre réserve.

Le dossier de travail reçoit tout cela sous forme de liste (`geneoatlas-notes.md`). Aucun GEDCOM n'est écrit : un
logiciel peut dupliquer ou abîmer des données en important un fichier réécrit. Le dossier contient cette liste,
`media/`, un court mode d'emploi et `geneoatlas-data/` (sauvegarde, copies du jour) ; les fichiers laissés par les
versions précédentes y sont déplacés.

Après les corrections, les écritures d'une même commune reçoivent un seul nom (`harmonisePlaces`) : même nom de
commune, et rien dans l'une qui contredise l'autre. Quand un événement a une adresse mais pas de lieu, la commune est tirée de l'adresse.

## Règles du trajet

La naissance, les domiciles datés, le mariage et le décès le dessinent. Les naissances d'enfants, les inhumations,
les professions et les événements sans date non. La position d'une adresse l'emporte pour l'étape ; sinon celle de la commune.

## Services extérieurs

| Service | Envoyé | Quand |
|---|---|---|
| Géocodeur IGN, Nominatim, Photon | noms de lieux | « Situer les lieux » |
| Géocodeur IGN, Nominatim | adresses | recherche d'adresse, ou panneau affichant une adresse |
| OpenFreeMap | zone de carte | toujours |
| Vues aériennes IGN, Panoramax | position d'une adresse | panneau affichant une adresse |
| Wikimedia Commons | position, noms de rue et de ville | panneau affichant un lieu |
| Sites des images liées dans le GEDCOM | demande d'image | panneau de la personne |
| Google, Delcampe, Flickr, Europeana | lieu ou adresse | au clic seulement |

## Sécurité

- Le contenu du GEDCOM n'est pas fiable : les éléments sont construits avec `h()`, jamais avec `innerHTML`.
- L'aide du dossier de travail ne répond qu'à l'ordinateur local (contrôle de l'adresse, de `Host`, d'`Origin`, en-tête
  dédié), et n'écrit que des noms de fichiers prévus, dans un dossier visible du répertoire personnel, hors du projet.
- Le serveur de développement refuse de servir les GEDCOM, les sauvegardes et `.env`.

## Tests

`npm test` (Vitest) couvre la lecture, les règles du trajet, la concordance des adresses, l'export, les fichiers de
langue et l'aide du dossier de travail. Il ne couvre pas les écrans eux-mêmes.
