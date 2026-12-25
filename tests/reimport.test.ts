import { describe, expect, it } from 'vitest';
import { parseGedcom } from '../src/gedcom';
import { compare, matchPeople } from '../src/reimport';
import { buildReport } from '../src/report';
import { emptySettings, type Settings } from '../src/store';

interface Ev { tag: string; date?: string; place?: string; addr?: string }
interface Who { id: string; name: string; events: Ev[]; media?: string }

const gedcom = (people: Who[]) => ['0 HEAD', ...people.flatMap((p) => [
  `0 @${p.id}@ INDI`, `1 NAME ${p.name}`,
  ...p.events.flatMap((e) => [`1 ${e.tag}`, ...(e.date ? [`2 DATE ${e.date}`] : []),
    ...(e.place ? [`2 PLAC ${e.place}`] : []), ...(e.addr ? [`2 ADDR ${e.addr}`] : [])]),
  ...(p.media ? ['1 OBJE', `2 FILE ${p.media}`] : []),
]), '0 TRLR'].join('\n');
const tree = (people: Who[]) => parseGedcom(gedcom(people));

const birth: Ev = { tag: 'BIRT', date: '1900', place: 'Nantes, France' };
const death: Ev = { tag: 'DEAT', date: '1980', place: 'Lyon, France' };
const home: Ev = { tag: 'RESI', date: '1930', place: 'Paris, France', addr: '4 rue Neuve' };
const ann: Who = { id: 'I1', name: 'Ann /Test/', events: [birth, death] };
const bob: Who = { id: 'I2', name: 'Bob /Other/', events: [{ tag: 'BIRT', date: '1905', place: 'Brest, France' }] };
const KEY = '@I1@|Ann Test';

const work = (part: Partial<Settings>): Settings => ({ ...emptySettings(), ...part });
const added = { type: 'residence' as const, place: 'Paris, France', address: '4 rue Neuve', year: 1930, note: '' };
const run = (settings: Settings, after: Who[], before: Who[] = [ann, bob]) => compare(tree(before), tree(after), settings, [])!;
const withAnn = (...events: Ev[]) => [{ ...ann, events }, bob];

describe('a newer file of the same genealogy', () => {
  it('keeps what was not carried over', () => {
    const settings = work({ added: { [KEY]: [added] }, edits: { [`${KEY}#1`]: { date: '12 MAY 1980' } } });
    const out = run(settings, [ann, bob]);
    expect(out.settings.added).toEqual(settings.added);
    expect(out.settings.edits).toEqual(settings.edits);
    expect([out.done, out.pending, out.settings.review!.length]).toEqual([0, 2, 0]);
  });

  it('removes a home now in the file, and keeps its position for the map', () => {
    const out = run(work({ added: { [KEY]: [{ ...added, coords: [2.35, 48.85] }] } }), withAnn(birth, home, death));
    expect(out.settings.added).toEqual({});
    expect(out.settings.edits[`${KEY}#1`]).toEqual({ coords: [2.35, 48.85], carried: true });
    expect([out.done, out.pending]).toEqual([1, 0]);
  });

  it('removes a correction now in the file', () => {
    const out = run(work({ edits: { [`${KEY}#1`]: { date: '12 MAY 1980' } } }),
      withAnn(birth, { ...death, date: '12 MAY 1980' }));
    expect(out.settings.edits).toEqual({});
    expect(out.done).toBe(1);
  });

  it('makes a correction follow its event when another one is inserted before it', () => {
    const out = run(work({ edits: { [`${KEY}#1`]: { address: '9 quai Haut' } } }), withAnn(birth, home, death));
    expect(out.settings.edits).toEqual({ [`${KEY}#2`]: { address: '9 quai Haut' } });
  });

  it('asks when the file says something else, and applies nothing', () => {
    const out = run(work({ edits: { [`${KEY}#1`]: { date: '12 MAY 1980' } } }), withAnn(birth, { ...death, date: '3 JUN 1981' }));
    expect(out.settings.edits).toEqual({});
    expect(out.settings.review).toMatchObject([{ type: 'conflict', ref: `${KEY}#1`, edit: { date: '12 MAY 1980' } }]);
  });

  it('follows people whose number or name changed', () => {
    const renumbered = [{ ...ann, id: 'I7' }, { ...bob, id: 'I1' }];
    expect(run(work({ added: { [KEY]: [added] } }), renumbered).settings.added).toEqual({ '@I7@|Ann Test': [added] });
    const renamed = [{ ...ann, name: 'Anne /Test/' }, bob];
    expect(run(work({ added: { [KEY]: [added] } }), renamed).settings.added).toEqual({ '@I1@|Anne Test': [added] });
  });

  it('does not confuse two namesakes', () => {
    const twin = { ...ann, id: 'I3', events: [{ ...birth, date: '1950' }] };
    expect([...matchPeople(tree([ann, twin]), tree([{ ...twin, id: 'I8' }, { ...ann, id: 'I9' }]))])
      .toEqual([['@I1@', '@I9@'], ['@I3@', '@I8@']]);
  });

  it('keeps aside the work on a person who is gone', () => {
    const out = run(work({ added: { [KEY]: [added] } }), [bob]);
    expect(out.settings.added).toEqual({ [KEY]: [added] });
    expect(out.settings.review).toMatchObject([{ type: 'lostPerson', who: 'Ann Test' }]);
  });

  it('asks about a home entered with another year', () => {
    const out = run(work({ added: { [KEY]: [added] } }), withAnn(birth, { ...home, date: '1934' }, death));
    expect(out.settings.added).toEqual({});
    expect(out.settings.review).toMatchObject([{ type: 'home', owner: KEY, home: added }]);
  });

  it('keeps only the address when the home was entered without it', () => {
    const out = run(work({ added: { [KEY]: [added] } }), withAnn(birth, { ...home, addr: undefined }, death));
    expect(out.settings.added).toEqual({});
    expect(out.settings.edits[`${KEY}#1`]).toMatchObject({ address: '4 rue Neuve' });
    expect(out.pending).toBe(1);
  });

  it('reads an address written before the town', () => {
    const settings = work({ added: { [KEY]: [{ ...added, note: 'Lived in Paris.' }] } });
    const out = run(settings, withAnn(birth, { tag: 'RESI', date: '1930', place: '[4 Rue Neuve] - Paris, Seine, France' }, death));
    expect(out.settings.added).toEqual({});
    expect([out.done, out.pending]).toEqual([1, 0]);
    expect(out.settings.dismissed).toContain(`${KEY}|Lived in Paris.`);
  });

  it('keeps an open question through the next import', () => {
    const first = run(work({ edits: { [`${KEY}#1`]: { date: '1979' } } }), withAnn(birth, { ...death, date: '1981' }));
    const second = run(work(first.settings), withAnn(birth, home, { ...death, date: '1981' }), withAnn(birth, { ...death, date: '1981' }));
    expect(second.settings.review).toMatchObject([{ type: 'conflict', ref: `${KEY}#2` }]);
  });

  it('notices a photograph the software now holds', () => {
    const photo = { id: 1, place: 'Paris, France', caption: '', uid: 'abc123', person: KEY, blob: new Blob() };
    const out = compare(tree([ann, bob]), tree([{ ...ann, media: 'C:\\media\\paris-abc123.jpg' }, bob]), work({}), [photo])!;
    expect(out.photos).toMatchObject([{ reported: true }]);
    expect(out.done).toBe(1);
  });

  it('compares nothing with another genealogy', () => {
    const stranger = [{ id: 'I1', name: 'Zed /Elsewhere/', events: [] }];
    expect(compare(tree([ann, bob]), tree(stranger), work({}), [])).toBeUndefined();
  });
});

describe('the list after an import', () => {
  const report = (extra: object) => buildReport({
    original: tree([ann]), edits: {}, added: {}, keyOf: () => KEY, t: (key, p) => `${key} ${JSON.stringify(p ?? {})}`,
    photos: [{ file: 'media/a.jpg', place: 'Paris', caption: '', person: KEY, reported: true }], ...extra,
  });

  it('names its file, and leaves out what the file holds', () => {
    const text = report({ source: { name: 'family.ged', date: '01/02/2026', done: 3, pending: 0 } });
    expect(text).toContain('family.ged');
    expect(text).toContain('report.tally');
    expect(text).not.toContain('media/a.jpg');
  });

  it('lists what is to be checked', () => {
    const text = report({ review: [{ id: '1', type: 'conflict', who: 'Ann Test', event: 'death', edit: { date: '1979' }, before: { sort: 19810000 } }] });
    expect(text).toContain('review.section');
    expect(text).toContain('**1979**');
  });
});
