/**
 * A new export of the same genealogy replaces the previous one. The user's additions and corrections
 * are compared with it: what the file now holds leaves the list, the rest stays, doubts are shown.
 */
import { parseDate, typedDate } from './gedcom';
import { words } from './around';
import { townName } from './model';
import type { Added, Edit, Photo, Review, Settings } from './store';
import type { EventType, Family, LifeEvent, Person, Tree } from './types';

export const keyOf = (p: Person) => `${p.id}|${p.name}`;
export const familyKey = (f: Family) => `${f.id}|${f.husband ?? ''}|${f.wife ?? ''}`;

export interface Comparison {
  settings: Pick<Settings, 'edits' | 'added' | 'dismissed' | 'review'>;
  /** Photos whose person or state changed. */
  photos: Photo[];
  /** Changes now found in the file, and changes still to carry over. */
  done: number;
  pending: number;
}

const plain = (s?: string) => words(s ?? '').join(' ');
const birthOf = (p: Person) => p.events.find((e) => e.type === 'birth')?.sort ?? 0;

/** Old person id → new person id. Ids and names may both have changed, though rarely together. */
export function matchPeople(before: Tree, after: Tree): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set<string>();
  const group = (tree: Tree, key: (p: Person) => string | undefined, skip: (id: string) => boolean) => {
    const groups = new Map<string, Person[]>();
    for (const p of tree.people.values()) {
      const k = skip(p.id) ? undefined : key(p);
      if (k !== undefined) groups.set(k, [...(groups.get(k) ?? []), p]);
    }
    return groups;
  };
  // From the surest sign to the weakest; only a match with a single candidate on each side counts.
  const signs: ((p: Person) => string | undefined)[] = [
    (p) => `${p.id}|${plain(p.name)}`,
    (p) => (birthOf(p) ? `${plain(p.name)}|${birthOf(p)}` : undefined),
    (p) => (birthOf(p) ? `${p.id}|${birthOf(p)}` : undefined),
    (p) => plain(p.name),
    (p) => (birthOf(p) ? `${plain(p.surname)}|${birthOf(p)}` : undefined),
  ];
  for (const sign of signs) {
    const news = group(after, sign, (id) => taken.has(id));
    for (const [key, olds] of group(before, sign, (id) => out.has(id))) {
      const found = news.get(key);
      if (olds.length === 1 && found?.length === 1) {
        out.set(olds[0].id, found[0].id);
        taken.add(found[0].id);
      }
    }
  }
  return out;
}

function matchFamilies(before: Tree, after: Tree, people: Map<string, string>) {
  const out = new Map<string, string>();
  const couple = (h?: string, w?: string) => `${h ?? ''}|${w ?? ''}`;
  const byCouple = new Map([...after.families.values()].map((f) => [couple(f.husband, f.wife), f.id]));
  for (const f of before.families.values()) {
    const h = f.husband && people.get(f.husband);
    const w = f.wife && people.get(f.wife);
    const found = (h || w ? byCouple.get(couple(h, w)) : undefined) ?? (after.families.has(f.id) ? f.id : undefined);
    if (found) out.set(f.id, found);
  }
  return out;
}

const samePlace = (a?: string, b?: string) => {
  if (!a || !b) return false;
  const [x, y] = [a, b].map((p) => p.split(',').map(plain).filter(Boolean));
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return plain(townName(a)) === plain(townName(b)) && short.every((part) => long.includes(part));
};
const sameAddress = (a?: string, b?: string) => !!a && !!b && plain(a) === plain(b);
/** A year typed in the application is met by any date of that year. */
const sameDate = (typed: string, sort: number) => {
  const mine = parseDate(typed).sort;
  return mine % 10000 === 0 ? Math.floor(mine / 10000) === Math.floor(sort / 10000) : mine === sort;
};
const near = (a?: [number, number], b?: [number, number]) =>
  !!a && !!b && Math.abs(a[0] - b[0]) < 0.0015 && Math.abs(a[1] - b[1]) < 0.001;

/** Old event position → new event position, within one record. */
function matchEvents(olds: LifeEvent[], news: LifeEvent[], edit: (i: number) => Edit | undefined) {
  const score = (a: LifeEvent, b: LifeEvent, e?: Edit) =>
    (a.sort && a.sort === b.sort ? 4 : a.year && a.year === b.year ? 2 : 0)
    + (samePlace(a.place, b.place) ? 3 : 0)
    + (sameAddress(a.address, b.address) ? 3 : 0)
    // The new file may already hold the corrected value.
    + (e?.date && sameDate(e.date, b.sort) ? 4 : 0)
    + (samePlace(e?.place, b.place) ? 3 : 0)
    + (sameAddress(e?.address, b.address) ? 3 : 0);
  const only = (list: LifeEvent[], type: EventType) => list.filter((x) => x.type === type).length === 1;
  const pairs = olds.flatMap((a, i) => news.flatMap((b, j) => {
    if (a.type !== b.type) return [];
    const points = score(a, b, edit(i));
    return points || (only(olds, a.type) && only(news, a.type)) ? [{ i, j, points }] : [];
  })).sort((x, y) => y.points - x.points || Math.abs(x.i - x.j) - Math.abs(y.i - y.j));
  const out = new Map<number, number>();
  const used = new Set<number>();
  for (const { i, j } of pairs) if (!out.has(i) && !used.has(j)) { out.set(i, j); used.add(j); }
  return out;
}

/** Some software, Geneanet among them, writes the address before the town: "[4 rue Neuve] - Paris". */
function splitAddresses(tree: Tree) {
  for (const { events } of [...tree.people.values(), ...tree.families.values()]) {
    for (const e of events) {
      const found = /^\s*\[([^\]]+)\]\s*-\s*(.+)$/.exec(e.place ?? '');
      if (found) { e.address ??= found[1].trim(); e.place = found[2]; }
    }
  }
}

/** `undefined` when the new file is another genealogy: there is then nothing to compare. */
export function compare(
  before: Tree, after: Tree,
  settings: Pick<Settings, 'edits' | 'added' | 'dismissed' | 'review'>,
  photos: Photo[],
): Comparison | undefined {
  splitAddresses(before);
  splitAddresses(after);
  const people = matchPeople(before, after);
  if (people.size < before.people.size / 5) return undefined;
  const families = matchFamilies(before, after, people);

  const edits: Record<string, Edit> = {};
  const added: Record<string, Added[]> = {};
  const review: Review[] = [];
  let done = 0;
  let pending = 0;
  let serial = 0;
  /** Notes whose place is now in the file: not to be suggested again. */
  const settled: string[] = [];
  const doubt = (r: Omit<Review, 'id'>) => review.push({ ...r, id: `${Date.now().toString(36)}-${serial++}` });

  const records = [
    ...[...before.people.values()].map((p) => {
      const now = after.people.get(people.get(p.id) ?? '');
      return { who: p.name, key: keyOf(p), events: p.events, now: now && { key: keyOf(now), events: now.events } };
    }),
    ...[...before.families.values()].map((f) => {
      const now = after.families.get(families.get(f.id) ?? '');
      const who = [f.husband, f.wife].map((id) => before.people.get(id ?? '')?.name ?? '?').join(' × ');
      return { who, key: familyKey(f), events: f.events, now: now && { key: familyKey(now), events: now.events } };
    }),
  ];

  /** Old "record#position" → new one, for what was already waiting to be checked. */
  const refs = new Map<string, string>();
  const keys = new Map<string, string>();

  for (const record of records) {
    const { who, key, events, now } = record;
    const mine = events.map((_, i) => settings.edits[`${key}#${i}`]);
    const homes = settings.added[key] ?? [];
    if (!now) {
      // Kept aside under the old key: nothing is applied to anyone else.
      mine.forEach((edit, i) => {
        if (!edit) return;
        edits[`${key}#${i}`] = edit;
        if (!edit.carried) doubt({ type: 'lostPerson', who, owner: key, event: events[i].type });
      });
      if (homes.length) added[key] = homes;
      homes.forEach((home) => doubt({ type: 'lostPerson', who, owner: key, event: home.type, home }));
      continue;
    }
    keys.set(key, now.key);
    const match = matchEvents(events, now.events, (i) => mine[i]);
    for (const [i, j] of match) refs.set(`${key}#${i}`, `${now.key}#${j}`);

    mine.forEach((edit, i) => {
      if (!edit) return;
      const old = events[i];
      const j = match.get(i);
      if (j === undefined) {
        if (!edit.carried) doubt({ type: 'lostEvent', who, event: old.type, edit, before: old });
        return;
      }
      const file = now.events[j];
      const ref = `${now.key}#${j}`;
      if (edit.carried) { if (!near(edit.coords, file.coords)) edits[ref] = edit; return; }
      const left: Edit = {};
      const conflicts: Edit = {};
      let reported = false;
      const field = (name: 'place' | 'address' | 'date', met: boolean, unchanged: boolean) => {
        if (met) reported = true;
        else if (unchanged) left[name] = edit[name];
        else conflicts[name] = edit[name];
      };
      if (edit.place) field('place', samePlace(edit.place, file.place), plain(file.place) === plain(old.place));
      if (edit.address) field('address', sameAddress(edit.address, file.address), plain(file.address) === plain(old.address));
      if (edit.date) field('date', sameDate(edit.date, file.sort), typedDate(file.sort) === typedDate(old.sort));
      const moved = conflicts.place !== undefined || conflicts.address !== undefined;
      if (edit.coords && !near(edit.coords, file.coords)) {
        // A position belongs to its address: it follows it into the doubt.
        if (moved) conflicts.coords = edit.coords; else left.coords = edit.coords;
      }
      const textual = left.place || left.address || left.date;
      // A position alone, once the rest is in the file: keep it for the map, stop asking for it.
      if (!textual && left.coords && reported) left.carried = true;
      if (Object.keys(left).length) edits[ref] = left;
      if (Object.keys(conflicts).length) doubt({ type: 'conflict', who, event: file.type, ref, edit: conflicts, before: file });
      else if (textual || (left.coords && !left.carried)) pending++;
      else done++;
    });

    for (const home of homes) {
      const keep = () => { (added[now.key] ??= []).push(home); pending++; };
      const known = new Set(match.values());
      if (home.type === 'birth') {
        const birth = now.events.find((e) => e.type === 'birth');
        if (birth && sameAddress(home.address, birth.address)) done++; else keep();
        continue;
      }
      const there = now.events.map((e, j) => ({ e, j })).filter(({ e }) => e.type === 'residence'
        && (samePlace(home.place, e.place) || (!e.place && sameAddress(home.address, e.address))));
      const yearFits = (e: LifeEvent) => !home.year || !e.year || home.year === e.year;
      const exact = there.find(({ e }) => (!home.address || sameAddress(home.address, e.address)) && yearFits(e));
      const otherYear = there.find(({ e }) => sameAddress(home.address, e.address));
      const bare = there.find(({ e, j }) => home.address && !e.address && !!home.year && e.year === home.year && !known.has(j));
      if (exact) {
        done++;
        if (home.note) settled.push(`${now.key}|${home.note}`);
        const ref = `${now.key}#${exact.j}`;
        if (home.coords && !near(home.coords, exact.e.coords)) edits[ref] ??= { coords: home.coords, carried: true };
      } else if (otherYear) {
        doubt({ type: 'home', who, owner: now.key, event: 'residence', home, before: otherYear.e });
      } else if (bare) {
        // Entered without its address: only the address remains to carry over.
        edits[`${now.key}#${bare.j}`] = { address: home.address, coords: home.coords };
        pending++;
      } else keep();
    }
  }

  // Questions of an earlier comparison stay until answered.
  for (const item of settings.review ?? []) {
    const ref = item.ref && refs.get(item.ref);
    const owner = item.owner && (keys.get(item.owner) ?? item.owner);
    if (item.type === 'conflict' && !ref) review.push({ ...item, type: 'lostEvent', ref: undefined });
    else if (item.type !== 'lostPerson') review.push({ ...item, ref, owner });
  }

  const moved = (key: string) => keys.get(key) ?? key;
  const dismissed = settings.dismissed.map((id) => {
    const [record, name, ...sentence] = id.split('|');
    return `${moved(`${record}|${name}`)}|${sentence.join('|')}`;
  });

  const media = [...after.people.values()].flatMap((p) => p.media);
  const changed: Photo[] = [];
  for (const photo of photos) {
    const person = photo.person && moved(photo.person);
    // The software may keep the file name the application gave: the picture is then in the genealogy.
    const reported = photo.reported || (!!photo.uid && photo.uid.length > 4 && media.some((m) => m.includes(photo.uid!)));
    if (reported && !photo.reported) done++;
    if (person !== photo.person || reported !== !!photo.reported) changed.push({ ...photo, person, reported });
  }

  return { settings: { edits, added, dismissed: [...dismissed, ...settled], review }, photos: changed, done, pending };
}
