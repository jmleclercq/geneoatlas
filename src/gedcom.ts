import type { EventType, Family, LifeEvent, Person, Tree } from './types';

interface Node { tag: string; value: string; xref?: string; children: Node[] }

/** ANSEL, the old GEDCOM character set: signs from 0xA1, and accents written before their letter. */
const ANSEL_SIGNS: Record<number, string> = Object.fromEntries([
  ...[...'ŁØĐÞÆŒʹ·♭®±ƠƯʼ'].map((c, i) => [0xa1 + i, c]),
  ...[...'ʻłøđþæœʺı£ð'].map((c, i) => [0xb0 + i, c]),
  [0xbc, 'ơ'], [0xbd, 'ư'], ...[...'°ℓ℗©♯¿¡'].map((c, i) => [0xc0 + i, c]), [0xcf, 'ß'],
]);
const ANSEL_ACCENTS: Record<number, string> = Object.fromEntries([
  ...[...'\u0309\u0300\u0301\u0302\u0303\u0304\u0306\u0307\u0308\u030c\u030a'].map((c, i) => [0xe0 + i, c]),
  [0xee, '\u030b'], [0xef, '\u0310'], [0xf0, '\u0327'], [0xf1, '\u0328'], [0xf2, '\u0323'], [0xf6, '\u0332'],
]);

function ansel(bytes: Uint8Array) {
  const out: string[] = [];
  let accents = '';
  for (const byte of bytes) {
    if (byte >= 0xe0 && ANSEL_ACCENTS[byte]) { accents += ANSEL_ACCENTS[byte]; continue; }
    out.push(byte < 0x80 ? String.fromCharCode(byte) : ANSEL_SIGNS[byte] ?? '\ufffd', accents);
    accents = '';
  }
  return out.join('').normalize('NFC');
}

/**
 * Decodes a GEDCOM file. The CHAR header is often wrong, so bytes that are valid UTF-8 are read as
 * UTF-8 whatever it says; it only settles the other cases.
 */
export function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 2000));
    const charset = /^\s*1 CHAR (.+?)\s*$/m.exec(head)?.[1].toUpperCase();
    if (charset === 'ANSEL') return ansel(bytes);
    // A file announced as UTF-8 with a few damaged bytes stays UTF-8.
    return new TextDecoder(charset === 'UTF-8' ? 'utf-8' : 'windows-1252').decode(bytes);
  }
}

function toNodes(text: string): Node[] {
  const root: Node = { tag: 'ROOT', value: '', children: [] };
  const stack: Node[] = [root];
  for (const line of text.split(/\r\n|\r|\n/)) {
    const m = /^\s*(\d+) (?:(@[^@]+@) )?(\S+)(?: (.*))?$/.exec(line);
    if (!m) continue;
    const level = Number(m[1]);
    const node: Node = { xref: m[2], tag: m[3].toUpperCase(), value: m[4] ?? '', children: [] };
    const depth = Math.min(level, stack.length - 1);
    const parent = stack[depth];
    if (node.tag === 'CONC') parent.value += node.value;
    else if (node.tag === 'CONT') parent.value += '\n' + node.value;
    else {
      parent.children.push(node);
      stack.length = depth + 1;
      stack.push(node);
    }
  }
  return root.children;
}

const child = (n: Node | undefined, tag: string) => n?.children.find((c) => c.tag === tag);
const value = (n: Node | undefined, tag: string) => child(n, tag)?.value.trim() || undefined;

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function parseDate(raw = ''): { year?: number; sort: number } {
  const text = raw.toUpperCase();
  if (text.includes('@#DFRENCH R@')) {
    // French Republican calendar: year 1 started in September 1792.
    const an = /(\d+)\s*(?:$|AND|TO)/.exec(text)?.[1];
    if (!an) return { sort: 0 };
    const year = 1792 + Number(an);
    return { year, sort: year * 10000 };
  }
  const m = /(?:(\d{1,2}) )?(?:\b([A-Z]{3}) )?\b(\d{3,4})\b/.exec(text);
  if (!m) return { sort: 0 };
  const month = m[2] ? MONTHS.indexOf(m[2]) + 1 : 0;
  const day = month && m[1] ? Number(m[1]) : 0;
  const year = Number(m[3]);
  return { year, sort: year * 10000 + month * 100 + day };
}

/** Turns a typed date (12/05/1965, 05/1965 or 1965) into its GEDCOM form. */
export function toGedcomDate(input: string): string | undefined {
  const m = /^(?:(?:(\d{1,2})[/.-])?(\d{1,2})[/.-])?(\d{4})$/.exec(input.trim());
  if (!m) return undefined;
  const [, day, month, year] = m;
  if (month && !MONTHS[Number(month) - 1]) return undefined;
  if (day && new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDate() !== Number(day)) return undefined;
  return [day && Number(day), month && MONTHS[Number(month) - 1], year].filter(Boolean).join(' ');
}

/** The reverse, from the sortable form yyyymmdd of a date. */
export function typedDate(sort: number) {
  if (!sort) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  const [year, month, day] = [Math.floor(sort / 10000), Math.floor(sort / 100) % 100, sort % 100];
  return [day && two(day), month && two(month), year].filter(Boolean).join('/');
}

function coordinate(raw: string | undefined): number | undefined {
  const m = /^([NSEW])?\s*(-?\d+(?:\.\d+)?)$/i.exec(raw ?? '');
  if (!m) return undefined;
  return /[SW]/i.test(m[1] ?? '') ? -Number(m[2]) : Number(m[2]);
}

const EVENT_TAGS: Record<string, EventType> = {
  BIRT: 'birth', BAPM: 'baptism', CHR: 'baptism', RESI: 'residence', OCCU: 'occupation',
  MARR: 'marriage', DEAT: 'death', BURI: 'burial', CREM: 'burial',
  CENS: 'residence', EMIG: 'other', IMMI: 'other', NATU: 'other', EVEN: 'other',
};

/** Notes are written inline or point to a shared NOTE record; some software stores HTML in them. */
function notesOf(n: Node, shared: Map<string | undefined, Node>): string[] {
  return n.children
    .filter((c) => c.tag === 'NOTE')
    .map((c) => (shared.get(c.value)?.value ?? c.value).replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '').trim())
    .filter((note) => note && !/^@[^@]+@$/.test(note));
}

/**
 * Software writes addresses as free lines, as structured fields, or both, sometimes without any place:
 * the town is then taken from the address so that the event can still be mapped.
 */
function addressOf(addr: Node | undefined): { address?: string; town?: string } {
  if (!addr) return {};
  const [city, state, country] = ['CITY', 'STAE', 'CTRY'].map((tag) => value(addr, tag)?.trim());
  const parts = [...addr.value.split('\n'), ...['ADR1', 'ADR2', 'CITY'].map((tag) => value(addr, tag) ?? '')]
    .map((x) => x.trim()).filter(Boolean);
  const address = parts.filter((x, i) => parts.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).join(', ');
  const written = city || /\b\d{4,5} +([^,]+)/.exec(address)?.[1].trim();
  const town = written ? [written, state, country].filter(Boolean).join(', ') : address || country;
  return { address: address || undefined, town: town || undefined };
}

/** Where the header says each place keeps its hamlet or street, and in how many fields. */
interface PlaceForm { fields: number; detail: number }

function placeForm(nodes: Node[]): PlaceForm | undefined {
  const fields = value(child(nodes.find((n) => n.tag === 'HEAD'), 'PLAC'), 'FORM')?.split(',') ?? [];
  const detail = fields.findIndex((f) => /subdivision|lieu[ _-]?dit|hamlet|address|adresse/i.test(f));
  return detail < 0 ? undefined : { fields: fields.length, detail };
}

/** Takes the hamlet or street out of a place: it is an address, not part of the town's name. */
function splitPlace(place: string, form: PlaceForm | undefined) {
  const parts = place.split(',');
  const last = form && form.detail === form.fields - 1;
  // Only a detail at the end may itself contain commas.
  if (!form || (last ? parts.length < form.fields : parts.length !== form.fields)) return { place };
  const taken = parts.splice(form.detail, last ? parts.length : 1, '').map((x) => x.trim()).filter(Boolean);
  const town = parts.join(',').trim();
  return taken.length && /[\p{L}\p{N}]/u.test(town) ? { place: town, detail: taken.join(', ') } : { place };
}

function toEvent(n: Node, shared: Map<string | undefined, Node>, form?: PlaceForm): LifeEvent {
  const plac = child(n, 'PLAC');
  const map = child(plac, 'MAP');
  const lat = coordinate(value(map, 'LATI'));
  const lon = coordinate(value(map, 'LONG'));
  const { address, town } = addressOf(child(n, 'ADDR'));
  // A place made of separators only is no place.
  const written = /[\p{L}\p{N}]/u.test(plac?.value ?? '') ? splitPlace(plac!.value.trim(), form) : undefined;
  const place = written?.place ?? town;
  const details = [written?.detail, address].filter(Boolean) as string[];
  return {
    type: EVENT_TAGS[n.tag],
    ...parseDate(value(n, 'DATE')),
    place,
    coords: lat !== undefined && lon !== undefined ? [lon, lat] : undefined,
    address: details.filter((x, i) => !details.some((y, j) => j !== i && y.toLowerCase().includes(x.toLowerCase()) && (y.length > x.length || j < i))).join(', ') || undefined,
    notes: notesOf(n, shared).join('\n') || undefined,
    detail: value(n, 'TYPE') ?? (n.tag === 'OCCU' ? n.value.trim() || undefined : undefined),
  };
}

const eventsOf = (n: Node, shared: Map<string | undefined, Node>, form?: PlaceForm) =>
  n.children.filter((c) => c.tag in EVENT_TAGS).map((c) => toEvent(c, shared, form));

export function parseGedcom(text: string): Tree {
  const nodes = toNodes(text.replace(/^\uFEFF/, ''));
  const objects = new Map(nodes.filter((n) => n.tag === 'OBJE').map((n) => [n.xref, n]));
  const shared = new Map(nodes.filter((n) => n.tag === 'NOTE').map((n) => [n.xref, n]));
  const form = placeForm(nodes);
  const people = new Map<string, Person>();
  const families = new Map<string, Family>();

  for (const n of nodes) {
    if (n.tag === 'INDI' && n.xref) {
      const nameNode = child(n, 'NAME');
      const raw = nameNode?.value ?? '';
      people.set(n.xref, {
        id: n.xref,
        name: raw.replace(/\//g, ' ').replace(/\s+/g, ' ').trim() || '?',
        surname: /\/([^/]*)\//.exec(raw)?.[1].trim() || value(nameNode, 'SURN') || '',
        events: eventsOf(n, shared, form),
        famc: value(n, 'FAMC'),
        fams: n.children.filter((c) => c.tag === 'FAMS').map((c) => c.value.trim()),
        media: n.children
          .filter((c) => c.tag === 'OBJE')
          .map((c) => value(objects.get(c.value) ?? c, 'FILE'))
          .filter((f): f is string => !!f),
        notes: notesOf(n, shared),
      });
    } else if (n.tag === 'FAM' && n.xref) {
      families.set(n.xref, {
        id: n.xref,
        husband: value(n, 'HUSB'),
        wife: value(n, 'WIFE'),
        children: n.children.filter((c) => c.tag === 'CHIL').map((c) => c.value.trim()),
        events: eventsOf(n, shared, form),
        notes: notesOf(n, shared),
      });
    }
  }
  return { people, families };
}
