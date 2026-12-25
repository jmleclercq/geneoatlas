import { sheetHandle } from './sheet';
import './style.css';
import { version } from '../package.json';
import { zipSync } from 'fflate';
import { buildBackup, download, importBackup } from './backup';
import { BACKUP, BEFORE_IMPORT, DATA, slug, type WorkFile } from './export';
import { compare, familyKey, keyOf } from './reimport';
import { buildReport, describeReview } from './report';
import { browserTarget, serverStatus, serverTarget, setServerFolder, type ServerStatus, type Target } from './folder';
import { fileButton, h } from './dom';
import { decode, parseGedcom, parseDate, toGedcomDate, typedDate } from './gedcom';
import { arc, GEOCODER_HOSTS, geocode, searchAddress, type LonLat } from './geo';
import { viewId, aerialUrl, frontPhoto, localityOf, locateAddress, streetWords, words } from './around';
import { addLocale, lang, locales, preferredLang, setLang, t } from './i18n';
import { MapView, type Line, type Pin } from './map';
import { suggestPlaces, type Suggestion } from './notes';
import { ancestors, byPlace, defaultRoot, isLiving, journey, originOf, yearOf, townName, harmonisePlaces, readable, photoAddress, ownPictures } from './model';
import { allPhotos, deletePhoto, emptySettings, loadFolder, loadSettings, putPhoto, saveFolder, saveSettings, shrink, type Photo, type Review, type Settings } from './store';
import { addTheme, applyTheme, currentTheme, initTheme, themes } from './theme';
import type { Family, LifeEvent, Person, Tree } from './types';

type View = 'life' | 'lineage' | 'towns' | 'places';

const BRANCH_COLOURS = ['#4f46e5', '#0d9488', '#ea580c', '#db2777'];
const NEUTRAL = '#64748b';
const THIS_YEAR = new Date().getFullYear();

let settings: Settings = emptySettings();
let tree: Tree | undefined;
/** `demo` marks the pictures of the demonstration family: shown from the site, never stored. */
let photos: (Photo & { url: string; demo?: boolean })[] = [];
let view: View = 'life';
let personId = '';
let step = Infinity;
let branch: number | undefined;
let maxGeneration = Infinity;
let until = THIS_YEAR;
let showLiving = false;
let openPlace: string | undefined;
let picking: string | undefined;
let geocoding: { done: number; total: number } | undefined;
let message = '';
/** Where to return after jumping to a person from somewhere else. */
let back: { view: View; place?: string } | undefined;
let shown = '';
/** Event being corrected. */
let editing: string | undefined;
/** Person whose right panel has been opened automatically. */
let panelFor = '';
/** Each writing of a place in the file or the additions, and the one the application uses. */
let placeAlias = new Map<string, string>();
/** Groups of the place list that are unfolded. */
const folded = new Map<string, boolean>();
/** Address form waiting for a click on the map. */
let pointing: ((at: LonLat) => void) | undefined;
/** Exact position of the selected step, to look for pictures around the house. */
let focus: LonLat | undefined;
const townPictures = new Map<string, HTMLElement[]>();
const addressBlocks = new Map<string, HTMLElement>();
/** Where work is saved on disk; `locked` means it needs a click before being written again. */
let target: Target | undefined;
let folderState: 'none' | 'ready' | 'locked' | 'error' = 'none';
/** Where the user chose to work, in this browser: in a folder, or in the browser only. */
const storageChoice = () => localStorage.getItem('storage');
/** True while the folder window puts that question. */
let asking = false;
let server: ServerStatus | undefined;
let handle: FileSystemDirectoryHandle | undefined;

const app = document.querySelector<HTMLElement>('#app')!;
const mapBox = h('div', { id: 'map' });
const header = h('header');
const side = h('aside', { id: 'side', class: 'card' });
const placePanel = h('aside', { id: 'place', class: 'card' });
const welcome = h('div', { id: 'welcome' });
const folderDialog = h('dialog', { id: 'folder', class: 'card' });
const reviewDialog = h('dialog', { id: 'review', class: 'card' });
let showReview = false;
/** Photos still listed as to be attached, asked about once after an import. */
let askPhotos = 0;
const overview = h('button', { id: 'overview', class: 'card', onclick: () => { map?.stop(); step = Infinity; renderSide(true); } });
const grip = h('button', { id: 'grip' });
app.append(mapBox, header, side, placePanel, overview, grip, welcome, folderDialog, reviewDialog);
sheetHandle(grip);
let map: MapView | undefined;

/* ---------- data helpers ---------- */

const save = async () => {
  await saveSettings(settings);
  syncSoon();
};

/** Not awaited: some browsers (Firefox) ask the user and only answer once they have. */
const keepStorage = () => { navigator.storage?.persist?.().catch(() => {}); };

const hidden = (): Set<string> =>
  new Set(!tree || showLiving ? [] : [...tree.people.values()].filter((p) => isLiving(tree!, p)).map((p) => p.id));

const nameOf = (id: string | undefined, hide = hidden()) => {
  const p = tree?.people.get(id ?? '');
  return !p ? '' : hide.has(p.id) ? t('living.person') : p.name;
};

/** A position set by hand wins over the file, which wins over the geocoder. */
function coordsOf(e: LifeEvent): LonLat | undefined {
  if (e.precise && e.coords) return e.coords;
  const entry = e.place ? settings.geo[e.place] : undefined;
  return entry?.status === 'manual' ? entry.coords : e.coords ?? entry?.coords;
}

function allEvents(): LifeEvent[] {
  if (!tree) return [];
  return [...tree.people.values(), ...tree.families.values()].flatMap((x) => x.events);
}

function placeCoords(): Map<string, LonLat | undefined> {
  const out = new Map<string, LonLat | undefined>();
  // The position of a town comes from town-level records; an address only fills the gap.
  for (const e of allEvents()) if (e.place) out.set(e.place, out.get(e.place) ?? (e.precise ? undefined : coordsOf(e)));
  for (const e of allEvents()) if (e.place && !out.get(e.place)) out.set(e.place, coordsOf(e) ?? settings.geo[e.place]?.coords);
  return out;
}


/* ---------- places found in notes ---------- */

/** Reads the file again, then applies the user's corrections and additions. */
/** Gives every writing of a town the same name. The file itself is left as it is. */
function harmonise() {
  const events = allEvents().filter((e) => e.place);
  const rank = (place: string) => ({ manual: 0, ok: 1 } as Record<string, number>)[settings.geo[place]?.status ?? ''] ?? 2;
  placeAlias = harmonisePlaces(events.map((e) => e.place!), rank);
  for (const e of events) {
    const name = placeAlias.get(e.place!)!;
    // A hamlet written before the town would be lost: keep it as the address.
    const hamlet = /^\s*\[([^\]]+)\]\s*-/.exec(e.place!)?.[1];
    if (hamlet && name !== e.place) e.address ??= hamlet;
    e.place = name;
  }
}

function rebuild() {
  const parsed = parseGedcom(settings.gedcom!);
  tree = parsed;
  const correct = (key: string, events: LifeEvent[]) => events.forEach((e, i) => {
    e.ref = `${key}#${i}`;
    const edit = settings.edits[e.ref];
    if (!edit || e.type === 'occupation') return;
    if (edit.place && edit.place !== e.place) { e.place = edit.place; e.coords = undefined; }
    if (edit.address) e.address = edit.address;
    if (edit.coords) { e.coords = edit.coords; e.precise = true; }
    if (edit.date) Object.assign(e, parseDate(edit.date));
  });
  for (const family of parsed.families.values()) correct(familyKey(family), family.events);
  for (const person of parsed.people.values()) {
    correct(keyOf(person), person.events);
    settings.added[keyOf(person)]?.forEach((a, i) => {
      const birth = a.type === 'birth' ? person.events.find((e) => e.type === 'birth') : undefined;
      if (birth) {
        birth.address = a.address;
        birth.place ??= a.place;
        if (a.coords) { birth.coords = a.coords; birth.precise = true; }
        return;
      }
      person.events.push({
        type: a.type, place: a.place, address: a.address, year: a.year,
        sort: a.year ? a.year * 10000 : 0, notes: a.note, added: i, coords: a.coords, precise: !!a.coords,
      });
    });
  }
  harmonise();
}

function changed() {
  rebuild();
  save();
  render();
}

interface HomeValues { place: string; address?: string; year?: number; coords?: LonLat; date?: string }

/** Town, address and year, with a worldwide address search or a click on the map to set the exact position. */
/** A home takes a year; an event from the file takes a full date and may have no town. */
function homeForm(initial: Partial<HomeValues>, isHome: boolean, onSave: (v: HomeValues) => void, extra: Node[] = []) {
  let coords = initial.coords;
  const town = h('input', { type: 'text', list: 'known-places', value: initial.place ?? '' });
  const address = h('input', { type: 'text', value: initial.address ?? '' });
  const year = h('input', { type: 'text', inputmode: 'numeric', value: initial.year ? String(initial.year) : '' });
  const date = h('input', { type: 'text', value: initial.date ?? '', placeholder: t('edit.dateFormat') });
  const status = h('p', { class: 'muted small' }, coords ? `📍 ${t('home.exact')}` : '');
  const results = h('div');
  // A position belongs to the text it was found for.
  const forget = () => { coords = undefined; status.textContent = ''; };
  town.addEventListener('input', forget);
  address.addEventListener('input', forget);
  const setExact = (at: LonLat) => { coords = at; status.textContent = `📍 ${t('home.exact')}`; results.replaceChildren(); };

  const search = async () => {
    const query = [address.value, town.value].map((x) => x.trim()).filter(Boolean).join(', ');
    if (!query) return;
    results.replaceChildren(h('p', { class: 'muted' }, '…'));
    try {
      const hits = await searchAddress(query, lang);
      results.replaceChildren(...(hits.length ? hits.map((hit) => h('button', { class: 'row', onclick: () => {
        // Reuse the spelling of the file when the town is already known.
        const known = [...placeCoords().keys()].find((x) => townName(x).toLowerCase() === hit.town.toLowerCase());
        const locality = localityOf(town.value, hit.town, hit.label);
        if (locality && !address.value.trim()) address.value = locality;
        town.value = known ?? [hit.town, hit.country].filter(Boolean).join(', ');
        setExact(hit.coords);
        map?.flyTo(hit.coords, true);
      } }, hit.label)) : [h('p', { class: 'muted' }, t('home.noResult'))]));
    } catch {
      results.replaceChildren(h('p', { class: 'muted' }, t('geo.error')));
    }
  };

  return h('div', { class: 'suggestion home-form' },
    h('datalist', { id: 'known-places' }, [...placeCoords().keys()].sort().map((x) => h('option', { value: x }))),
    h('label', { class: 'field' }, t('notes.town'), town),
    h('label', { class: 'field' }, t('notes.address'), address),
    isHome ? h('label', { class: 'field' }, t('notes.year'), year) : h('label', { class: 'field' }, t('edit.date'), date),
    h('div', { class: 'actions' },
      h('button', { class: 'btn alt', onclick: search }, `🔍 ${t('home.search')}`),
      h('button', { class: 'btn alt', onclick: () => {
        pointing = setExact;
        status.textContent = t('home.clickMap');
      } }, `📍 ${t('places.pick')}`)),
    results, status,
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => {
        if (isHome && !town.value.trim()) { town.focus(); return; }
        const typed = date.value.trim();
        // An untouched date keeps what the file says, including words such as "about".
        const changedDate = typed !== (initial.date ?? '') ? toGedcomDate(typed) : undefined;
        if (typed !== (initial.date ?? '') && typed && !changedDate) { date.focus(); return; }
        editing = undefined;
        pointing = undefined;
        onSave({
          place: town.value.trim(), address: address.value.trim() || undefined,
          year: Number(year.value) || undefined, coords, date: changedDate,
        });
      } }, t('edit.save')),
      h('button', { class: 'btn alt', onclick: () => { editing = undefined; pointing = undefined; renderSide(false); } }, t('action.close')),
      ...extra));
}

function editForm(person: Person, e: LifeEvent) {
  if (e.added !== undefined) {
    const list = settings.added[keyOf(person)];
    return homeForm({ ...list[e.added], coords: list[e.added].coords }, true, (v) => {
      list[e.added!] = { ...list[e.added!], ...v };
      changed();
    });
  }
  const ref = e.ref!;
  const reset = settings.edits[ref] ? [h('button', { class: 'btn alt', onclick: () => {
    delete settings.edits[ref];
    editing = undefined;
    changed();
  } }, t('edit.reset'))] : [];
  const initial = { place: e.place, address: e.address, coords: e.precise ? e.coords : undefined, date: typedDate(e.sort) };
  return homeForm(initial, false, ({ place, address, coords, date }) => {
    const previous = settings.edits[ref];
    // What is shown may be a harmonised name: only record what the user actually changed.
    settings.edits[ref] = {
      place: place && place !== e.place ? place : previous?.place,
      address: address !== e.address ? address : previous?.address,
      coords, date: date ?? previous?.date,
    };
    changed();
  }, reset);
}

const editKey = (e: LifeEvent) => (e.added !== undefined ? `added#${e.added}` : e.ref);

/** ✏️ on the events that have a place of their own, 🗑 on the homes added by the user. */
function editButtons(person: Person, e: LifeEvent) {
  if (e.type === 'childBirth' || e.type === 'occupation') return [];
  return [
    h('button', { class: 'mode', title: t('edit.title'), 'aria-label': t('edit.title'), onclick: () => { editing = editKey(e); renderSide(false); } }, '✏️'),
    e.added !== undefined && h('button', { class: 'mode', title: t('notes.remove'), 'aria-label': t('notes.remove'), onclick: () => {
      settings.added[keyOf(person)].splice(e.added!, 1);
      changed();
    } }, '🗑'),
  ];
}

/* ---------- work folder and export ---------- */

const photoFile = (p: { place: string; uid?: string; id?: number; blob: Blob }) =>
  `media/${slug(townName(p.place))}-${p.uid ?? p.id}.${p.blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg'}`;

/** Record ids of the file, with the key under which the user's work on each record is stored. */
const ownerKeys = () => new Map<string, string>([
  ...[...tree!.people.values()].map((p) => [p.id, keyOf(p)] as [string, string]),
  ...[...tree!.families.values()].map((f) => [f.id, familyKey(f)] as [string, string]),
]);

async function notesText(named: (Photo & { file: string })[]) {
  const keys = ownerKeys();
  return buildReport({
    original: parseGedcom(settings.gedcom!),
    edits: settings.edits, added: settings.added, t, source: settings.source, review: settings.review,
    keyOf: (id) => keys.get(id)!,
    places: placeAlias,
    photos: named.flatMap((p) => {
      const home = photoAddress(p, byPlace(tree!, new Set()).get(placeAlias.get(p.place) ?? p.place) ?? []);
      return home ? home.people.map((x) => ({ ...p, person: keyOf(x) })) : [p];
    }),
  });
}

async function workFiles(): Promise<WorkFile[]> {
  const named = (await allPhotos()).map((p) => ({ ...p, file: photoFile(p) }));
  const notes = await notesText(named);
  const previous = settings.previousNotes;
  return [
    ...(previous ? [{ path: 'geneoatlas-notes-previous.md', blob: new Blob(['\uFEFF', previous]) }] : []),
    { path: 'geneoatlas-notes.md', blob: new Blob(['\uFEFF', notes]) },
    { path: 'geneoatlas-README.txt', blob: new Blob(['\uFEFF', t('export.readme')]) },
    ...named.map((p) => ({ path: p.file, blob: p.blob })),
    { path: BACKUP, blob: await buildBackup(settings) },
  ];
}

async function exportZip() {
  const entries: Record<string, Uint8Array> = {};
  for (const f of await workFiles()) entries[f.path] = new Uint8Array(await f.blob.arrayBuffer());
  download(new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: 'application/zip' }),
    `geneoatlas-${new Date().toISOString().slice(0, 10)}.zip`);
}

let syncTimer = 0;
let writing = Promise.resolve();

/** The demo family is never written over someone's work. */
function syncSoon() {
  if (!target || folderState === 'locked' || !tree || settings.demo) return;
  const to = target;
  clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    writing = writing.then(async () => {
      try {
        await to.write(await workFiles());
        if (target === to) folderState = 'ready';
      } catch {
        if (target === to) folderState = 'error';
      }
      renderHeader();
      renderFolder();
    });
  }, 800);
}

type Picker = (options: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
type Permitted = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
};
const picker = (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;

/** Starts saving into a folder, after making sure earlier work there is not lost by mistake. */
async function connect(next: Target) {
  const previous = await next.readBackup();
  if (previous) {
    if (confirm(t('folder.load'))) {
      // If it cannot be read, leave the folder untouched.
      if (!(await restore(new File([previous], 'backup.json'), false))) return false;
    } else if (!tree || settings.demo || !confirm(t('folder.overwrite'))) return false;
    await next.write([{ path: `${DATA}/geneoatlas-backup.previous.json`, blob: previous }]);
  }
  target = next;
  folderState = 'ready';
  localStorage.setItem('storage', 'folder');
  syncSoon();
  return true;
}

async function chooseServerFolder(path: string) {
  try {
    server = await setServerFolder(path);
    // This browser remembers that it may write there.
    if (await connect(serverTarget(server.path!))) localStorage.setItem('workfolder', server.path!);
  } catch {
    alert(t('folder.refused'));
  }
  render();
}

async function chooseBrowserFolder() {
  let chosen: FileSystemDirectoryHandle;
  try {
    chosen = await picker!({ mode: 'readwrite' });
  } catch {
    return; // cancelled
  }
  if (await connect(browserTarget(chosen))) {
    handle = chosen;
    await saveFolder(chosen);
  }
  render();
}

/** Browsers ask again for the permission after a restart, on a click. */
async function reconnectFolder() {
  if ((await (handle as Permitted).requestPermission?.({ mode: 'readwrite' })) !== 'granted') return;
  folderState = 'ready';
  syncSoon();
  renderHeader();
  renderFolder();
}

/** Stops writing into the folder. Nothing in it is erased. */
function useBrowserOnly() {
  localStorage.setItem('storage', 'browser');
  clearTimeout(syncTimer);
  target = undefined;
  folderState = 'none';
  render();
  renderFolder();
}

async function findFolder() {
  server = await serverStatus();
  if (storageChoice() === 'browser') {
    if (!server && picker) handle = await loadFolder();
    return;
  }
  if (server) {
    if (!server.path) return;
    target = serverTarget(server.path);
    // Another browser, or cleared data: ask before writing over the folder's content.
    folderState = localStorage.getItem('workfolder') === server.path ? 'ready' : 'locked';
  } else if (picker && (handle = await loadFolder())) {
    target = browserTarget(handle);
    folderState = (await (handle as Permitted).queryPermission?.({ mode: 'readwrite' })) === 'granted' ? 'ready' : 'locked';
  }
}

function renderFolder() {
  if (!folderDialog.open) return;
  const close = h('button', { class: 'close', 'aria-label': t('action.close'), onclick: () => folderDialog.close() }, '✕');
  if (asking) {
    folderDialog.replaceChildren(close,
      h('h2', {}, t('storage.question')),
      h('button', { class: 'btn wide', onclick: () => {
        asking = false;
        if (server) renderFolder(); else chooseBrowserFolder();
      } }, `📁 ${t('storage.folder')}`),
      h('p', { class: 'muted small' }, t('storage.folderHint')),
      h('button', { class: 'btn alt wide', onclick: () => { folderDialog.close(); useBrowserOnly(); } }, `💾 ${t('storage.browser')}`),
      h('p', { class: 'muted small' }, t('storage.browserHint')));
    return;
  }
  const waiting = settings.review?.length;
  const mine = photos.filter((p) => !p.demo);
  const listed = mine.filter((p) => !p.reported).length;
  const parts: (Node | string)[] = [
    close,
    h('h2', {}, `📁 ${t('folder.title')}`),
    waiting ? h('button', { class: 'btn wide', onclick: () => { folderDialog.close(); openReview(); } }, `⚠️ ${t('review.open', { n: waiting })}`) : '',
    h('p', {}, target ? t(`folder.${folderState}`, { name: target.name }) : t('folder.none')),
  ];
  if (settings.demo) parts.push(h('p', { class: 'notice' }, t('folder.demo')));
  if (server) {
    const path = h('input', { type: 'text', value: server.path ?? server.suggestion });
    const choose = [
      h('label', { class: 'field' }, t('folder.path'), path),
      h('button', { class: 'btn wide', onclick: () => chooseServerFolder(path.value) }, t('folder.use')),
      h('p', { class: 'muted small' }, t('folder.server')),
    ];
    if (folderState === 'ready') parts.push(foldable('folder-change', t('folder.change'), false, choose));
    else parts.push(...choose);
  } else if (picker) {
    parts.push(
      folderState === 'locked' || folderState === 'error'
        ? h('button', { class: 'btn wide', onclick: reconnectFolder }, t('folder.reconnect')) : '',
      h('button', { class: 'btn wide', onclick: chooseBrowserFolder }, t('menu.folder')));
  } else {
    parts.push(h('p', { class: 'muted' }, t('folder.unsupported')));
  }
  parts.push(
    foldable('folder-content', t('folder.what'), false, [h('p', { class: 'muted small' }, t('folder.content'))]),
    // A file to carry away is only needed when nothing is saved automatically.
    tree && (folderState !== 'ready' || settings.demo)
      ? h('button', { class: 'btn alt wide', onclick: saveToFile }, t('folder.save')) : '',
    fileButton(t('folder.resume'), '.json', (f) => { folderDialog.close(); restore(f); }, 'btn alt wide'),
    tree ? h('button', { class: 'btn alt wide', onclick: exportZip }, t('menu.export')) : '',
    listed ? h('button', { class: 'btn alt wide', onclick: () => carryPhotos() }, t('photos.done', { n: listed })) : '',
    !listed && mine.length ? h('button', { class: 'btn alt wide', onclick: () => carryPhotos(false) }, t('photos.back')) : '',
    // What leaving the folder does is said on the button itself, when pointed at.
    target ? h('button', { class: 'btn alt wide', title: t('storage.leaveHint'), onclick: useBrowserOnly }, `💾 ${t('storage.leave')}`) : '');
  folderDialog.replaceChildren(...parts);
}

async function saveToFile() {
  download(await buildBackup(settings), `geneoatlas-backup-${new Date().toISOString().slice(0, 10)}.json`);
}

function openFolder() {
  asking = false;
  folderDialog.showModal();
  renderFolder();
}

/** Every note about a person, with the year of the event it is attached to. */
function notesAbout(person: Person): { text: string; year?: number; label?: string }[] {
  const families = person.fams.flatMap((id) => tree!.families.get(id) ?? []);
  return [
    ...person.notes.map((text) => ({ text })),
    ...families.flatMap((f) => f.notes.map((text) => ({ text }))),
    ...[person, ...families].flatMap((x) => x.events)
      .filter((e) => e.notes && e.added === undefined)
      .map((e) => ({ text: e.notes!, year: e.year, label: t(`event.${e.type}`) })),
  ];
}

const suggestionId = (person: Person, s: Suggestion) => `${keyOf(person)}|${s.sentence}`;

function suggestionsFor(person: Person): Suggestion[] {
  const known = [...placeCoords().keys()];
  const done = new Set(settings.added[keyOf(person)]?.map((a) => a.note));
  const seen = new Set<string>();
  return notesAbout(person)
    .flatMap((n) => suggestPlaces(n.text, known, n.year))
    .filter((s) => {
      const id = suggestionId(person, s);
      if (seen.has(id) || done.has(s.sentence) || settings.dismissed.includes(id)) return false;
      seen.add(id);
      return true;
    });
}

function suggestionCard(person: Person, s: Suggestion) {
  const field = (label: string, value: string, extra: Record<string, unknown> = {}) => {
    const input = h('input', { type: 'text', value, ...extra });
    return { input, row: h('label', { class: 'field' }, label, input) };
  };
  const town = field(t('notes.town'), s.place ?? '', { list: 'known-places' });
  const address = field(t('notes.address'), s.address ?? '');
  const year = field(t('notes.year'), s.year ? String(s.year) : '', { inputmode: 'numeric' });
  return h('div', { class: 'suggestion' },
    h('blockquote', {}, s.sentence),
    town.row, address.row, year.row,
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => {
        const place = town.input.value.trim();
        if (!place) { town.input.focus(); return; }
        (settings.added[keyOf(person)] ??= []).push({
          type: s.kind, place, address: address.input.value.trim() || undefined,
          year: Number(year.input.value) || undefined, note: s.sentence,
        });
        changed();
      } }, t('notes.add')),
      h('button', { class: 'btn alt', onclick: () => {
        settings.dismissed.push(suggestionId(person, s));
        save();
        renderSide(false);
      } }, t('notes.dismiss'))));
}

function openPerson(id: string, place?: string) {
  map?.stop();
  back = { view, place: openPlace };
  personId = id;
  view = 'life';
  openPlace = undefined;
  panelFor = '';
  const at = place ? stopsOf(tree!.people.get(id)!).findIndex((s) => s.event.place === place) : -1;
  step = at < 0 ? Infinity : at;
  render();
}

function goBack() {
  const to = back!;
  back = undefined;
  map?.stop();
  view = to.view;
  openPlace = to.place;
  render();
}

/* ---------- loading ---------- */

function useTree(text: string): boolean {
  if (!parseGedcom(text).people.size) return false;
  settings.gedcom = text;
  rebuild();
  const current = tree!;
  if (!settings.root || !current.people.has(settings.root)) settings.root = defaultRoot(current);
  // Start with the closest visible ancestor of the root person.
  const hide = hidden();
  personId = ancestors(current, settings.root!).find((a) => !hide.has(a.person.id))?.person.id
    ?? [...current.people.keys()].find((id) => !hide.has(id)) ?? settings.root!;
  step = Infinity;
  openPlace = undefined;
  return true;
}

async function openGedcom(text: string, demo = false, name = '') {
  const unchanged = settings.gedcom === text;
  // What is compared with a newer file, and kept as it was before touching anything.
  const previous = settings.gedcom && !settings.demo && tree && !demo && !unchanged
    ? {
      tree: parseGedcom(settings.gedcom),
      notes: await notesText((await allPhotos()).map((p) => ({ ...p, file: photoFile(p) }))),
      backup: await buildBackup(settings),
    }
    : undefined;
  const previousRoot = settings.root;
  settings.root = undefined;
  if (!useTree(text)) { settings.root = previousRoot; message = t('error.empty'); render(); return; }
  // A first import has nothing to compare with: the file is only noted.
  if (previous) await carryOver(previous, name);
  else if (!demo && !(unchanged && settings.source)) settings.source = { name: name || 'GEDCOM', date: new Date().toLocaleDateString(lang) };
  settings.demo = demo;
  back = undefined;
  message = '';
  keepStorage();
  await save();
  await reloadPhotos();
  render();
}

/** Compares the user's work with the newer file, after keeping a copy of it as it was. */
async function carryOver(previous: { tree: Tree; notes: string; backup: Blob }, name: string) {
  const result = compare(previous.tree, parseGedcom(settings.gedcom!), settings, await allPhotos());
  settings.source = { name: name || 'GEDCOM', date: new Date().toLocaleDateString(lang) };
  // Another genealogy: the work stays as it is, for when the first file comes back.
  if (!result) return;
  const worked = result.done + result.pending + result.settings.review!.length > 0;
  if (worked) {
    if (target && folderState === 'ready') await target.write([{ path: BEFORE_IMPORT, blob: previous.backup }]).catch(() => {});
    settings.previousNotes = previous.notes;
    settings.source.done = result.done;
    settings.source.pending = result.pending;
  }
  Object.assign(settings, result.settings);
  for (const photo of result.photos) await putPhoto(photo);
  rebuild();
  askPhotos = (await allPhotos()).filter((p) => !p.reported).length;
  if (worked || askPhotos) showReview = true;
}

/** Keeps the user's version, or gives it up. */
function answer(item: Review, keep: boolean) {
  if (keep && item.type === 'conflict' && item.ref) settings.edits[item.ref] = { ...settings.edits[item.ref], ...item.edit, carried: false };
  if (keep && item.type === 'home' && item.owner && item.home) (settings.added[item.owner] ??= []).push(item.home);
  if (!keep && item.type === 'lostPerson' && item.owner) {
    delete settings.added[item.owner];
    Object.keys(settings.edits).filter((ref) => ref.startsWith(`${item.owner}#`)).forEach((ref) => delete settings.edits[ref]);
  }
  // What the user keeps is one more change to carry over.
  if (keep && settings.source?.pending !== undefined) settings.source.pending++;
  settings.review = settings.review!.filter((x) => x.id !== item.id
    && !(!keep && item.type === 'lostPerson' && x.type === 'lostPerson' && x.owner === item.owner));
  changed();
  renderReview();
}

/** All at once: the software now has the pictures, the notes stop listing them. */
async function carryPhotos(reported = true) {
  for (const photo of await allPhotos()) if (!!photo.reported !== reported) await putPhoto({ ...photo, reported });
  askPhotos = 0;
  await reloadPhotos();
  syncSoon();
  renderPlace();
  renderReview();
  renderFolder();
}

function renderReview() {
  if (!reviewDialog.open) return;
  const items = settings.review ?? [];
  const { done, pending } = settings.source ?? {};
  reviewDialog.replaceChildren(
    h('button', { class: 'close', 'aria-label': t('action.close'), onclick: () => reviewDialog.close() }, '✕'),
    h('h2', {}, t('review.title')),
    done === undefined ? '' : h('p', {}, t('review.summary', { done, pending: pending ?? 0 })),
    h('p', { class: 'muted small' }, items.length ? t('review.intro', { n: items.length }) : t('review.none')),
    askPhotos ? h('div', { class: 'doubt' },
      h('strong', {}, t('photos.question', { n: askPhotos })),
      h('p', { class: 'muted small' }, t('photos.hint')),
      h('button', { class: 'btn alt', onclick: () => carryPhotos() }, t('photos.all')),
      h('button', { class: 'btn alt', onclick: () => { askPhotos = 0; renderReview(); } }, t('photos.keep'))) : '',
    ...items.map((item) => {
      const { title, reason, mine, file } = describeReview(item, t);
      const choice = item.type === 'conflict' || item.type === 'home';
      return h('div', { class: 'doubt' },
        h('strong', {}, title),
        h('p', { class: 'muted small' }, reason),
        mine ? h('p', { class: 'small' }, `${t('review.mine')} : ${mine}`) : '',
        file ? h('p', { class: 'small' }, `${t('review.file')} : ${file}`) : '',
        choice ? h('button', { class: 'btn alt', onclick: () => answer(item, true) }, t('review.keepMine')) : '',
        h('button', { class: 'btn alt', onclick: () => answer(item, false) }, t(choice ? 'review.keepFile' : 'review.drop')));
    }),
    h('p', { class: 'muted small' }, t('review.where')));
}

function openReview() {
  if (!reviewDialog.open) reviewDialog.showModal();
  renderReview();
}

async function openFile(file: File) {
  try {
    await openGedcom(decode(new Uint8Array(await file.arrayBuffer())), false, file.name);
  } catch {
    message = t('error.file');
    render();
    return;
  }
  // Ask once where to keep the work, when a folder is possible and none is chosen yet.
  if (tree && !message && !settings.demo && !storageChoice() && !target && (server || picker)) {
    openFolder();
    asking = true;
    renderFolder();
  }
  if (showReview) { showReview = false; openReview(); }
}

const openDemo = async () => openGedcom(await (await fetch('demo.ged')).text(), true);

async function reloadPhotos() {
  photos.forEach((p) => URL.revokeObjectURL(p.url));
  photos = (await allPhotos()).map((p) => ({ ...p, url: URL.createObjectURL(p.blob) }));
  if (!settings.demo) return;
  try {
    const list: { place: string; address: string; caption: string; file: string }[] = await (await fetch('demo/photos.json')).json();
    photos.push(...list.map(({ file, ...p }) => ({ ...p, url: file, blob: new Blob(), demo: true })));
  } catch {
    // The demonstration goes on without its photographs.
  }
}

async function restore(file: File, ask = true): Promise<boolean> {
  if (ask && tree && !confirm(t('confirm.restore'))) return false;
  let done = true;
  try {
    settings = await importBackup(file);
    await reloadPhotos();
    tree = undefined;
    if (settings.gedcom) useTree(settings.gedcom);
    message = '';
  } catch {
    message = t('error.file');
    done = false;
  }
  render();
  syncSoon();
  return done;
}

async function loadJson(file: File, use: (data: unknown) => void) {
  try {
    use(JSON.parse(await file.text()));
  } catch {
    alert(t('error.file'));
  }
  render();
}

async function locatePlaces(retry = false) {
  if (geocoding) return;
  const pending = [...placeCoords()]
    .filter(([name, c]) => retry
      ? ['uncertain', 'notfound'].includes(settings.geo[name]?.status ?? '')
      : !c && !settings.geo[name])
    .map(([name]) => name);
  geocoding = { done: 0, total: pending.length };
  message = '';
  renderSide(false);
  let failed = 0;
  let inARow = 0;
  for (const place of pending) {
    try {
      settings.geo[place] = await geocode(place, lang);
      await save();
      inARow = 0;
    } catch {
      failed++;
      if (++inARow >= 4) { failed = pending.length - geocoding.done; break; } // the services are down
    }
    geocoding.done++;
    renderSide(false);
    await new Promise((r) => setTimeout(r, 1000)); // be gentle with free services
  }
  if (failed) message = t('geo.partial', { n: failed });
  geocoding = undefined;
  render();
}

/* ---------- common widgets ---------- */

const pin = (label: string | number, colour?: string) =>
  h('div', { class: 'pin', style: colour ? `background:${colour}` : undefined }, label);

const placePin = (place: string, at: LonLat, el: HTMLElement): Pin => {
  el.title = readable(place);
  el.dataset.name = readable(place);
  el.dataset.place = place;
  // On a journey several homes share a town: the timeline already tells which one is chosen.
  el.classList.toggle('here', view !== 'life' && place === openPlace);
  el.addEventListener('click', (e) => { e.stopPropagation(); showPlace(place); });
  return { at, el };
};

function select(options: [string, string][], value: string, onPick: (v: string) => void, label: string) {
  const el = h('select', { 'aria-label': label, onchange: () => onPick(el.value) },
    options.map(([v, text]) => h('option', { value: v, selected: v === value }, text)));
  return el;
}

function personSearch(current: string, onPick: (id: string) => void) {
  const hide = hidden();
  const labels = new Map<string, string>();
  for (const p of tree!.people.values()) {
    if (hide.has(p.id)) continue;
    const year = yearOf(p, 'birth', 'baptism');
    let label = year ? `${p.name} (${year})` : p.name;
    while (labels.has(label)) label += ' ·';
    labels.set(label, p.id);
  }
  const input = h('input', {
    type: 'search', list: 'people', placeholder: t('search.person'), value: '', 'aria-label': t('search.person'),
    onchange: () => { const id = labels.get(input.value); if (id && id !== current) onPick(id); },
  });
  return [input, h('datalist', { id: 'people' }, [...labels.keys()].sort().map((l) => h('option', { value: l })))];
}

/* ---------- views ---------- */

interface Stop { event: LifeEvent; at?: LonLat; from?: LonLat }

/**
 * A child's birth does not say the parent moved there, a burial is not part of a life, and an event
 * without a date cannot be placed between two others: none of them draws the route.
 */
const onRoute = (e: LifeEvent) =>
  e.type !== 'childBirth' && e.type !== 'burial' && (e.year !== undefined || e.type === 'birth' || e.type === 'death');

/** Events that wait for a date; occupations are listed under the name. */
const isUndated = (e: LifeEvent) => e.year === undefined && !['birth', 'death', 'burial', 'childBirth', 'occupation'].includes(e.type);

function stopsOf(person: Person): Stop[] {
  let previous: LonLat | undefined;
  return journey(tree!, person, hidden()).filter((e) => e.type !== 'occupation' && !isUndated(e)).map((event) => {
    const at = coordsOf(event);
    const stopAt: Stop = { event, at };
    if (onRoute(event) && at) {
      if (previous && (at[0] !== previous[0] || at[1] !== previous[1])) stopAt.from = previous;
      previous = at;
    }
    return stopAt;
  });
}

const trail = (stops: Stop[], upTo: number, colour: string): Line[] =>
  stops.slice(0, upTo + 1).filter((s) => s.from).map((s) => ({ coords: arc(s.from!, s.at!), color: colour }));

const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#4f46e5';

function lifeView(fit: boolean) {
  const hide = hidden();
  let person = tree!.people.get(personId);
  if (!person || hide.has(person.id)) {
    person = [...tree!.people.values()].find((p) => !hide.has(p.id));
    personId = person?.id ?? '';
  }
  if (!person) {
    // A file with few dates can have everyone presumed living: say so rather than show an empty panel.
    side.append(h('p', { class: 'notice' }, t('living.all')),
      h('button', { class: 'btn', onclick: () => { showLiving = true; render(); } }, t('living.show')));
    map?.setPins([]);
    map?.setLines([]);
    return;
  }

  const stops = stopsOf(person);
  step = Math.max(0, Math.min(step, stops.length - 1));
  const birth = yearOf(person, 'birth', 'baptism');
  const death = yearOf(person, 'death', 'burial');

  const rows = stops.map((s, i) => editing && editKey(s.event) === editing ? editForm(person!, s.event) : h('div', { class: i === step ? 'row on' : 'row' },
    h('button', { class: 'year', onclick: () => goTo(i) }, s.event.year ?? '—'),
    h('button', { class: 'grow', onclick: () => goTo(i) },
      t(`event.${s.event.type}`), s.event.detail ? ` · ${s.event.detail}` : '',
      s.event.relative ? ` · ${nameOf(s.event.relative, hide)}` : '',
      s.event.deduced ? h('span', { class: 'tag', title: t('life.deducedHint') }, t('life.deduced')) : '',
      h('br'), h('span', { class: 'muted' }, s.event.place ? readable(s.event.place) : t('life.noplace')),
      s.event.address ? h('span', { class: 'muted block' }, `🏠 ${s.event.address}`) : ''),
    ...editButtons(person!, s.event)));

  function goTo(i: number) {
    map?.stop();
    step = i;
    renderSide(false);
    const { at, event } = stops[i];
    focus = event.precise ? at : undefined;
    if (at) map?.flyTo(at, !!focus);
    if (event.place) showPlace(event.place);
  }

  const events = journey(tree!, person, hide);
  const jobs = events.filter((e) => e.type === 'occupation');
  const undated = events.filter(isUndated);
  // Show something on the right as soon as a person is chosen (on a phone it would hide the map).
  if (panelFor !== person.id) {
    panelFor = person.id;
    focus = undefined;
    const first = stops[step]?.event.place && step < stops.length - 1 ? stops[step]
      : stops.find((s) => s.event.type === 'residence' && s.event.place) ?? stops.find((s) => s.event.place);
    openPlace = innerWidth >= 760 ? first?.event.place : undefined;
  }
  const notes = notesAbout(person);
  const suggestions = suggestionsFor(person);
  const summary = h('div', { class: 'person-head' },
    back ? h('button', { class: 'btn alt', onclick: goBack }, `← ${back.place ? townName(back.place) : t(`nav.${back.view}`)}`) : '',
    h('h2', {}, person.name),
    h('p', { class: 'muted' }, birth || death ? `${birth ?? '?'} – ${death ?? ''}` : ''));

  const link = hidden().has(person.id) ? undefined : pictureLinks(person)[0];
  const face = link ? h('img', { class: 'face', src: link, alt: '', title: settings.demo ? t('demo.generated') : undefined, referrerpolicy: 'no-referrer', onerror: () => face!.remove() }) : undefined;
  side.append(
    ...personSearch(person.id, (id) => { map?.stop(); back = undefined; personId = id; step = Infinity; render(); }),
    face ? h('div', { class: 'identity' }, face, h('div', {}, summary)) : summary,
    ...jobs.map((j) => h('p', {}, `💼 ${j.detail ?? t('event.occupation')}`,
      h('span', { class: 'muted' }, j.year ? ` · ${j.year}` : ''))),
    h('h3', {}, t('life.title')),
    ...(stops.length ? rows : [h('p', { class: 'muted' }, t('life.empty'))]),
    h('div', { class: 'timeline-actions' },
      stops.some((s) => s.from) ? h('button', { class: 'btn', onclick: () => play(stops) }, `▶ ${t('life.play')}`) : '',
      editing === 'new'
        ? ''
        : h('button', { class: 'btn alt', onclick: () => { editing = 'new'; renderSide(false); } }, `➕ ${t('home.add')}`)),
    editing === 'new'
      ? homeForm({}, true, (v) => {
          (settings.added[keyOf(person!)] ??= []).push({ type: 'residence', note: '', ...v });
          changed();
        })
      : '',
  );
  if (undated.length) {
    side.append(h('h3', {}, t('home.undated')), h('p', { class: 'muted small' }, t('home.undatedHelp')),
      ...undated.map((e) => editing && editKey(e) === editing ? editForm(person!, e) : h('div', { class: 'row' },
        h('button', { class: 'grow', onclick: () => e.place && showPlace(e.place) }, t(`event.${e.type}`),
          e.relative ? ` · ${nameOf(e.relative, hide)}` : '',
          h('span', { class: 'muted block' }, e.place ? readable(e.place) : t('life.noplace')),
          e.address ? h('span', { class: 'muted block' }, `🏠 ${e.address}`) : ''),
        ...editButtons(person!, e))));
  }
  if (suggestions.length) {
    side.append(h('details', { class: 'block-details', open: true },
      h('summary', {}, t('notes.found', { n: suggestions.length })),
      h('datalist', { id: 'known-places' }, [...placeCoords().keys()].sort().map((x) => h('option', { value: x }))),
      ...suggestions.map((s) => suggestionCard(person!, s))));
  }
  if (notes.length) {
    side.append(h('details', { class: 'block-details' },
      h('summary', {}, t('life.notes')),
      ...notes.map((n) => h('p', { class: 'note-text' }, n.label ? h('strong', {}, `${n.label} — `) : '', n.text))));
  }
  drawJourney(stops);
  if (fit) map?.fit(stops.flatMap((s) => (s.at && onRoute(s.event) ? [s.at] : [])));
}

function drawJourney(stops: Stop[]) {
  map?.setLines(trail(stops, step, accent()));
  const seen = new Set<string>();
  const pins: Pin[] = [];
  for (const s of stops) {
    if (!s.at || !s.event.place || !onRoute(s.event) || seen.has(String(s.at))) continue;
    seen.add(String(s.at));
    const number = pin(pins.length + 1);
    number.dataset.number = String(pins.length + 1);
    pins.push(placePin(s.event.place, s.at, number));
  }
  map?.setPins(pins);
}

function play(stops: Stop[]) {
  map?.stop();
  const first = stops.findIndex((s) => s.at);
  const next = (i: number) => {
    step = i;
    renderSide(false);
    const n = stops.findIndex((s, j) => j > i && s.from);
    if (n < 0) { step = stops.length - 1; renderSide(false); return; }
    const s = stops[n];
    step = n - 1;
    renderSide(false);
    if (openPlace && s.event.place) { focus = s.event.precise ? s.at : undefined; showPlace(s.event.place); }
    map?.travel(s.from!, s.at!, trail(stops, n - 1, accent()), accent(), () => next(n));
  };
  map?.fit(stops.flatMap((s) => (s.at && onRoute(s.event) ? [s.at] : [])));
  next(first);
}

/**
 * The lineage follows the person looked at on their journey. It is kept when that person already
 * belongs to it, unless its starting person is masked.
 */
function lineageRoot(hide: Set<string>) {
  const line = ancestors(tree!, settings.root!);
  const masked = hide.has(settings.root!);
  const seen = tree!.people.get(personId);
  if (seen && !hide.has(seen.id) && ancestors(tree!, seen.id).length > 1 && (masked || !line.some((a) => a.person.id === seen.id))) {
    return seen.id;
  }
  return masked ? line.find((a) => !hide.has(a.person.id))?.person.id ?? settings.root! : settings.root!;
}

function lineageView(fit: boolean) {
  const hide = hidden();
  if (hide.has(settings.root!)) settings.root = lineageRoot(hide);
  const all = ancestors(tree!, settings.root!).filter((a) => a.generation > 0);
  const deepest = Math.max(1, ...all.map((a) => a.generation));
  const limit = Math.min(maxGeneration, deepest);
  const shown = all.filter((a) => !hide.has(a.person.id) && a.generation <= limit && (branch === undefined || a.branch === branch));
  const colour = (b?: number) => (b === undefined ? NEUTRAL : BRANCH_COLOURS[b]);

  const slider = h('input', {
    type: 'range', min: 1, max: deepest, value: limit, 'aria-label': t('lineage.generations', { n: limit }),
    onchange: () => { maxGeneration = Number(slider.value); renderSide(); },
  });
  const branches = [0, 1, 2, 3].flatMap((b) => {
    const head = all.find((a) => a.generation === 2 && a.branch === b);
    if (!head) return [];
    return [h('button', { class: branch === b ? 'row on' : 'row', onclick: () => { branch = branch === b ? undefined : b; renderSide(); } },
      h('span', { class: 'dot', style: `background:${colour(b)}` }),
      hide.has(head.person.id) ? t('living.person') : head.person.surname || head.person.name)];
  });

  side.append(
    ...personSearch(settings.root!, (id) => { settings.root = id; branch = undefined; maxGeneration = Infinity; save(); renderSide(); }),
    h('h2', {}, t('lineage.title', { name: nameOf(settings.root, hide) })),
    h('h3', {}, t('lineage.branches')), ...branches,
    h('h3', {}, t('lineage.generations', { n: limit })), slider,
    h('h3', {}, t('lineage.count', { n: shown.length })),
    ...shown.map((a) => h('button', { class: 'row', onclick: () => openPerson(a.person.id) },
      h('span', { class: 'dot', style: `background:${colour(a.branch)}` }),
      h('span', {}, a.person.name, h('br'),
        h('span', { class: 'muted' }, `${t('lineage.generation', { n: a.generation })} · ${readable(originOf(a.person)?.place ?? t('life.noplace'))}`)))),
  );

  const lines: Line[] = [];
  const pins = new Map<string, Pin>();
  const points: LonLat[] = [];
  const byId = new Map(all.map((a) => [a.person.id, a]));
  for (const a of shown) {
    const origin = originOf(a.person);
    const at = origin && coordsOf(origin);
    if (!origin || !at) continue;
    points.push(at);
    const kid = byId.get(a.childId!)?.person ?? tree!.people.get(a.childId!);
    const kidOrigin = kid && !hide.has(kid.id) ? originOf(kid) : undefined;
    const to = kidOrigin && coordsOf(kidOrigin);
    if (to && (to[0] !== at[0] || to[1] !== at[1])) lines.push({ coords: arc(at, to), color: colour(a.branch) });
    pins.set(`${origin.place}|${a.branch}`, placePin(origin.place!, at, pin(a.generation, colour(a.branch))));
  }
  map?.setLines(lines);
  map?.setPins([...pins.values()]);
  if (fit) map?.fit(points);
}

function townsView(fit: boolean) {
  const body = h('div');
  const title = h('h3', {}, t('towns.until', { year: until }));
  const events = allEvents().flatMap((e) => (e.year ? [e.year] : []));
  const first = events.length ? events.reduce((a, b) => Math.min(a, b)) : 1600;

  const fill = (refit: boolean) => {
    title.textContent = t('towns.until', { year: until });
    const coords = placeCoords();
    const top = [...byPlace(tree!, hidden(), until >= THIS_YEAR ? Infinity : until)]
      .map(([place, mentions]) => ({ place, n: new Set(mentions.map((m) => m.person.id)).size }))
      .sort((a, b) => b.n - a.n || a.place.localeCompare(b.place));
    body.replaceChildren(...top.map(({ place, n }) => h('button', { class: 'row', onclick: () => showPlace(place) },
      h('span', { class: 'year' }, n),
      h('span', { class: 'grow' }, townName(place), h('span', { class: 'bar', style: `width:${(100 * n) / top[0].n}%` })))));
    map?.setLines([]);
    map?.setPins(top.flatMap(({ place, n }) => {
      const at = coords.get(place);
      if (!at) return [];
      const size = 24 + 44 * Math.sqrt(n / top[0].n);
      return [placePin(place, at, h('div', { class: 'bubble', style: `width:${size}px;height:${size}px` }, n))];
    }));
    if (refit) map?.fit(top.flatMap(({ place }) => coords.get(place) ? [coords.get(place)!] : []));
  };

  const slider = h('input', {
    type: 'range', min: first, max: THIS_YEAR, value: until, 'aria-label': t('towns.title'),
    oninput: () => { until = Number(slider.value); fill(false); },
  });
  side.append(h('h2', {}, t('towns.title')), title, slider, body);
  fill(fit);
}

const plainText = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

function placesView(fit: boolean) {
  const rows = [...placeCoords()].map(([place, at]) => {
    const entry = settings.geo[place];
    const status = entry?.status === 'manual' ? 'manual' : entry?.status ?? (at ? 'ok' : 'pending');
    return { place, at, entry, status };
  }).sort((a, b) => a.place.localeCompare(b.place));

  const set = (place: string, value: Settings['geo'][string]) => { settings.geo[place] = value; save(); renderSide(); };
  const line = ({ place, at, entry, status }: (typeof rows)[number]) => h('div', { class: 'place-row' },
    h('button', { class: 'row', onclick: () => { if (at) map?.flyTo(at); showPlace(place); } },
      h('span', {}, readable(place),
        status === 'ok' ? '' : h('span', { class: `muted block status-${status}` }, t(`places.${status}`), entry?.label && status === 'uncertain' ? ` → ${entry.label}` : ''))),
    status !== 'ok' && h('div', { class: 'actions' },
      h('button', { class: 'btn alt', onclick: () => { picking = place; renderSide(false); } }, t('places.pick')),
      h('button', { class: 'btn alt', onclick: async () => {
        const query = prompt(t('places.searchPrompt', { place: readable(place) }), readable(place));
        if (!query) return;
        try { set(place, await geocode(query, lang)); } catch { alert(t('geo.error')); }
      } }, t(status === 'pending' ? 'places.find' : 'places.search')),
      status === 'uncertain' && h('button', { class: 'btn alt', onclick: () => set(place, { ...entry!, status: 'ok' }) }, t('places.confirm'))));

  const groups = [
    { id: 'pending', statuses: ['pending'] },
    { id: 'doubtful', statuses: ['notfound', 'uncertain'] },
    { id: 'located', statuses: ['manual', 'ok'] },
  ];
  const nothingToFix = rows.every((r) => r.status === 'ok' || r.status === 'manual');
  const boxes = groups.flatMap(({ id, statuses }) => {
    const members = rows.filter((r) => statuses.includes(r.status));
    if (!members.length) return [];
    const lines = members.map((r) => ({ name: plainText(r.place), el: line(r) }));
    const box = foldable(id, `${t(`places.group.${id}`)} (${members.length})`, id !== 'located' || nothingToFix, [
      id === 'doubtful' ? h('button', { class: 'btn alt wide', onclick: () => locatePlaces(true) }, t('places.retry')) : '',
      ...lines.map((l) => l.el),
    ]);
    return [{ id, box, lines, openByDefault: id !== 'located' || nothingToFix }];
  });
  const search = h('input', {
    type: 'search', placeholder: t('places.filter'), 'aria-label': t('places.filter'),
    oninput: () => {
      const wanted = plainText(search.value);
      for (const { id, box, lines, openByDefault } of boxes) {
        let found = 0;
        for (const l of lines) { l.el.hidden = !l.name.includes(wanted); if (!l.el.hidden) found++; }
        box.hidden = !found;
        box.open = wanted ? true : folded.get(id) ?? openByDefault;
      }
    },
  });
  side.append(h('h2', {}, t('places.title')), search, ...boxes.map((x) => x.box));

  map?.setLines([]);
  map?.setPins(rows.flatMap((r) => (r.at ? [placePin(r.place, r.at, pin('•'))] : [])));
  if (fit) map?.fit(rows.flatMap((r) => (r.at ? [r.at] : [])));
}

/**
 * The pictures of a person that can be shown: web links of the file, and the drawings shipped with
 * the demonstration. A file path of someone's own computer cannot be read by a web page.
 */
function pictureLinks(person: Person) {
  return ownPictures(tree!, person).flatMap((m) => {
    if (/^https?:\/\//i.test(m)) return [m.replace(/^http:/i, 'https:')];
    return settings.demo && /^demo\/portraits\/\w+\.(jpg|svg)$/.test(m) ? [m] : [];
  });
}

/* ---------- place panel ---------- */

async function updatePhoto({ url: _, ...photo }: Photo & { url: string }) {
  await putPhoto(photo);
  syncSoon();
}

/** A part of a panel that can be folded; `load` runs the first time it is open. */
function foldable(id: string, title: string, openByDefault: boolean, children: (Node | string)[], load?: () => void) {
  let loaded = false;
  const fill = () => { if (box.open && !loaded) { loaded = true; load?.(); } };
  const box: HTMLDetailsElement = h('details', { class: 'block-details', open: folded.get(id) ?? openByDefault },
    h('summary', {}, title), ...children);
  box.querySelector('summary')!.addEventListener('click', () => folded.set(id, !box.open));
  box.addEventListener('toggle', fill);
  fill();
  return box;
}

function showPlace(place: string) {
  openPlace = place;
  renderPlace();
}

/** Images of one address; anything that cannot be tied to it is left out. */
function addressPictures(address: string, place: string, exact?: LonLat, owner?: string) {
  const key = `${address}|${place}|${exact ?? ''}|${owner ?? ''}|${lang}`;
  const known = addressBlocks.get(key);
  if (known) { markSaved(known); return known; }
  const block = h('div', {}, h('p', { class: 'muted small' }, t('address.loading')));
  addressBlocks.set(key, block);

  const figure = (src: string, href: string, caption: string, kind = '') => {
    const box = h('figure', { class: kind });
    const img = h('img', { src, alt: caption, referrerpolicy: 'no-referrer', onerror: () => box.remove() });
    box.append(h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, img), h('figcaption', { class: 'muted small' }, caption));
    return box;
  };

  /** The main view of an address can be kept: it becomes one of the user's photos. */
  const keepable = (src: string, href: string, caption: string, aerial = false) => {
    const box = figure(src, href, caption, aerial ? 'aerial' : '');
    box.append(h('button', { class: 'btn alt wide keep', 'data-view': viewId(src), onclick: (click: Event) => {
      (click.currentTarget as HTMLButtonElement).disabled = true;
      keepView(src, aerial, { place, caption: `${address} · ${caption}`, uid: viewId(src), person: owner, address });
    } }));
    return h('div', { class: 'main-view' }, box);
  };

  const load = async () => {
    const found = exact ? { coords: exact, level: 'house' as const } : await locateAddress(address, townName(place), lang);
    const named = await streetFiles(address, townName(place));
    const out: Node[] = [];
    if (!found) {
      out.push(h('p', { class: 'muted small' }, t('address.notFound')));
    } else {
      if (found.level === 'street') out.push(h('p', { class: 'muted small' }, t('address.streetOnly')));
      const at = found.coords;
      const map = `https://www.google.com/maps/search/?api=1&query=${at[1]},${at[0]}`;
      // One picture of the place today: the front of the house when a street photo shows it, else from above.
      // Without the house number there is no front to choose.
      const front = found.level === 'house' ? await frontPhoto(at).catch(() => undefined) : undefined;
      if (front) {
        out.push(keepable(front.thumb, front.page, `${t('address.street')} ${front.year} · ${front.metres} m · © ${front.credit}`));
      } else if (/france/i.test(place)) {
        out.push(keepable(aerialUrl(at), map, t('address.aerial'), true));
      } else {
        out.push(h('p', { class: 'muted small' }, t('address.noStreet')));
      }
    }
    if (named.length) out.push(h('div', { class: 'photos' }, named.map((x) => figure(x.thumb, x.page, x.title))));
    block.replaceChildren(...out);
    markSaved(block);
  };
  load().catch(() => {
    addressBlocks.delete(key);
    block.replaceChildren(h('p', { class: 'muted small' }, t('address.failed')));
  });
  return block;
}

/** Greys out the views already kept, and says where they are. */
function markSaved(root: HTMLElement) {
  const inFolder = !!target && folderState === 'ready' && !settings.demo;
  for (const button of root.querySelectorAll<HTMLButtonElement>('button.keep')) {
    const saved = photos.some((p) => p.uid === button.dataset.view);
    button.disabled = saved;
    // Once kept, the view is shown among the photos of the address: not a second time here.
    button.closest('figure')?.classList.toggle('saved', saved);
    button.textContent = saved
      ? `✓ ${t(inFolder ? 'view.saved' : 'view.savedBrowser')}`
      : `💾 ${t('view.save')}`;
  }
}

/** Saves a view among the photos, hence into the work folder. */
async function keepView(src: string, aerial: boolean, photo: { place: string; caption: string; uid: string; person?: string; address?: string }) {
  try {
    const res = await fetch(src, { cache: 'reload', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    let blob = await res.blob();
    if (aerial) blob = await ringed(blob);
    keepStorage();
    await putPhoto({ ...photo, blob });
    await reloadPhotos();
    syncSoon();
  } catch {
    alert(t('error.photo'));
  }
  renderPlace();
}

/** Draws on an aerial view the ring that shows the house on screen. */
async function ringed(picture: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(picture);
  const canvas = h('canvas', { width: bitmap.width, height: bitmap.height });
  const draw = canvas.getContext('2d')!;
  draw.drawImage(bitmap, 0, 0);
  for (const [color, width] of [['#000a', 6], ['#ffd400', 4]] as const) {
    draw.strokeStyle = color;
    draw.lineWidth = width;
    draw.beginPath();
    draw.arc(bitmap.width / 2, bitmap.height / 2, 22, 0, 2 * Math.PI);
    draw.stroke();
  }
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? picture), 'image/png'));
}

/** Wikimedia files whose title names the street and the town. */
async function streetFiles(address: string, town: string) {
  const wanted = [...streetWords(address), ...words(town)];
  const street = address.replace(/^\s*\d+\s*(bis|ter)?\s*,?\s*/i, '');
  if (!streetWords(address).length) return [];
  const params = new URLSearchParams({
    origin: '*', action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url', iiurlwidth: '320',
    generator: 'search', gsrnamespace: '6', gsrlimit: '20', gsrsearch: `filetype:bitmap "${street}" ${town}`,
  });
  try {
    const data = await (await fetch(`https://commons.wikimedia.org/w/api.php?${params}`)).json();
    const pages = Object.values(data.query?.pages ?? {}) as
      { title: string; imageinfo?: { thumburl: string; descriptionurl: string }[] }[];
    return pages.filter((p) => p.imageinfo && wanted.every((w) => words(p.title).includes(w))).slice(0, 4)
      .map((p) => ({ thumb: p.imageinfo![0].thumburl, page: p.imageinfo![0].descriptionurl, title: p.title.replace(/^File:|\.\w+$/g, '') }));
  } catch {
    return [];
  }
}

let drawnPlace = '';

function renderPlace() {
  const scroll = drawnPlace === openPlace ? placePanel.scrollTop : 0;
  drawnPlace = openPlace ?? '';
  queueMicrotask(() => { placePanel.scrollTop = scroll; });
  placePanel.hidden = !openPlace || !tree;
  placePanel.replaceChildren();
  // Among identical dots, the place on screen stands out and shows its name.
  for (const el of document.querySelectorAll<HTMLElement>('.maplibregl-marker[data-place]')) {
    el.classList.toggle('here', view !== 'life' && el.dataset.place === openPlace);
  }
  map?.declutter();
  if (!openPlace || !tree) return;
  const place = openPlace;
  const hide = hidden();
  const at = placeCoords().get(place);
  const mentions = (byPlace(tree, hide).get(place) ?? []).sort((a, b) => a.event.sort - b.event.sort);
  // On someone's journey, the panel only shows what is attached to that person.
  const person = view === 'life' ? tree.people.get(personId) : undefined;
  const own = person ? mentions.filter((m) => m.person.id === person.id) : mentions;

  const add = async (file: File, address?: string) => {
    try {
      keepStorage();
      await putPhoto({ place, blob: await shrink(file), caption: '', uid: Date.now().toString(36), address, person: person && keyOf(person) });
      syncSoon();
      await reloadPhotos();
      renderPlace();
    } catch {
      alert(t('error.photo'));
    }
  };

  // On a journey: the pictures of this person's addresses, their own, and those of the town.
  const concerned = photos.filter((p) => (placeAlias.get(p.place) ?? p.place) === place).flatMap((p) => {
    const home = photoAddress(p, mentions);
    const shown = !person || (home ? home.people.includes(person) : !p.person || p.person === keyOf(person));
    return shown ? [{ p, home }] : [];
  });
  const figures = concerned.map(({ p, home }) => {
    const caption = h('textarea', {
      rows: 2, placeholder: t('place.caption'), 'aria-label': t('place.caption'),
      // An older picture is tied to its address by its caption: record the address before it changes.
      onchange: async () => { p.address ??= home?.address; p.caption = caption.value; await updatePhoto(p); },
    }, p.caption);
    const owner = mentions.find((m) => keyOf(m.person) === p.person)?.person;
    const who = h('p', { class: 'muted small' }, home
      ? `🏠 ${home.address} · ${home.people.map((x) => x.name).join(', ')}`
      : owner ? `👤 ${owner.name}` : t('photo.town'));
    const picture = h('a', { href: p.url, target: '_blank' }, h('img', { src: p.url, alt: p.caption }));
    if (p.demo) return h('figure', {}, picture, h('p', { class: 'small' }, p.caption), who);
    return h('figure', {},
      picture,
      h('button', { class: 'del', 'aria-label': t('place.delete'), onclick: async () => {
        if (!confirm(t('place.delete'))) return;
        await deletePhoto(p.id!);
        await reloadPhotos();
        syncSoon();
        renderPlace();
      } }, '✕'),
      caption, who);
  });

  const commons = h('div', { class: 'photos' });
  /** Nearby finds geotagged pictures; by name also finds old postcards, which rarely have a position. */
  const loadCommons = async (search: Record<string, string>, cache?: string) => {
    const params = new URLSearchParams({
      origin: '*', action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url', iiurlwidth: '320', ...search,
    });
    try {
      const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`);
      const data = await res.json();
      // A refusal is not the same as "no picture": say so and do not keep it.
      if (!res.ok || data.error) throw new Error('Wikimedia');
      const pages = Object.values(data.query?.pages ?? {}) as
        { title: string; imageinfo?: { thumburl: string; descriptionurl: string }[] }[];
      const found = pages.flatMap((p) => (p.imageinfo ? [h('figure', {},
        h('a', { href: p.imageinfo[0].descriptionurl, target: '_blank', rel: 'noopener' },
          h('img', { src: p.imageinfo[0].thumburl, alt: p.title })))] : []));
      const content = found.length ? found : [h('p', { class: 'muted' }, t('place.commonsNone'))];
      if (cache) townPictures.set(cache, content);
      commons.replaceChildren(...content);
    } catch {
      commons.replaceChildren(h('p', { class: 'muted' }, t('place.commonsBusy')),
        h('button', { class: 'btn alt', onclick: () => loadCommons(search, cache) }, t('action.retry')));
    }
  };
  const around = focus ?? at;
  const nearby = () => loadCommons({
    generator: 'geosearch', ggsnamespace: '6', ggsradius: focus ? '500' : '5000', ggslimit: '8', ggscoord: `${around![1]}|${around![0]}`,
  }, String(around));
  const byName = () => loadCommons({
    generator: 'search', gsrnamespace: '6', gsrlimit: '12', gsrsearch: `filetype:bitmap "${townName(place)}" ${t('place.oldTerm')}`,
  });

  /** Sites with worldwide collections; nothing is sent until the link is opened. */
  const searchLinks = () => {
    const country = place.split(',').length > 1 ? place.split(',').at(-1)!.trim() : '';
    const where = [addresses[0]?.address, townName(place), country].filter(Boolean).join(' ');
    const old = encodeURIComponent(`${where} ${t('place.oldTerm')}`);
    const q = encodeURIComponent(townName(place));
    return [
      ['Google Images', `https://www.google.com/search?tbm=isch&q=${old}`],
      ['Delcampe', `https://www.delcampe.net/en_GB/collectables/search?term=${q}`],
      ['Flickr', `https://www.flickr.com/search/?text=${encodeURIComponent(where)}`],
      ['Europeana', `https://www.europeana.eu/en/search?query=${q}`],
    ].map(([name, href]) => h('a', { class: 'btn alt', href, target: '_blank', rel: 'noopener noreferrer' }, `${name} ↗`));
  };

  const loadNearby = () => {
    if (!around) return;
    const cached = townPictures.get(String(around));
    if (cached) commons.replaceChildren(...cached);
    else nearby();
  };

  const portraits = person && !hide.has(person.id) ? pictureLinks(person) : [];
  const personBlock = portraits.length ? [
    h('h3', {}, `${t('person.pictures')} · ${person!.name}`),
    h('div', { class: 'photos' }, portraits.map((src) => {
      const link = h('a', { href: src, target: '_blank', rel: 'noopener noreferrer' });
      const img = h('img', { src, alt: person!.name, referrerpolicy: 'no-referrer',
        onerror: () => link.replaceChildren(h('span', { class: 'btn alt' }, `${t('picture.open')} ↗`)) });
      link.append(img);
      return link;
    })),
    // Nobody must take them for photographs of real people.
    portraits.some((src) => /^demo\/portraits\/\w+\.jpg$/.test(src)) ? h('p', { class: 'muted small' }, t('demo.generated')) : '',
  ] : [];

  // The same address written twice is shown once, with everyone it is attached to.
  const spelled = new Map<string, { address: string; exact?: LonLat; names: Set<string> }>();
  for (const { person: who, event: { address: text, precise, coords } } of own) {
    if (!text) continue;
    const id = words(text).join(' ');
    const before = spelled.get(id) ?? { address: text, names: new Set<string>() };
    before.exact ??= precise ? coords : undefined;
    before.names.add(who.name);
    spelled.set(id, before);
  }
  const addresses = [...spelled.values()];
  // A kept view is attached to the person when the address is theirs alone.
  const ownerOf = (names: Set<string>) => {
    const people = [...new Set(mentions.filter((m) => names.has(m.person.name)).map((m) => m.person))];
    return person ? keyOf(person) : people.length === 1 ? keyOf(people[0]) : undefined;
  };
  // The pictures kept for an address come first under it, before the automatic views.
  const sameAddress = (a: string, b: string) => words(a).join(' ') === words(b).join(' ');
  const figuresAt = (a: string) => figures.filter((_, i) => { const home = concerned[i].home; return !!home && sameAddress(home.address, a); });
  const elsewhere = figures.filter((_, i) => {
    const home = concerned[i].home;
    return !home || !addresses.slice(0, 3).some((x) => sameAddress(home.address, x.address));
  });
  const addressBlock = ({ address: a, exact, names }: (typeof addresses)[number]) => [
    h('a', { class: 'row', target: '_blank', rel: 'noopener noreferrer',
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a}, ${place}`)}` }, `🏠 ${a} ↗`),
    // Outside a journey, say whose address it is.
    person ? '' : h('p', { class: 'muted small' }, [...names].join(', ')),
    figuresAt(a).length ? h('div', { class: 'photos own' }, figuresAt(a)) : '',
    addressPictures(a, place, exact, ownerOf(names)),
    fileButton(`📁 ${t('place.addAt')}`, 'image/*', (file) => add(file, a), 'btn alt wide'),
  ];
  // Pictures are fetched for the first addresses; the others on demand.
  const others = addresses.length > 3 ? h('button', { class: 'btn alt wide', onclick: (click: Event) => {
    (click.currentTarget as HTMLElement).replaceWith(...addresses.slice(3).flatMap(addressBlock).filter((x): x is Exclude<typeof x, string> => x !== ''));
  } }, t('address.others', { n: addresses.length - 3 })) : '';
  placePanel.append(
    h('button', { class: 'close', 'aria-label': t('action.close'), onclick: () => { openPlace = undefined; renderPlace(); } }, '✕'),
    h('h2', {}, townName(place)),
    h('p', { class: 'muted' }, readable(place)),
    ...addresses.slice(0, 3).flatMap(addressBlock),
    others,
  );
  // One button per destination: on a journey with an address, pictures go to the address.
  const toAddress = !!person && addresses.length > 0;
  if (figures.length || !toAddress) placePanel.append(
    !toAddress || elsewhere.length ? h('h3', {}, t('place.photos')) : '',
    h('div', { class: 'photos' }, elsewhere),
    toAddress ? '' : fileButton(`📁 ${t(addresses.length ? 'place.addTown' : 'place.add')}`, 'image/*', add, 'btn'),
    h('p', { class: 'muted small' }, t(folderState === 'ready' && !settings.demo ? 'place.storedFolder' : 'place.stored')),
  );
  const passed = [...new Set(mentions.map((m) => m.person))];
  placePanel.append(
    ...personBlock,
    // Without an address to show, the views of the town are the only pictures: leave them open.
    foldable('more', t('place.more'), !addresses.length, [
      h('button', { class: 'btn alt wide', onclick: byName }, `🕰 ${t('place.commonsName')}`),
      commons,
      h('div', { class: 'links' }, searchLinks()),
      at ? h('a', { class: 'btn alt wide', target: '_blank', rel: 'noopener noreferrer',
        href: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${at[1]},${at[0]}` }, `🚶 ${t('place.street')}`) : '',
    ], loadNearby),
    foldable(`people-${view === 'life' ? 'life' : 'other'}`, `${t('place.people')} (${passed.length})`, view !== 'life',
      passed.map((person) => h('button', { class: 'row person', onclick: () => openPerson(person.id, place) },
      h('span', { class: 'grow' }, h('strong', {}, person.name),
        ...mentions.filter((m) => m.person === person).map((m) => h('span', { class: 'muted block' },
          [m.event.year ?? '—', m.event.type === 'occupation' && m.event.detail ? m.event.detail : t(`event.${m.event.type}`), m.event.address]
            .filter(Boolean).join(' · ')))),
      h('span', { class: 'muted' }, '›')))),
  );
}

/* ---------- shell ---------- */

function setView(v: View) {
  map?.stop();
  if (v === 'lineage' && tree && settings.root) {
    const root = lineageRoot(hidden());
    if (root !== settings.root) { settings.root = root; branch = undefined; maxGeneration = Infinity; save(); }
  }
  back = undefined;
  view = v;
  panelFor = '';
  editing = undefined;
  pointing = undefined;
  openPlace = undefined;
  picking = undefined;
  render();
}

/** The work folder holds texts too: they are rewritten in the new language. */
function useLanguage(code: string) {
  setLang(code);
  map?.setLanguage(lang);
  render();
  syncSoon();
}

function languageSelect() {
  return select(Object.entries(locales).map(([code, m]) => [code, m['meta.name'] ?? code]), lang,
    useLanguage, t('label.language'));
}

const jsonButtons = () => [
  fileButton(t('menu.language'), '.json', (f) => loadJson(f, (d) => useLanguage(addLocale(d)))),
  fileButton(t('menu.theme'), '.json', (f) => loadJson(f, (d) => applyTheme(addTheme(d).name))),
];

function renderHeader() {
  const views: View[] = ['life', 'lineage', 'towns', 'places'];
  header.hidden = overview.hidden = grip.hidden = !tree;
  overview.textContent = `⌖ ${t('map.overview')}`;
  grip.setAttribute('aria-label', t('panel.resize'));
  header.replaceChildren(
    h('div', { class: 'card brand' }, h('img', { src: 'icon.svg', alt: '' }), h('span', {}, 'Geneo', h('i', {}, 'Atlas'))),
    h('nav', { class: 'card' }, views.map((v) => h('button', { class: v === view ? 'on' : '', onclick: () => setView(v) }, t(`nav.${v}`)))),
    h('div', { class: 'card tools' },
      h('button', { class: folderState === 'locked' || folderState === 'error' ? 'warn' : '', onclick: openFolder },
        folderState === 'none'
          ? `💾 ${t('storage.button')}`
          : `📁 ${t('folder.button')}${folderState === 'ready' ? ' ✓' : ' ⚠️'}`),
      h('button', { 'aria-pressed': String(!showLiving), onclick: () => { map?.stop(); showLiving = !showLiving; render(); } },
        showLiving ? `🔓 ${t('living.shown')}` : `🔒 ${t('living.hidden')}`),
      h('details', {},
        h('summary', {}, `☰ ${t('menu.label')}`),
        h('div', { class: 'card menu' },
          h('label', { class: 'field' }, t('label.language'), languageSelect()),
          h('label', { class: 'field' }, t('label.theme'),
            select(Object.keys(themes).map((n) => [n, ['Light', 'Dark', 'Parchment'].includes(n) ? t(`theme.${n}`) : n]), currentTheme(), (v) => { applyTheme(v); renderSide(false); }, t('label.theme'))),
          fileButton(t('menu.open'), '.ged', openFile),
          ...jsonButtons(),
          versionLink()))),
  );
}

/** Says which version is running, and what it brought. */
const versionLink = () => h('a', {
  class: 'version muted small', target: '_blank', rel: 'noopener noreferrer',
  href: `https://github.com/jmleclercq/geneoatlas/releases/tag/v${version}`,
}, `GeneoAtlas ${version}`);

/** An open menu closes like any menu: a click elsewhere, or the Escape key. */
function closeMenu(target?: EventTarget | null) {
  const menu = header.querySelector<HTMLDetailsElement>('details[open]');
  if (menu && !(target instanceof Node && menu.contains(target))) menu.open = false;
}
addEventListener('pointerdown', (e) => closeMenu(e.target), true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

function renderSide(fit = true) {
  side.hidden = !tree;
  // Keep the scroll position only while showing the same thing.
  const key = view === 'life' ? `life:${personId}` : view;
  const scroll = key === shown ? side.scrollTop : 0;
  shown = key;
  side.replaceChildren();
  if (!tree) return;
  const pending = [...placeCoords()].filter(([name, c]) => !c && !settings.geo[name]).length;
  if (geocoding) side.append(h('p', { class: 'notice', role: 'status' }, t('geo.progress', geocoding)));
  else if (pending) {
    side.append(h('div', { class: 'notice' }, h('p', {}, t('geo.pending', { n: pending, host: GEOCODER_HOSTS })),
      h('button', { class: 'btn', onclick: () => locatePlaces() }, t('geo.start'))));
  }
  if (message) side.append(h('p', { class: 'notice' }, message));
  if (picking) side.append(h('p', { class: 'notice' }, t('places.clickMap', { place: readable(picking) })));
  ({ life: lifeView, lineage: lineageView, towns: townsView, places: placesView })[view](fit);
  side.scrollTop = scroll;
  side.querySelector('.home-form')?.scrollIntoView({ block: 'nearest' });
}

function renderWelcome() {
  welcome.hidden = !!tree;
  welcome.replaceChildren();
  if (tree) return;
  welcome.append(h('div', { class: 'card' },
    languageSelect(),
    h('h2', {}, t('welcome.title')),
    h('p', { class: 'muted' }, t('welcome.privacy')),
    h('div', { class: 'drop' }, h('p', {}, t('welcome.drop')), fileButton(t('welcome.choose'), '.ged', openFile, 'btn')),
    h('button', { class: 'btn alt', onclick: openDemo }, t('welcome.demo')),
    h('p', { class: 'muted small again' }, t('welcome.again')),
    h('p', {}, fileButton(t('folder.resume'), '.json', (f) => restore(f)), ' ',
      server || picker ? h('button', { class: 'btn alt', onclick: openFolder }, `📁 ${t('welcome.folder')}`) : ''),
    message ? h('p', { class: 'notice' }, message) : '',
    versionLink()));
}

function render() {
  renderHeader();
  renderSide();
  renderPlace();
  renderWelcome();
}

addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files[0];
  if (file && /\.ged$/i.test(file.name)) openFile(file);
});

async function start() {
  initTheme();
  setLang(preferredLang());
  try {
    settings = await loadSettings();
    await reloadPhotos();
    // A visitor who comes back gets today's demonstration, not the copy kept from last time.
    if (settings.demo) settings.gedcom = await fetch('demo.ged').then((r) => (r.ok ? r.text() : settings.gedcom)).catch(() => settings.gedcom);
    if (settings.gedcom) useTree(settings.gedcom);
    await findFolder();
  } catch {
    // Storage may be unavailable (private browsing): the app still works for the session.
  }
  try {
    map = new MapView(mapBox, (at) => {
      if (pointing) { pointing(at); pointing = undefined; return; }
      if (!picking) return;
      settings.geo[picking] = { status: 'manual', coords: at };
      picking = undefined;
      save();
      renderSide(false);
    });
    map.setLanguage(lang);
  } catch {
    message = 'WebGL is required to display the map.';
  }
  render();
  if (!tree && new URLSearchParams(location.search).has('demo')) await openDemo();
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
}

start();
