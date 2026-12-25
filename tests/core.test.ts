import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decode, parseDate, parseGedcom } from '../src/gedcom';
import { guessMode, landmass, pickResult, type LonLat } from '../src/geo';
import { ancestors, defaultRoot, isLiving, journey } from '../src/model';

const tree = parseGedcom(readFileSync('public/demo.ged', 'utf8'));

describe('gedcom', () => {
  it('reads people, families and coordinates', () => {
    expect(tree.people.size).toBe(14);
    expect(tree.families.size).toBe(9);
    const g3 = tree.people.get('@g3@')!;
    expect(g3.name).toBe('Vicente Ferrer');
    expect(g3.surname).toBe('Ferrer');
    expect(g3.events[0].coords).toEqual([-0.642, 35.697]);
  });

  it('joins continuation lines and decodes legacy encodings', () => {
    const t = parseGedcom('0 @I1@ INDI\n1 NAME Ann /Lee/\n1 BIRT\n2 PLAC Saint-\n3 CONC Malo\n');
    expect(t.people.get('@I1@')!.events[0].place).toBe('Saint-Malo');
    const ansi = Uint8Array.from([...'1 CHAR ANSI\n'].map((c) => c.charCodeAt(0)).concat(0xe9));
    expect(decode(ansi).endsWith('é')).toBe(true);
  });

  it('parses dates, including the French Republican calendar', () => {
    expect(parseDate('4 MAR 1938')).toEqual({ year: 1938, sort: 19380304 });
    expect(parseDate('ABT 1850').year).toBe(1850);
    expect(parseDate('BET 1900 AND 1905').year).toBe(1900);
    expect(parseDate('@#DFRENCH R@ 5 VEND 12').year).toBe(1804);
    expect(parseDate('')).toEqual({ sort: 0 });
  });
});

describe('model', () => {
  it('hides only people presumed living', () => {
    expect(isLiving(tree, tree.people.get('@me@')!, 2026)).toBe(true);
    expect(isLiving(tree, tree.people.get('@g3@')!, 2026)).toBe(false);
  });

  it('builds a journey with deduced steps and without living children', () => {
    const g1 = tree.people.get('@g1@')!;
    expect(journey(tree, g1, new Set()).map((e) => e.type))
      .toEqual(['birth', 'occupation', 'marriage', 'childBirth', 'death']);
    expect(journey(tree, g1, new Set(['@pa@'])).some((e) => e.type === 'childBirth')).toBe(false);
  });

  it('colours ancestors by grandparent branch', () => {
    expect(defaultRoot(tree)).toBe('@me@');
    const list = ancestors(tree, '@me@');
    const branch = (id: string) => list.find((a) => a.person.id === id)?.branch;
    expect([branch('@pa@'), branch('@g1@'), branch('@g2@'), branch('@g3@'), branch('@g4@'), branch('@c1@')])
      .toEqual([undefined, 0, 1, 2, 3, 0]);
  });
});

describe('geo', () => {
  const nantes: LonLat = [-1.554, 47.218];
  const oran: LonLat = [-0.642, 35.697];
  const marseille: LonLat = [5.37, 43.296];
  const clisson: LonLat = [-1.282, 47.087];
  const lyon: LonLat = [4.835, 45.758];

  it('guesses the means of transport', () => {
    expect(guessMode(oran, marseille, 1962)).toBe('boat');
    expect(guessMode(nantes, clisson, 1961)).toBe('walk');
    expect(guessMode(nantes, lyon, 1840)).toBe('horse');
    expect(guessMode(nantes, lyon, 1900)).toBe('train');
    expect(guessMode(nantes, lyon, 1965)).toBe('car');
  });

  it('keeps southern Spain and Calais in Europe', () => {
    expect(landmass([-5.35, 36.14])).toBe('eurasia');
    expect(landmass([1.85, 50.95])).toBe('eurasia');
    expect(landmass([1.31, 51.13])).toBe('isles');
    expect(landmass([3.06, 36.75])).toBe('africa');
  });

  it('flags a geocoding result with a different name', () => {
    const feature = (name: string) => ({ geometry: { coordinates: nantes }, properties: { name, osm_key: 'place' } });
    expect(pickResult('Nantes, France', [feature('Nantes')]).status).toBe('ok');
    expect(pickResult('Bouzaréah, Alger', [feature('Alger')]).status).toBe('uncertain');
    expect(pickResult('Nowhere', []).status).toBe('notfound');
  });
});

describe('translations', () => {
  const load = (f: string) => JSON.parse(readFileSync(`src/locales/${f}`, 'utf8')) as Record<string, string>;
  const reference = load('en.json');
  const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

  it.each(readdirSync('src/locales'))('%s matches the English keys and placeholders', (file) => {
    const messages = load(file);
    expect(Object.keys(messages).sort()).toEqual(Object.keys(reference).sort());
    for (const key of Object.keys(reference)) expect(placeholders(messages[key]), key).toEqual(placeholders(reference[key]));
  });
});
