import { buildReport } from '../src/report';
import { harmonisePlaces, townName } from '../src/model';
import { namedFirst } from '../src/geo';
import { toGedcomDate, typedDate } from '../src/gedcom';
import { bearing, localityOf, matchAddress, showsFront } from '../src/around';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decode, parseDate, parseGedcom } from '../src/gedcom';
import { cleanPlace, pickResult, queriesFor, type LonLat } from '../src/geo';
import { ancestors, defaultRoot, isLiving, journey, readable, photoAddress, ownPictures } from '../src/model';
import { suggestPlaces } from '../src/notes';
import { nearest } from '../src/sheet';

const tree = parseGedcom(readFileSync('tests/fixtures/family.ged', 'utf8'));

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



  it('cleans place names and prefers the right county', () => {
    expect(cleanPlace('[Le Hameau] - Nantes, Loire-Atlantique, France')).toBe('Nantes, Loire-Atlantique, France');
    expect(cleanPlace('(note), Lyon, 69000, Rhône, France')).toBe('Lyon, Rhône, France');
    const town = (county: string, lon: number) => ({ geometry: { coordinates: [lon, 45] as LonLat }, properties: { name: 'Saint-Paul', county, osm_key: 'place' } });
    expect(pickResult('Saint-Paul, Savoie, France', [town('Gironde', 0), town('Savoie', 6)]).coords).toEqual([6, 45]);
  });

  it('falls back to town and country', () => {
    expect(queriesFor('Village, Province, Region, Spain')).toEqual(['Village, Province, Region, Spain', 'Village, Spain']);
    expect(queriesFor('Nantes, France')).toEqual(['Nantes, France']);
  });

  it('tries the other names of a town', () => {
    expect(queriesFor('Wevelghem, Flandre-Occidentale, Belgique')).toContain('Wevelgem, Belgique');
    expect(queriesFor('Langemarck, Belgique')).toContain('Langemark, Belgique');
    expect(queriesFor('Ville-Ancienne (Vila Nova), Province, Espagne')).toContain('Vila Nova, Espagne');
    const village = { geometry: { coordinates: nantes }, properties: { name: 'vila Nova', osm_key: 'boundary' } };
    expect(pickResult('Ville-Ancienne (Vila Nova), Espagne', [village]).status).toBe('ok');
  });

  it('never takes a cemetery or a street for the town it mentions', () => {
    const cemetery = { geometry: { coordinates: nantes }, properties: { name: 'Wevelghem Military Cemetery', osm_key: 'landuse' } };
    expect(pickResult('Wevelghem, Belgique', [cemetery]).status).toBe('notfound');
  });

  it('flags a geocoding result with a different name', () => {
    const feature = (name: string) => ({ geometry: { coordinates: nantes }, properties: { name, osm_key: 'place' } });
    expect(pickResult('Nantes, France', [feature('Nantes')]).status).toBe('ok');
    expect(pickResult('Bouzaréah, Alger', [feature('Alger')]).status).toBe('uncertain');
    expect(pickResult('Nowhere', []).status).toBe('notfound');
  });
});

describe('files from other software', () => {
  const file = (form: string, place: string) => parseGedcom(
    `0 HEAD\n1 PLAC\n2 FORM ${form}\n0 @I1@ INDI\n1 NAME A /B/\n1 BIRT\n2 PLAC ${place}\n0 TRLR`);
  const birth = (form: string, place: string) => file(form, place).people.get('@I1@')!.events[0];

  it('reads the hamlet or street where the header says it is', () => {
    const heredis = 'Town, Area code, County, Region, Country, Subdivision';
    expect(birth(heredis, 'Lyon,69000,Rhône,Rhône-Alpes,FRANCE,3 rue Neuve')).toMatchObject(
      { place: 'Lyon,69000,Rhône,Rhône-Alpes,FRANCE,', address: '3 rue Neuve' });
    expect(birth(heredis, 'Lyon,69000,Rhône,Rhône-Alpes,FRANCE,').address).toBeUndefined();
    const ancestris = 'Lieudit, Commune, Code_INSEE, Département, Région, Pays';
    expect(birth(ancestris, 'Château, Pau, 64445, Pyrénées-Atlantiques, Nouvelle-Aquitaine, FRANCE')).toMatchObject(
      { place: ', Pau, 64445, Pyrénées-Atlantiques, Nouvelle-Aquitaine, FRANCE', address: 'Château' });
    // A place that does not follow the announced form is left as written.
    expect(birth(ancestris, 'Pau, France').place).toBe('Pau, France');
  });

  it('finds a starting person quickly, even in a looping tree', () => {
    expect(defaultRoot(tree, 3)).toBe(defaultRoot(tree));
    const loop = parseGedcom('0 @I1@ INDI\n1 FAMC @F1@\n0 @F1@ FAM\n1 HUSB @I1@\n0 TRLR');
    expect(defaultRoot(loop, 0)).toBeUndefined();
    expect(defaultRoot(loop)).toBe('@I1@');
  });

  it('reads accents whatever the header claims', () => {
    const bytes = (char: string, name: number[]) =>
      new Uint8Array([...new TextEncoder().encode(`0 HEAD\n1 CHAR ${char}\n1 NAME `), ...name]);
    expect(decode(bytes('ANSEL', [0xe2, 0x65, 0xf0, 0x63, 0xa6]))).toMatch(/é ?çŒ$/);
    expect(decode(bytes('ANSI', [...new TextEncoder().encode('é')]))).toMatch(/é$/);
    expect(decode(bytes('ANSI', [0xe9]))).toMatch(/é$/);
  });
});

describe('places on screen', () => {
  it('drops empty fields and spaces the commas', () => {
    expect(readable('Lyon,69000,Rhône,FRANCE,')).toBe('Lyon, 69000, Rhône, FRANCE');
    expect(readable(', Pau, , FRANCE')).toBe('Pau, FRANCE');
  });
});

describe('pictures of an address', () => {
  const [first, second, other] = [...tree.people.values()];
  const at = (person: typeof first, address: string) => ({ person, event: { type: 'residence' as const, sort: 0, address } });
  const mentions = [at(first, '3 rue Neuve'), at(second, '3 Rue Neuve'), at(other, 'place du Marché')];

  it('concern whoever lived there, not the whole town', () => {
    expect(photoAddress({ address: '3 rue Neuve', caption: '' }, mentions)?.people).toEqual([first, second]);
    expect(photoAddress({ caption: 'place du Marché · Vue du ciel' }, mentions)?.people).toEqual([other]);
    expect(photoAddress({ caption: 'Mairie' }, mentions)).toBeUndefined();
  });
});

describe('pictures of a file', () => {
  it('leaves out a file shared by several people', () => {
    const file = parseGedcom(['@I1@', '@I2@'].map((id, i) =>
      `0 ${id} INDI\n1 OBJE\n2 FILE silhouette.png\n${i ? '' : '1 OBJE\n2 FILE portrait.jpg\n'}`).join('') + '0 TRLR');
    expect(ownPictures(file, file.people.get('@I1@')!)).toEqual(['portrait.jpg']);
    expect(ownPictures(file, file.people.get('@I2@')!)).toEqual([]);
  });
});

describe('panel on a phone', () => {
  it('settles on the nearest height', () => {
    expect([0.05, 0.4, 0.7].map(nearest)).toEqual([0.2, 0.45, 0.82]);
  });
});

describe('notes', () => {
  const known = ['Lyon, Rhône, France'];

  it('suggests residences with their address and year', () => {
    const [s] = suggestPlaces('En août 1951, elle habite 7 rue de la Gare à Lyon avec sa mère.', known);
    expect(s).toMatchObject({ kind: 'residence', place: 'Lyon, Rhône, France', address: '7 rue de la Gare', year: 1951 });
    expect(suggestPlaces('Maison familiale à Saint-Rémy.', known)[0].place).toBe('Saint-Rémy');
    expect(suggestPlaces('Domiciliée rue des Lilas 14 bis.', known)[0].address).toBe('rue des Lilas 14 bis');
  });

  it('keeps a birth address and ignores sentences without a place to add', () => {
    expect(suggestPlaces('Naissance confirmée. Né au 5 rue Victor Hugo.', known)[0]).toMatchObject({ kind: 'birth', address: '5 rue Victor Hugo' });
    expect(suggestPlaces('Né à Lyon. Témoin : Paul, cultivateur à Bron.', known)).toEqual([]);
  });

  it('does not take a birth for a residence', () => {
    const [s] = suggestPlaces('Né à Lyon le 3 mai 1889, domicilié 4 rue Neuve (Paris 15e).', ['Paris 15e, Paris, France']);
    expect(s).toMatchObject({ place: 'Paris 15e, Paris, France', address: '4 rue Neuve' });
    expect(s.year).toBeUndefined();
  });

  it('reads notes attached to people and events', () => {
    const t = parseGedcom('0 @I1@ INDI\n1 NAME A /B/\n1 NOTE @N1@\n1 BIRT\n2 NOTE Born<br>at home\n0 @N1@ NOTE Shared\n1 CONT text\n');
    const p = t.people.get('@I1@')!;
    expect(p.notes).toEqual(['Shared\ntext']);
    expect(p.events[0].notes).toBe('Born\nat home');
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

describe('pictures of an address', () => {
  const hits = [
    { label: 'Rue des Lilas 33000 Bordeaux', town: 'Bordeaux', coords: [0, 0] as [number, number] },
    { label: 'Rue des Lilas, Bron, Lyon, Rhône, France', town: 'Bron', coords: [3, 3] as [number, number] },
    { label: 'Place du Marché 69001 Lyon', town: 'Lyon', coords: [1, 1] as [number, number] },
    { label: '8 Place du Marché 69001 Lyon', town: 'Lyon', coords: [2, 2] as [number, number] },
  ];

  it('only accepts the same street in the same town', () => {
    expect(matchAddress('rue des Lilas', 'Lyon', hits)).toBeUndefined();
    expect(matchAddress('8, place du marche', 'Lyon', hits)).toEqual({ coords: [2, 2], level: 'house' });
    expect(matchAddress('3 place du Marché', 'Lyon', hits)).toEqual({ coords: [1, 1], level: 'street' });
  });

  it('knows which way a photo has to look', () => {
    expect(bearing([0, 0], [0, 1])).toBe(0);
    expect(bearing([0, 0], [1, 0])).toBe(90);
  });
});

describe('typed dates', () => {
  it('converts to and from the GEDCOM form', () => {
    expect(toGedcomDate('12/05/1965')).toBe('12 MAY 1965');
    expect(toGedcomDate('5.1965')).toBe('MAY 1965');
    expect(toGedcomDate('1965')).toBe('1965');
    expect(toGedcomDate('31/02/1965')).toBeUndefined();
    expect(toGedcomDate('1/13/1965')).toBeUndefined();
    expect(typedDate(19650512)).toBe('12/05/1965');
    expect(typedDate(19650000)).toBe('1965');
  });
});

describe('places smaller than a commune', () => {
  it('keeps their name when a search result only gives the commune', () => {
    expect(localityOf("Port d'Antibes", 'Antibes', "Port d'Antibes, Antibes, France")).toBe("Port d'Antibes");
    expect(localityOf('La Croisette', 'Cannes', 'La Croisette, Cannes, France')).toBe('La Croisette');
    expect(localityOf('cannes', 'Cannes', 'Cannes, France')).toBeUndefined();
    expect(localityOf('Cannes, Alpes-Maritimes, France', 'Cannes', 'Cannes, France')).toBeUndefined();
    expect(localityOf('Canne', 'Cannes', 'Cannes, France')).toBeUndefined();
  });
});

describe('search results', () => {
  it('puts the place bearing the typed name before streets named after it', () => {
    const hits = [{ label: 'Rue de la Croisette 62000 Arras' }, { label: 'La Croisette, Cannes, France' }];
    expect(namedFirst('croisette', hits)[0].label).toBe('La Croisette, Cannes, France');
  });
});

describe('house front', () => {
  it('needs a photo taken close by and looking at the house', () => {
    expect(showsFront(12, 10)).toBe(true);
    expect(showsFront(1, 0)).toBe(false);
    expect(showsFront(80, 0)).toBe(false);
    expect(showsFront(12, 90)).toBe(false);
  });
});

describe('files of any quality', () => {
  const tree = parseGedcom([
    '0 @I1@ INDI', '1 NAME Ada /Test/', '1 BIRT', '2 PLAC ,,Rhône,France',
    '1 RESI', '2 DATE FROM 1930 TO 1935', '2 ADDR 3 rue Haute', '3 CITY Vienne', '3 CTRY France',
    '1 RESI', '2 ADDR 12 rue Basse', '3 CONT 38200 Vienne',
    '1 RESI', '2 PLAC ,,,', '1 DEAT Y',
    '0 @I2@ INDI', '1 NAME /Test/',
  ].join('\n'));
  const events = tree.people.get('@I1@')!.events;

  it('takes the town from the address when there is no place', () => {
    expect(events[1]).toMatchObject({ place: 'Vienne, France', address: '3 rue Haute, Vienne', year: 1930 });
    expect(events[2]).toMatchObject({ place: 'Vienne', address: '12 rue Basse, 38200 Vienne' });
    expect(events[3].place).toBeUndefined();
    expect(townName(events[0].place!)).toBe('Rhône');
  });

  it('copes with a person without any event', () => {
    expect(journey(tree, tree.people.get('@I2@')!, new Set())).toEqual([]);
  });

  it('lists only what the user changed', () => {
    const input = {
      original: tree, keyOf: (id: string) => id, t: (k: string) => k,
      added: { '@I2@': [{ type: 'residence' as const, place: 'Lyon', year: 1950, note: '' }] },
      edits: { '@I1@#1': { place: 'Vienne, France', address: '5 rue Haute' } },
      photos: [{ file: 'media/a.jpg', place: 'Lyon', caption: 'shop' }],
    };
    const text = buildReport(input);
    expect(text).toContain('3 rue Haute, Vienne → **5 rue Haute**');
    expect(text).not.toContain('notes.town: Vienne, France →');
    expect(text).toContain('**Lyon**');
    expect(text).toContain('`media/a.jpg`');
    expect(buildReport({ ...input, added: {}, edits: {}, photos: [] })).toContain('report.none');
  });
});

describe('several writings of one town', () => {
  const places = [
    'Vienne, Isère, France', 'Vienne, Isère, France', 'Vienne, 38200, Isere, Auvergne, FRANCE',
    '(or 1841), Vienne, 38200, Isère, France', '[Estressin] - Vienne, Isère, France', 'Vienne',
    'Vienne, Autriche', 'Lyon, Rhône, France',
  ];
  const alias = harmonisePlaces(places, () => 0);

  it('uses one name for the same town', () => {
    for (const p of places.slice(0, 5)) expect(alias.get(p), p).toBe('Vienne, Isère, France');
    expect(alias.get('Lyon, Rhône, France')).toBe('Lyon, Rhône, France');
  });

  it('does not merge places that contradict each other or are ambiguous', () => {
    expect(alias.get('Vienne, Autriche')).toBe('Vienne, Autriche');
    expect(alias.get('Vienne')).toBe('Vienne');
  });
});

describe('the writing that is kept', () => {
  it('keeps the accented spelling', () => {
    const alias = harmonisePlaces(['Sete, France', 'Sete, France', 'Sète, 34200, France', '(port), Sète, France'], () => 0);
    expect(alias.get('Sete, France')).toBe('Sète, 34200, France');
  });
});

describe('the demonstration family', () => {
  const tree = parseGedcom(readFileSync('public/demo.ged', 'utf8'));
  const people = [...tree.people.values()];

  it('ships every picture it names', () => {
    const photos: { place: string; address: string; file: string }[] = JSON.parse(readFileSync('public/demo/photos.json', 'utf8'));
    for (const file of [...people.flatMap((p) => p.media), ...photos.map((p) => p.file)])
      expect(readFileSync(`public/${file}`).length, file).toBeGreaterThan(100);
    for (const photo of photos) {
      const lived = people.some((p) => p.events.some((e) => e.address === photo.address && e.place === photo.place));
      expect(lived, photo.address).toBe(true);
    }
  });

  it('has several generations on every side', () => {
    expect(people.length).toBeGreaterThan(25);
    expect(ancestors(tree, defaultRoot(tree)!).length).toBeGreaterThan(15);
  });
});
