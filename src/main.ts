import './style.css';
import { exportBackup, importBackup } from './backup';
import { fileButton, h } from './dom';
import { decode, parseGedcom } from './gedcom';
import { arc, GEOCODER_HOST, geocode, guessMode, MODES, type LonLat, type Mode } from './geo';
import { addLocale, lang, locales, preferredLang, setLang, t } from './i18n';
import { MapView, type Line, type Pin } from './map';
import { ancestors, byPlace, defaultRoot, isLiving, journey, originOf, yearOf } from './model';
import { allPhotos, deletePhoto, emptySettings, loadSettings, putPhoto, saveSettings, shrink, type Photo, type Settings } from './store';
import { addTheme, applyTheme, currentTheme, initTheme, themes } from './theme';
import type { LifeEvent, Person, Tree } from './types';

type View = 'life' | 'lineage' | 'towns' | 'places';

const BRANCH_COLOURS = ['#4f46e5', '#0d9488', '#ea580c', '#db2777'];
const NEUTRAL = '#64748b';
const THIS_YEAR = new Date().getFullYear();

let settings: Settings = emptySettings();
let tree: Tree | undefined;
let photos: (Photo & { url: string })[] = [];
let view: View = 'life';
let personId = '';
let step = Infinity;
let branch: number | undefined;
let maxGeneration = Infinity;
let until = THIS_YEAR;
let showLiving = false;
let openPlace: string | undefined;
let picking: string | undefined;
let oldPhotos = false;
let geocoding: { done: number; total: number } | undefined;
let showMedia = false;
let message = '';

const app = document.querySelector<HTMLElement>('#app')!;
const mapBox = h('div', { id: 'map' });
const header = h('header');
const side = h('aside', { id: 'side', class: 'card' });
const placePanel = h('aside', { id: 'place', class: 'card' });
const welcome = h('div', { id: 'welcome' });
app.append(mapBox, header, side, placePanel, welcome);
let map: MapView | undefined;

/* ---------- data helpers ---------- */

const save = () => saveSettings(settings);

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
  const entry = e.place ? settings.geo[e.place] : undefined;
  return entry?.status === 'manual' ? entry.coords : e.coords ?? entry?.coords;
}

function allEvents(): LifeEvent[] {
  if (!tree) return [];
  return [...tree.people.values(), ...tree.families.values()].flatMap((x) => x.events);
}

function placeCoords(): Map<string, LonLat | undefined> {
  const out = new Map<string, LonLat | undefined>();
  for (const e of allEvents()) if (e.place) out.set(e.place, out.get(e.place) ?? coordsOf(e));
  return out;
}

const townName = (place: string) => place.split(',')[0].trim() || place;

/* ---------- loading ---------- */

function useTree(text: string): boolean {
  const parsed = parseGedcom(text);
  if (!parsed.people.size) return false;
  tree = parsed;
  if (!settings.root || !tree.people.has(settings.root)) settings.root = defaultRoot(tree);
  // Start with the closest visible ancestor of the root person.
  const hide = hidden();
  personId = ancestors(tree, settings.root!).find((a) => !hide.has(a.person.id))?.person.id
    ?? [...tree.people.keys()].find((id) => !hide.has(id)) ?? settings.root!;
  step = Infinity;
  openPlace = undefined;
  return true;
}

async function openGedcom(text: string, demo = false) {
  const previousRoot = settings.root;
  settings.root = undefined;
  if (!useTree(text)) { settings.root = previousRoot; message = t('error.empty'); render(); return; }
  settings.gedcom = text;
  settings.demo = demo;
  settings.modes = {};
  message = '';
  keepStorage();
  await save();
  render();
}

async function openFile(file: File) {
  try {
    await openGedcom(decode(new Uint8Array(await file.arrayBuffer())));
  } catch {
    message = t('error.file');
    render();
  }
}

const openDemo = async () => openGedcom(await (await fetch('demo.ged')).text(), true);

async function reloadPhotos() {
  photos.forEach((p) => URL.revokeObjectURL(p.url));
  photos = (await allPhotos()).map((p) => ({ ...p, url: URL.createObjectURL(p.blob) }));
}

async function restore(file: File) {
  if (tree && !confirm(t('confirm.restore'))) return;
  try {
    settings = await importBackup(file);
    await reloadPhotos();
    tree = undefined;
    if (settings.gedcom) useTree(settings.gedcom);
    message = '';
  } catch {
    message = t('error.file');
  }
  render();
}

async function loadJson(file: File, use: (data: unknown) => void) {
  try {
    use(JSON.parse(await file.text()));
  } catch {
    alert(t('error.file'));
  }
  render();
}

async function locatePlaces() {
  const pending = [...placeCoords()].filter(([name, c]) => !c && !settings.geo[name]).map(([name]) => name);
  geocoding = { done: 0, total: pending.length };
  renderSide();
  try {
    for (const place of pending) {
      settings.geo[place] = await geocode(place);
      geocoding.done++;
      await save();
      renderSide();
      await new Promise((r) => setTimeout(r, 600)); // be gentle with a free service
    }
    message = '';
  } catch {
    message = t('geo.error');
  }
  geocoding = undefined;
  render();
}

/* ---------- common widgets ---------- */

const pin = (label: string | number, colour?: string) =>
  h('div', { class: 'pin', style: colour ? `background:${colour}` : undefined }, label);

const placePin = (place: string, at: LonLat, el: HTMLElement): Pin => {
  el.title = place;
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

interface Stop { event: LifeEvent; at?: LonLat; from?: LonLat; mode?: Mode; key: string }

function stopsOf(person: Person): Stop[] {
  let previous: LonLat | undefined;
  return journey(tree!, person, hidden()).map((event, i) => {
    const at = coordsOf(event);
    const moved = at && previous && (at[0] !== previous[0] || at[1] !== previous[1]);
    const key = `${person.id}:${event.type}:${event.sort || i}:${event.place}`;
    const stopAt: Stop = { event, at, key };
    if (moved) {
      stopAt.from = previous;
      stopAt.mode = settings.modes[key] ?? guessMode(previous!, at, event.year);
    }
    if (at) previous = at;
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
  if (!person) { side.append(h('p', {}, t('living.hidden'))); map?.setPins([]); map?.setLines([]); return; }

  const stops = stopsOf(person);
  step = Math.max(0, Math.min(step, stops.length - 1));
  const birth = yearOf(person, 'birth', 'baptism');
  const death = yearOf(person, 'death', 'burial');

  const rows = stops.map((s, i) => h('div', { class: i === step ? 'row on' : 'row' },
    h('button', { class: 'year', onclick: () => goTo(i) }, s.event.year ?? '?'),
    h('button', { class: 'grow', onclick: () => goTo(i) },
      t(`event.${s.event.type}`), s.event.detail ? ` · ${s.event.detail}` : '',
      s.event.relative ? ` · ${nameOf(s.event.relative, hide)}` : '',
      s.event.deduced ? h('span', { class: 'tag' }, t('life.deduced')) : '',
      h('br'), h('span', { class: 'muted' }, s.event.place ?? t('life.noplace'))),
    s.mode && h('button', {
      class: 'mode', title: `${t(`mode.${s.mode}`)} — ${t('mode.change')}`, 'aria-label': t(`mode.${s.mode}`),
      onclick: () => {
        const all = Object.keys(MODES) as Mode[];
        settings.modes[s.key] = all[(all.indexOf(s.mode!) + 1) % all.length];
        save();
        renderSide(false);
      },
    }, MODES[s.mode])));

  function goTo(i: number) {
    map?.stop();
    step = i;
    renderSide(false);
    const at = stops[i].at;
    if (at) map?.flyTo(at);
    const place = stops[i].event.place;
    if (place) showPlace(place);
  }

  const media = person.media.filter((m) => /^https?:\/\//i.test(m)).map((m) => m.replace(/^http:/i, 'https:'));
  side.append(
    ...personSearch(person.id, (id) => { map?.stop(); personId = id; step = Infinity; renderSide(); }),
    h('h2', {}, person.name),
    h('p', { class: 'muted' }, birth || death ? `${birth ?? '?'} – ${death ?? ''}` : ''),
    h('h3', {}, t('life.title')),
    ...(stops.length ? rows : [h('p', { class: 'muted' }, t('life.empty'))]),
    stops.some((s) => s.from) ? h('button', { class: 'btn', onclick: () => play(stops) }, `▶ ${t('life.play')}`) : '',
  );
  if (media.length) {
    side.append(h('h3', {}, t('life.media')), showMedia
      ? h('div', { class: 'photos' }, [...new Set(media)].map((src) =>
          h('a', { href: src, target: '_blank', rel: 'noopener noreferrer' }, h('img', { src, alt: '', referrerpolicy: 'no-referrer' }))))
      : h('button', { class: 'btn alt', onclick: () => { showMedia = true; renderSide(false); } }, t('life.mediaShow')));
  }

  drawJourney(stops);
  if (fit) map?.fit(stops.flatMap((s) => (s.at ? [s.at] : [])));
}

function drawJourney(stops: Stop[]) {
  map?.setLines(trail(stops, step, accent()));
  const seen = new Set<string>();
  const pins: Pin[] = [];
  for (const s of stops) {
    if (!s.at || !s.event.place || seen.has(s.event.place)) continue;
    seen.add(s.event.place);
    pins.push(placePin(s.event.place, s.at, pin(pins.length + 1)));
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
    map?.travel(s.from!, s.at!, s.mode!, trail(stops, n - 1, accent()), accent(), () => next(n));
  };
  map?.fit(stops.flatMap((s) => (s.at ? [s.at] : [])));
  next(first);
}

function lineageView(fit: boolean) {
  const hide = hidden();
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
    ...shown.map((a) => h('button', { class: 'row', onclick: () => { personId = a.person.id; step = Infinity; setView('life'); } },
      h('span', { class: 'dot', style: `background:${colour(a.branch)}` }),
      h('span', {}, a.person.name, h('br'),
        h('span', { class: 'muted' }, `${t('lineage.generation', { n: a.generation })} · ${originOf(a.person)?.place ?? t('life.noplace')}`)))),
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

function placesView(fit: boolean) {
  const order: Record<string, number> = { notfound: 0, uncertain: 1, pending: 2, manual: 3, ok: 4 };
  const rows = [...placeCoords()].map(([place, at]) => {
    const entry = settings.geo[place];
    const status = entry?.status === 'manual' ? 'manual' : entry?.status ?? (at ? 'ok' : 'pending');
    return { place, at, entry, status };
  }).sort((a, b) => order[a.status] - order[b.status] || a.place.localeCompare(b.place));

  const set = (place: string, value: Settings['geo'][string]) => { settings.geo[place] = value; save(); renderSide(); };
  side.append(h('h2', {}, t('places.title')), ...rows.map(({ place, at, entry, status }) =>
    h('div', { class: 'place-row' },
      h('button', { class: 'row', onclick: () => { if (at) map?.flyTo(at); showPlace(place); } },
        h('span', {}, place, h('br'),
          h('span', { class: `muted status-${status}` }, t(`places.${status}`), entry?.label && status === 'uncertain' ? ` → ${entry.label}` : ''))),
      status !== 'ok' && h('div', { class: 'actions' },
        h('button', { class: 'btn alt', onclick: () => { picking = place; renderSide(false); } }, t('places.pick')),
        h('button', { class: 'btn alt', onclick: async () => {
          const query = prompt(t('places.searchPrompt', { place }), place);
          if (!query) return;
          try { set(place, await geocode(query)); } catch { alert(t('geo.error')); }
        } }, t('places.search')),
        status === 'uncertain' && h('button', { class: 'btn alt', onclick: () => set(place, { ...entry!, status: 'ok' }) }, t('places.confirm'))))));

  map?.setLines([]);
  map?.setPins(rows.flatMap((r) => (r.at ? [placePin(r.place, r.at, pin('•'))] : [])));
  if (fit) map?.fit(rows.flatMap((r) => (r.at ? [r.at] : [])));
}

/* ---------- place panel ---------- */

function showPlace(place: string) {
  openPlace = place;
  renderPlace();
}

function renderPlace() {
  placePanel.hidden = !openPlace || !tree;
  placePanel.replaceChildren();
  if (!openPlace || !tree) return;
  const place = openPlace;
  const hide = hidden();
  const at = placeCoords().get(place);
  const mentions = (byPlace(tree, hide).get(place) ?? []).sort((a, b) => a.event.sort - b.event.sort);

  const address = h('input', {
    type: 'text', value: settings.addresses[place] ?? mentions.find((m) => m.event.address)?.event.address ?? '',
    onchange: () => { settings.addresses[place] = address.value; save(); },
  });
  const add = async (file: File) => {
    try {
      keepStorage();
      await putPhoto({ place, blob: await shrink(file), caption: '' });
      await reloadPhotos();
      renderPlace();
    } catch {
      alert(t('error.photo'));
    }
  };

  const figures = photos.filter((p) => p.place === place).map((p) => {
    const caption = h('input', {
      type: 'text', value: p.caption, placeholder: t('place.caption'), 'aria-label': t('place.caption'),
      onchange: async () => { p.caption = caption.value; await putPhoto({ id: p.id, place, blob: p.blob, caption: p.caption }); },
    });
    return h('figure', {},
      h('a', { href: p.url, target: '_blank' }, h('img', { src: p.url, alt: p.caption })),
      h('button', { class: 'del', 'aria-label': t('place.delete'), onclick: async () => {
        if (!confirm(t('place.delete'))) return;
        await deletePhoto(p.id!);
        await reloadPhotos();
        renderPlace();
      } }, '✕'),
      caption);
  });

  const commons = h('div', { class: 'photos' });
  const loadCommons = async () => {
    const url = 'https://commons.wikimedia.org/w/api.php?origin=*&action=query&format=json&generator=geosearch' +
      `&ggsnamespace=6&ggsradius=1500&ggslimit=12&ggscoord=${at![1]}%7C${at![0]}&prop=imageinfo&iiprop=url&iiurlwidth=320`;
    try {
      const pages = Object.values((await (await fetch(url)).json()).query?.pages ?? {}) as
        { title: string; imageinfo?: { thumburl: string; descriptionurl: string }[] }[];
      commons.replaceChildren(...(pages.length ? pages.flatMap((p) => p.imageinfo ? [h('figure', {},
        h('a', { href: p.imageinfo[0].descriptionurl, target: '_blank', rel: 'noopener' },
          h('img', { src: p.imageinfo[0].thumburl, alt: p.title })))] : []) : [h('p', { class: 'muted' }, t('place.commonsNone'))]));
    } catch {
      commons.replaceChildren(h('p', { class: 'muted' }, t('place.commonsNone')));
    }
  };

  placePanel.append(
    h('button', { class: 'close', 'aria-label': t('action.close'), onclick: () => { openPlace = undefined; renderPlace(); } }, '✕'),
    h('h2', {}, townName(place)),
    h('p', { class: 'muted' }, place),
    h('label', { class: 'field' }, t('place.address'), address),
    h('h3', {}, t('place.photos')),
    h('div', { class: 'photos' }, figures),
    fileButton(`📷 ${t('place.take')}`, 'image/*', add, 'btn', true), ' ',
    fileButton(t('place.add'), 'image/*', add),
    h('p', { class: 'muted small' }, t('place.stored')),
  );
  if (at) {
    placePanel.append(
      h('h3', {}, t('place.more')),
      h('button', { class: 'btn alt wide', onclick: loadCommons }, `🖼 ${t('place.commons')}`),
      commons,
      h('a', { class: 'btn alt wide', target: '_blank', rel: 'noopener noreferrer',
        href: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${at[1]},${at[0]}` }, `🚶 ${t('place.street')}`),
    );
  }
  placePanel.append(
    h('h3', {}, t('place.people')),
    ...mentions.map((m) => h('button', { class: 'row', onclick: () => { personId = m.person.id; step = Infinity; setView('life'); } },
      h('span', { class: 'year' }, m.event.year ?? '?'),
      h('span', {}, m.person.name, h('br'), h('span', { class: 'muted' }, t(`event.${m.event.type}`))))),
  );
}

/* ---------- shell ---------- */

function setView(v: View) {
  map?.stop();
  view = v;
  openPlace = undefined;
  picking = undefined;
  render();
}

function languageSelect() {
  return select(Object.entries(locales).map(([code, m]) => [code, m['meta.name'] ?? code]), lang,
    (v) => { setLang(v); map?.setLanguage(lang); render(); }, t('label.language'));
}

const jsonButtons = () => [
  fileButton(t('menu.language'), '.json', (f) => loadJson(f, (d) => { setLang(addLocale(d)); map?.setLanguage(lang); })),
  fileButton(t('menu.theme'), '.json', (f) => loadJson(f, (d) => applyTheme(addTheme(d).name))),
];

function renderHeader() {
  const views: View[] = ['life', 'lineage', 'towns', 'places'];
  header.hidden = !tree;
  header.replaceChildren(
    h('div', { class: 'card brand' }, 'Geneo', h('i', {}, 'Atlas')),
    h('nav', { class: 'card' }, views.map((v) => h('button', { class: v === view ? 'on' : '', onclick: () => setView(v) }, t(`nav.${v}`)))),
    h('div', { class: 'card tools' },
      h('button', { class: oldPhotos ? 'on' : '', title: t('map.old'), 'aria-label': t('map.old'), 'aria-pressed': String(oldPhotos),
        onclick: () => { oldPhotos = !oldPhotos; map?.setOld(oldPhotos); renderHeader(); } }, '🕰 1950'),
      h('button', { 'aria-pressed': String(!showLiving), onclick: () => { map?.stop(); showLiving = !showLiving; render(); } },
        showLiving ? `🔓 ${t('living.shown')}` : `🔒 ${t('living.hidden')}`),
      h('details', {},
        h('summary', {}, `☰ ${t('menu.label')}`),
        h('div', { class: 'card menu' },
          h('label', { class: 'field' }, t('label.language'), languageSelect()),
          h('label', { class: 'field' }, t('label.theme'),
            select(Object.keys(themes).map((n) => [n, n]), currentTheme(), (v) => { applyTheme(v); renderSide(false); }, t('label.theme'))),
          fileButton(t('menu.open'), '.ged', openFile),
          h('button', { class: 'btn alt', onclick: () => exportBackup(settings) }, t('menu.backup')),
          fileButton(t('menu.restore'), '.json', restore),
          ...jsonButtons()))),
  );
}

function renderSide(fit = true) {
  side.hidden = !tree;
  const scroll = side.scrollTop;
  side.replaceChildren();
  if (!tree) return;
  const pending = [...placeCoords()].filter(([name, c]) => !c && !settings.geo[name]).length;
  if (geocoding) side.append(h('p', { class: 'notice', role: 'status' }, t('geo.progress', geocoding)));
  else if (pending) {
    side.append(h('div', { class: 'notice' }, h('p', {}, t('geo.pending', { n: pending, host: GEOCODER_HOST })),
      h('button', { class: 'btn', onclick: locatePlaces }, t('geo.start'))));
  }
  if (message) side.append(h('p', { class: 'notice' }, message));
  if (picking) side.append(h('p', { class: 'notice' }, t('places.clickMap', { place: picking })));
  ({ life: lifeView, lineage: lineageView, towns: townsView, places: placesView })[view](fit);
  side.scrollTop = scroll;
}

function renderWelcome() {
  welcome.hidden = !!tree;
  welcome.replaceChildren();
  if (tree) return;
  welcome.append(h('div', { class: 'card' },
    languageSelect(),
    h('h2', {}, t('welcome.title')),
    h('p', { class: 'muted' }, t('welcome.privacy')),
    h('div', { class: 'drop' }, h('p', {}, t('welcome.drop')), fileButton(t('welcome.choose'), '.ged', openFile)),
    h('button', { class: 'btn', onclick: openDemo }, t('welcome.demo')),
    h('p', {}, fileButton(t('menu.restore'), '.json', restore)),
    message ? h('p', { class: 'notice' }, message) : ''));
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
    if (settings.gedcom) useTree(settings.gedcom);
  } catch {
    // Storage may be unavailable (private browsing): the app still works for the session.
  }
  try {
    map = new MapView(mapBox, (at) => {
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
