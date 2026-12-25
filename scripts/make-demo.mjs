/**
 * Builds the demonstration family: public/demo.ged, its portraits and the list of its pictures.
 * A portrait is the generated picture public/demo/portraits/<id>.jpg when there is one, else a drawing made here.
 * Everyone here is invented. Run with: node scripts/make-demo.mjs
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const PLACES = {
  paris: ['Paris, Île-de-France, France', 48.8566, 2.3522],
  meaux: ['Meaux, Seine-et-Marne, France', 48.9601, 2.8788],
  douarnenez: ['Douarnenez, Finistère, France', 48.0917, -4.3286],
  quimper: ['Quimper, Finistère, France', 47.996, -4.097],
  pontcroix: ['Pont-Croix, Finistère, France', 48.0413, -4.4874],
  nantes: ['Nantes, Loire-Atlantique, France', 47.2184, -1.5536],
  colmar: ['Colmar, Haut-Rhin, France', 48.0794, 7.3585],
  ribeauville: ['Ribeauvillé, Haut-Rhin, France', 48.195, 7.319],
  mulhouse: ['Mulhouse, Haut-Rhin, France', 47.7508, 7.3359],
  genova: ['Genova, Liguria, Italia', 44.4056, 8.9463],
  savona: ['Savona, Liguria, Italia', 44.3091, 8.4772],
  nice: ['Nice, Alpes-Maritimes, France', 43.7102, 7.262],
  marseille: ['Marseille, Bouches-du-Rhône, France', 43.2965, 5.3698],
  newyork: ['New York, New York, USA', 40.7128, -74.006],
};

// [id, given, surname, sex, birth, birthPlace, death, deathPlace, occupation, residences, note]
const PEOPLE = [
  ['me', 'Camille', 'Martel', 'F', 1994, 'paris', null, null, 'Architecte', [], ''],
  ['bro', 'Hugo', 'Martel', 'M', 1997, 'paris', null, null, null, [], ''],
  ['pa', 'Philippe', 'Martel', 'M', 1965, 'paris', null, null, 'Ingénieur', [], ''],
  ['ma', 'Isabelle', 'Ferrando', 'F', 1967, 'nice', null, null, 'Professeure', [], ''],

  ['g1', 'Lucien', 'Martel', 'M', '4 MAR 1932', 'paris', 2014, 'nice', 'Boulanger', [
    [1940, 'douarnenez', 'Quai du Port-Rhu'],
    [1958, 'paris', '48 rue Descartes'],
    [1996, 'nice', 'Rue Droite'],
  ], 'Évacué à Douarnenez pendant la guerre, chez ses grands-parents maternels.'],
  ['g2', 'Monique', 'Weiss', 'F', 1935, 'colmar', 2019, 'nice', 'Vendeuse', [
    [1953, 'paris', '63 rue de Sèvres'],
    [1958, 'paris', '48 rue Descartes'],
  ], ''],
  ['g3', 'Marco', 'Ferrando', 'M', 1936, 'genova', 2008, 'marseille', 'Maçon', [
    [1957, 'marseille', ''],
    [1966, 'nice', 'Rue Droite'],
  ], ''],
  ['g4', 'Josette', 'Aubry', 'F', 1941, 'nantes', 2022, 'nice', 'Infirmière', [], ''],

  ['a1', 'Henri', 'Martel', 'M', 1902, 'meaux', 1976, 'paris', 'Boulanger', [
    [1927, 'paris', '28 rue des Blancs-Manteaux'],
    [1946, 'paris', '81 rue Mouffetard'],
  ], ''],
  ['a2', 'Anna', 'Le Bihan', 'F', 1906, 'douarnenez', 1989, 'douarnenez', 'Ouvrière à la conserverie', [
    [1924, 'paris', '67 rue de Turenne'],
    [1927, 'paris', '28 rue des Blancs-Manteaux'],
  ], ''],
  ['a3', 'Joseph', 'Weiss', 'M', 1904, 'colmar', 1981, 'colmar', 'Vigneron', [
    [1929, 'colmar', '7 rue des Marchands'],
  ], 'En 1931, il habite 3 rue des Clefs à Colmar, au-dessus de la cave.'],
  ['a4', 'Marie', 'Klein', 'F', 1909, 'ribeauville', 1993, 'colmar', null, [], ''],
  ['a5', 'Giovanni', 'Ferrando', 'M', 1908, 'savona', 1975, 'genova', 'Docker', [
    [1933, 'genova', 'Via di Prè'],
  ], ''],
  ['a6', 'Lucia', 'Bianchi', 'F', 1912, 'genova', 1998, 'nice', 'Couturière', [], ''],
  ['a7', 'Paul', 'Aubry', 'M', 1910, 'nantes', 1970, 'nantes', 'Instituteur', [], ''],
  ['a8', 'Germaine', 'Roux', 'F', 1914, 'nantes', 2001, 'nantes', null, [], ''],

  ['b1', 'Auguste', 'Martel', 'M', 1873, 'meaux', 1938, 'paris', 'Marchand de vin', [
    [1908, 'paris', '86 rue Mouffetard'],
  ], ''],
  ['b2', 'Louise', 'Perrin', 'F', 1878, 'meaux', 1952, 'paris', 'Marchande des quatre saisons', [
    [1912, 'paris', '81 rue Mouffetard'],
  ], ''],
  ['b3', 'Yves', 'Le Bihan', 'M', 1876, 'pontcroix', 1945, 'douarnenez', 'Marin pêcheur', [
    [1902, 'douarnenez', 'Quai du Port-Rhu'],
  ], ''],
  ['b4', 'Corentine', 'Kerloc’h', 'F', 1881, 'quimper', 1960, 'douarnenez', 'Dentellière', [], ''],
  ['b5', 'Antoine', 'Weiss', 'M', 1871, 'ribeauville', 1944, 'colmar', 'Tonnelier', [], ''],
  ['b6', 'Salomé', 'Muller', 'F', 1875, 'mulhouse', 1950, 'colmar', 'Tisserande', [], ''],
  ['b9', 'Andrea', 'Ferrando', 'M', 1880, 'savona', 1951, 'genova', 'Calfat', [], ''],
  ['b10', 'Rosa', 'Parodi', 'F', 1884, 'savona', 1962, 'genova', null, [], ''],
  ['x1', 'Émile', 'Martel', 'M', 1899, 'meaux', 1968, 'newyork', 'Pâtissier', [
    [1923, 'newyork', 'Mulberry Street'],
  ], ''],

  ['c1', 'Pierre', 'Martel', 'M', 1844, 'meaux', 1911, 'meaux', 'Meunier', [], ''],
  ['c2', 'Victoire', 'Lambert', 'F', 1850, 'meaux', 1921, 'meaux', null, [], ''],
  ['c5', 'Alain', 'Le Bihan', 'M', 1848, 'pontcroix', 1903, 'pontcroix', 'Marin pêcheur', [], ''],
  ['c6', 'Marie-Jeanne', 'Guillou', 'F', 1852, 'pontcroix', 1924, 'douarnenez', null, [], ''],
];

// [id, husband, wife, children, year, place]
const FAMILIES = [
  ['F0', 'pa', 'ma', ['me', 'bro'], 1992, 'paris'],
  ['F1', 'g1', 'g2', ['pa'], 1958, 'paris'],
  ['F2', 'g3', 'g4', ['ma'], 1964, 'marseille'],
  ['F3', 'a1', 'a2', ['g1'], 1927, 'paris'],
  ['F4', 'a3', 'a4', ['g2'], 1932, 'colmar'],
  ['F5', 'a5', 'a6', ['g3'], 1933, 'genova'],
  ['F6', 'a7', 'a8', ['g4'], 1938, 'nantes'],
  ['F7', 'b1', 'b2', ['x1', 'a1'], 1897, 'meaux'],
  ['F8', 'b3', 'b4', ['a2'], 1902, 'douarnenez'],
  ['F9', 'b5', 'b6', ['a3'], 1899, 'colmar'],
  ['F10', 'b9', 'b10', ['a5'], 1905, 'savona'],
  ['F11', 'c1', 'c2', ['b1'], 1870, 'meaux'],
  ['F12', 'c5', 'c6', ['b3'], 1873, 'pontcroix'],
];

/* ---------- portraits ---------- */

const SKIN = ['#f1c9a5', '#e8b98f', '#f5d3b3', '#dda77b'];
const HAIR = ['#2b1d14', '#5a3a22', '#8a5a2b', '#b98a4e', '#3d2b1f', '#a4472b'];
const CLOTHES = ['#35495e', '#6d4c41', '#4a5d45', '#7b3f4c', '#2f4858', '#8a6d3b'];
const BACK = ['#d9cbb2', '#c9d3d1', '#d8c3b8', '#cfc8dc', '#c6d0bd'];

/** A small drawn portrait: clearly an illustration, never mistaken for a photograph of a real person. */
function portrait(index, sex, year) {
  const pick = (list, shift = 0) => list[(index * 7 + shift) % list.length];
  const old = year < 1945;
  const hair = pick(HAIR, 1), skin = pick(SKIN), coat = pick(CLOTHES, 2), back = pick(BACK, 3);
  const woman = sex === 'F';
  const long = woman && index % 3 !== 0;
  const shape = woman
    ? [
      long ? `<path d="M52 92c-4-52 100-60 98 2l4 62c-18 12-30 6-32-8l-32-4-34 6c-6-4-8-30-4-58z" fill="${hair}"/>` : `<circle cx="100" cy="46" r="24" fill="${hair}"/>`,
      `<path d="M60 90c-2-46 82-50 80 0-8-6-16-22-22-28-10 12-34 22-58 28z" fill="${hair}"/>`,
    ]
    : ['', `<path d="M60 86c-6-48 86-52 80 0-4-10-6-22-14-26-16 8-42 4-52-4-10 8-10 20-14 30z" fill="${hair}"/>`];
  const extra = [
    !woman && old && index % 2 === 0 ? `<path d="M78 120c8-10 36-10 44 0-8 4-14 2-22-1-8 3-14 5-22 1z" fill="${hair}"/>` : '',
    !woman && year < 1890 ? `<path d="M68 112c6 42 58 42 64 0 4 52-68 52-64 0z" fill="${hair}"/>` : '',
    !woman && old && index % 4 === 1 ? '<path d="M54 68c6-34 86-34 92 0 8 2 14 6 12 10H42c-2-4 4-8 12-10z" fill="#3b3b40"/>' : '',
    woman && year < 1890 ? '<path d="M56 74c2-42 86-42 88 0-20-18-68-18-88 0z" fill="#efe9df"/>' : '',
    index % 5 === 2 ? '<g fill="none" stroke="#3b2f2a" stroke-width="3"><circle cx="82" cy="94" r="11"/><circle cx="118" cy="94" r="11"/><path d="M93 94h14"/></g>' : '',
    old && woman ? '<path d="M78 158q22 16 44 0l-6-6H84z" fill="#efe9df"/>' : '',
    old && !woman ? '<path d="M84 152l16 18 16-18-16-6z" fill="#efe9df"/><path d="M96 162h8l3 20-7 8-7-8z" fill="#2b2b30"/>' : '',
  ].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
<rect width="200" height="200" fill="${back}"/>
${shape[0]}
<path d="M30 200c2-42 34-52 70-52s68 10 70 52z" fill="${coat}"/>
<path d="M86 128h28v24q-14 12-28 0z" fill="${skin}"/>
<ellipse cx="100" cy="94" rx="40" ry="47" fill="${skin}"/>
${shape[1]}
<g fill="#2e221c"><circle cx="83" cy="95" r="4"/><circle cx="117" cy="95" r="4"/></g>
<path d="M74 83q9-6 18-1M108 82q9-5 18 1" stroke="${hair}" stroke-width="3" fill="none" stroke-linecap="round"/>
<path d="M100 98v12q0 4-5 4" stroke="#b87f5c" stroke-width="2.5" fill="none" stroke-linecap="round"/>
<path d="M87 123q13 ${index % 3 ? 9 : 5} 26 0" stroke="#9c4f45" stroke-width="3.5" fill="none" stroke-linecap="round"/>
${extra}${old ? '\n<rect width="200" height="200" fill="#8b6b3d" opacity=".22" style="mix-blend-mode:multiply"/>' : ''}
</svg>
`;
}

/* ---------- GEDCOM ---------- */

const lines = ['0 HEAD', '1 SOUR GeneoAtlas demo (fictitious family)', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8'];

function place(level, key) {
  const [name, lat, lon] = PLACES[key];
  lines.push(`${level} PLAC ${name}`, `${level + 1} MAP`,
    `${level + 2} LATI ${lat < 0 ? 'S' : 'N'}${Math.abs(lat)}`, `${level + 2} LONG ${lon < 0 ? 'W' : 'E'}${Math.abs(lon)}`);
}

function event(tag, date, key, address) {
  lines.push(`1 ${tag}`);
  if (date) lines.push(`2 DATE ${date}`);
  if (key) place(2, key);
  if (address) lines.push(`2 ADDR ${address}`);
}

mkdirSync('public/demo/portraits', { recursive: true });
PEOPLE.forEach(([id, given, surname, sex, birth, born, death, died, job, homes, note], i) => {
  lines.push(`0 @${id}@ INDI`, `1 NAME ${given} /${surname}/`, `1 SEX ${sex}`);
  event('BIRT', birth, born);
  if (job) lines.push(`1 OCCU ${job}`);
  for (const [year, where, address] of homes) event('RESI', year, where, address);
  if (death) event('DEAT', death, died);
  if (note) lines.push(`1 NOTE ${note}`);
  const generated = existsSync(`public/demo/portraits/${id}.jpg`);
  lines.push('1 OBJE', `2 FILE demo/portraits/${id}.${generated ? 'jpg' : 'svg'}`);
  for (const [family, husband, wife, children] of FAMILIES) {
    if (children.includes(id)) lines.push(`1 FAMC @${family}@`);
    if (husband === id || wife === id) lines.push(`1 FAMS @${family}@`);
  }
  if (!generated) writeFileSync(`public/demo/portraits/${id}.svg`, portrait(i, sex, parseInt(String(birth).slice(-4), 10)));
});
for (const [id, husband, wife, children, year, where] of FAMILIES) {
  lines.push(`0 @${id}@ FAM`, `1 HUSB @${husband}@`, `1 WIFE @${wife}@`, ...children.map((c) => `1 CHIL @${c}@`));
  event('MARR', year, where);
}
lines.push('0 TRLR', '');
writeFileSync('public/demo.ged', lines.join('\n'));

/* ---------- photographs of the addresses ---------- */

const PHOTOS = [
  ['28 rue des Blancs-Manteaux', 'blancs-manteaux'],
  ['48 rue Descartes', 'descartes'],
  ['63 rue de Sèvres', 'sevres'],
  ['67 rue de Turenne', 'turenne'],
  ['81 rue Mouffetard', 'mouffetard-81'],
  ['86 rue Mouffetard', 'mouffetard-86'],
];
writeFileSync('public/demo/photos.json', `${JSON.stringify(PHOTOS.map(([address, file]) => ({
  place: PLACES.paris[0], address, caption: `${address} · Eugène Atget`, file: `demo/photos/${file}.jpg`,
})), null, 2)}\n`);
console.log(`${PEOPLE.length} people, ${FAMILIES.length} families, ${PHOTOS.length} photographs`);
