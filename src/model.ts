import { cleanPlace } from './geo';
import type { LifeEvent, Person, Tree } from './types';

/** First filled part of a place: some software leaves the leading ones empty (",,Rhône,France"). */
export const townName = (place: string) => place.split(',').map((x) => x.trim()).find(Boolean) ?? place;

/** The parts of a place that matter to tell two towns apart: no remark, hamlet, postcode or accent. */
function placeParts(place: string) {
  return cleanPlace(place).split(',')
    .map((p) => p.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim())
    .filter((p) => p && !/^[\d ]+$/.test(p))
    .map((p) => (p === 'f' || p === 'fra' ? 'france' : p));
}

/**
 * Files often write one town in several ways ("Town, County, France", "Town, 12345, County, Region, France").
 * Returns, for each writing, the one to use: same town name, and nothing in one that contradicts the other.
 * `rank` orders the candidates, lowest first.
 */
export function harmonisePlaces(places: string[], rank: (place: string) => number) {
  const alias = new Map<string, string>();
  const kept: { name: string; parts: string[] }[] = [];
  const counts = new Map<string, number>();
  for (const p of places) counts.set(p, (counts.get(p) ?? 0) + 1);
  // A bare town name comes last, once all the places it could stand for are known.
  const bare = (p: string) => Number(placeParts(p).length < 2);
  // Then: no remark or hamlet in front, the accented spelling, no postcode, the most used.
  const remark = (p: string) => Number(/^\s*[([]/.test(p));
  const accents = (p: string) => p.normalize('NFD').match(/\p{M}/gu)?.length ?? 0;
  const ordered = [...counts.keys()].sort((a, b) =>
    bare(a) - bare(b) || rank(a) - rank(b) || remark(a) - remark(b) || accents(b) - accents(a) ||
    Number(cleanPlace(a) !== a) - Number(cleanPlace(b) !== b) ||
    counts.get(b)! - counts.get(a)! || a.localeCompare(b));
  const within = (a: string[], b: string[]) => a.every((x) => b.includes(x));
  for (const name of ordered) {
    const parts = placeParts(name);
    const same = kept.filter((k) => k.parts[0] === parts[0] && (within(k.parts, parts) || within(parts, k.parts)));
    // A bare town name that could be two different places is left alone.
    if (parts.length && same.length === 1) alias.set(name, same[0].name);
    else { kept.push({ name, parts }); alias.set(name, name); }
  }
  return alias;
}

export const yearOf = (p: Person, ...types: LifeEvent['type'][]) =>
  p.events.find((e) => types.includes(e.type) && e.year !== undefined)?.year;

/** Best guess of a birth year from the person or their close family (25 years per generation). */
export function estimateBirth(tree: Tree, p: Person): number | undefined {
  const own = yearOf(p, 'birth', 'baptism');
  if (own !== undefined) return own;
  const guesses: number[] = [];
  for (const id of p.fams) {
    const fam = tree.families.get(id);
    for (const e of fam?.events ?? []) if (e.year) guesses.push(e.year - 25);
    for (const c of fam?.children ?? []) {
      const kid = tree.people.get(c);
      const y = kid && yearOf(kid, 'birth', 'baptism');
      if (y) guesses.push(y - 25);
    }
  }
  const parents = tree.families.get(p.famc ?? '');
  for (const id of [parents?.husband, parents?.wife]) {
    const parent = tree.people.get(id ?? '');
    const y = parent && yearOf(parent, 'birth', 'baptism');
    if (y) guesses.push(y + 25);
  }
  return guesses.length ? Math.min(...guesses) : undefined;
}

/** No death record and born less than 100 years ago, or no way to tell. */
export function isLiving(tree: Tree, p: Person, now = new Date().getFullYear()): boolean {
  if (p.events.some((e) => e.type === 'death' || e.type === 'burial')) return false;
  const birth = estimateBirth(tree, p);
  return birth === undefined || now - birth < 100;
}

const RANK: Record<LifeEvent['type'], number> = {
  birth: 0, baptism: 1, residence: 2, occupation: 2, other: 2, marriage: 3, childBirth: 4, death: 5, burial: 6,
};

/** Orders by date; undated events keep their natural place in a life (birth first, death last). */
export function sortEvents(events: LifeEvent[]): LifeEvent[] {
  const dated = events.filter((e) => e.sort).sort((a, b) => a.sort - b.sort || RANK[a.type] - RANK[b.type]);
  for (const e of events.filter((x) => !x.sort).sort((a, b) => RANK[a.type] - RANK[b.type])) {
    const at = dated.findIndex((d) => RANK[d.type] > RANK[e.type]);
    dated.splice(at < 0 ? dated.length : at, 0, e);
  }
  return dated;
}

/** Life journey: own events plus marriages and children's births deduced from family records. */
export function journey(tree: Tree, p: Person, hidden: Set<string>): LifeEvent[] {
  const events = [...p.events];
  for (const id of p.fams) {
    const fam = tree.families.get(id);
    if (!fam) continue;
    const spouse = fam.husband === p.id ? fam.wife : fam.husband;
    for (const e of fam.events) {
      events.push({ ...e, relative: spouse && !hidden.has(spouse) ? spouse : undefined });
    }
    for (const c of fam.children) {
      if (hidden.has(c)) continue;
      const birth = tree.people.get(c)?.events.find((e) => e.type === 'birth');
      if (birth) events.push({ ...birth, type: 'childBirth', relative: c, deduced: true });
    }
  }
  return sortEvents(events);
}

export interface Ancestor {
  person: Person;
  generation: number;
  /** Grandparent branch 0-3; undefined for the root and its parents. */
  branch?: number;
  childId?: string;
}

export function ancestors(tree: Tree, rootId: string): Ancestor[] {
  const root = tree.people.get(rootId);
  if (!root) return [];
  const out: Ancestor[] = [{ person: root, generation: 0 }];
  const seen = new Set([rootId]);
  const paths: number[][] = [[]];
  for (let i = 0; i < out.length; i++) {
    const { person, generation } = out[i];
    const fam = tree.families.get(person.famc ?? '');
    [fam?.husband, fam?.wife].forEach((id, side) => {
      const parent = tree.people.get(id ?? '');
      if (!parent || seen.has(parent.id)) return;
      seen.add(parent.id);
      const path = [...paths[i], side];
      paths.push(path);
      out.push({
        person: parent,
        generation: generation + 1,
        branch: path.length >= 2 ? path[0] * 2 + path[1] : undefined,
        childId: person.id,
      });
    });
  }
  return out;
}

/** The person with the most known ancestors: a sensible starting point. */
export function defaultRoot(tree: Tree): string | undefined {
  let best: string | undefined;
  let size = 0;
  for (const id of tree.people.keys()) {
    const n = ancestors(tree, id).length;
    if (n > size) { best = id; size = n; }
  }
  return best;
}

/** Where a person "comes from": birth place, else the first known place of their life. */
export function originOf(p: Person): LifeEvent | undefined {
  return p.events.find((e) => e.type === 'birth' && e.place) ?? sortEvents(p.events).find((e) => e.place);
}

export interface PlaceMention { person: Person; event: LifeEvent }

/** Every event of every visible person, grouped by place name. */
export function byPlace(tree: Tree, hidden: Set<string>, until = Infinity): Map<string, PlaceMention[]> {
  const out = new Map<string, PlaceMention[]>();
  for (const person of tree.people.values()) {
    if (hidden.has(person.id)) continue;
    for (const event of journey(tree, person, hidden)) {
      if (!event.place || event.type === 'childBirth' || (event.year ?? -Infinity) > until) continue;
      const list = out.get(event.place) ?? [];
      list.push({ person, event });
      out.set(event.place, list);
    }
  }
  return out;
}
