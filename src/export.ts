/** Builds the work folder: the enriched GEDCOM, the photos and a restorable backup. */
import type { LonLat } from './geo';
import { isEventTag } from './gedcom';
import type { Added, Edit } from './store';

export interface Enrichment {
  /** Corrections of existing events, keyed by their position in the record. */
  edits: (recordId: string, index: number) => Edit | undefined;
  added: (recordId: string) => Added[];
  media: (recordId: string) => { file: string; title: string }[];
  coords: (place: string) => LonLat | undefined;
}

const coordinate = (v: number, positive: string, negative: string) => `${v < 0 ? negative : positive}${Math.abs(v).toFixed(6)}`;

/** GEDCOM limits line length: long texts continue with CONC, new lines with CONT. */
export function textLines(level: number, tag: string, text: string): string[] {
  return text.split('\n').flatMap((line, i) => {
    const parts = line.match(/.{1,200}(?!\s)/gu) ?? [''];
    return parts.map((part, j) =>
      i === 0 && j === 0 ? `${level} ${tag} ${part}` : `${level + 1} ${j ? 'CONC' : 'CONT'} ${part}`);
  });
}

const levelOf = (line: string) => Number(line.slice(0, line.indexOf(' ')));
const tagOf = (line: string) => line.split(' ')[1]?.toUpperCase();

/** Splits lines into blocks, each starting with a line of the given level. */
function blocks(lines: string[], level: number): string[][] {
  const out: string[][] = [];
  for (const line of lines) {
    if (!out.length || levelOf(line) <= level) out.push([line]);
    else out[out.length - 1].push(line);
  }
  return out;
}

/** Sets the value of a level-2 line, keeping its sub-lines; adds it when missing. */
function setLine(event: string[], tag: string, value: string): string[] {
  const parts = blocks(event.slice(1), 2);
  const at = parts.findIndex((b) => tagOf(b[0]) === tag);
  if (at < 0) parts.push([`2 ${tag} ${value}`]);
  else parts[at] = [`2 ${tag} ${value}`, ...parts[at].slice(1).filter((l) => !/^\d+ CON[CT]/.test(l))];
  return [event[0], ...parts.flat()];
}

function addMap(event: string[], coords: Enrichment['coords']): string[] {
  const at = event.findIndex((l) => l.startsWith('2 PLAC '));
  if (at < 0) return event;
  const next = blocks(event.slice(at + 1), 2)[0];
  if (next?.some((l) => l.startsWith('3 MAP'))) return event;
  const c = coords(event[at].slice(7).trim());
  if (!c) return event;
  return [...event.slice(0, at + 1), '3 MAP', `4 LATI ${coordinate(c[1], 'N', 'S')}`, `4 LONG ${coordinate(c[0], 'E', 'W')}`, ...event.slice(at + 1)];
}

/** Returns the original file with the user's additions. Nothing is removed. */
export function enrichGedcom(original: string, e: Enrichment): string {
  const lines = original.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter((l) => l.trim()).map((l) => l.trimStart());
  const out = blocks(lines, 0).flatMap((record) => {
    const [head, ...body] = record;
    if (/^0 HEAD/.test(head)) return record.map((l) => (/^1 CHAR /.test(l) ? '1 CHAR UTF-8' : l));
    const match = /^0 (@[^@]+@) (INDI|FAM)/.exec(head);
    if (!match) return record;
    const id = match[1];
    const added = e.added(id);
    const birthAddress = added.find((a) => a.type === 'birth');
    let index = 0;
    let birthSeen = false;
    const events = blocks(body, 1).map((block) => {
      if (!isEventTag(tagOf(block[0]))) return block;
      // An occupation has no place of its own: homes are recorded as residences.
      const stored = e.edits(id, index++);
      const edit = tagOf(block[0]) === 'OCCU' ? undefined : stored;
      let event = block;
      if (tagOf(block[0]) === 'BIRT' && !birthSeen) {
        birthSeen = true;
        if (birthAddress?.address) event = setLine(event, 'ADDR', birthAddress.address);
        if (birthAddress && !event.some((l) => l.startsWith('2 PLAC '))) event = setLine(event, 'PLAC', birthAddress.place);
      }
      if (edit?.place) {
        // Old coordinates belong to the old place.
        event = blocks(event.slice(1), 2).map((b) => (tagOf(b[0]) === 'PLAC' && b[0].slice(7).trim() !== edit.place ? [b[0]] : b)).flat();
        event = setLine([block[0], ...event], 'PLAC', edit.place);
      }
      if (edit?.address) event = setLine(event, 'ADDR', edit.address);
      if (edit?.date) event = setLine(event, 'DATE', edit.date);
      return addMap(event, edit?.coords ? () => edit.coords : e.coords);
    });
    const extra = added.filter((a) => !(a.type === 'birth' && birthSeen)).flatMap((a) =>
      addMap([
        a.type === 'birth' ? '1 BIRT' : '1 RESI',
        ...(a.year ? [`2 DATE ${a.year}`] : []),
        `2 PLAC ${a.place}`,
        ...(a.address ? [`2 ADDR ${a.address}`] : []),
        ...textLines(2, 'NOTE', a.note),
      ], a.coords ? () => a.coords : e.coords));
    const media = e.media(id).flatMap((m) => [
      '1 OBJE', `2 FILE ${m.file}`, `3 FORM ${m.file.split('.').pop()}`, ...(m.title ? [`2 TITL ${m.title}`] : []),
    ]);
    return [head, ...events.flat(), ...extra, ...media];
  });
  return out.join('\r\n') + '\r\n';
}

export const slug = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photo';

/** A cell starting with = + - @ would be run as a formula by spreadsheet software. */
export const csv = (rows: string[][]) =>
  rows.map((r) => r.map((c) => `"${(/^[=+\-@]/.test(c) ? `'${c}` : c).replace(/"/g, '""')}"`).join(';')).join('\r\n') + '\r\n';

export interface WorkFile { path: string; blob: Blob }

/** Writes into a folder chosen by the user. Only our own files are written; nothing is deleted. */
export async function writeFolder(folder: FileSystemDirectoryHandle, files: WorkFile[]) {
  for (const { path, blob } of files) {
    const parts = path.split('/');
    let dir = folder;
    for (const name of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(name, { create: true });
    const file = await dir.getFileHandle(parts.at(-1)!, { create: true });
    // Photos never change once written.
    if (path.startsWith('media/') && (await file.getFile()).size === blob.size) continue;
    const stream = await file.createWritable();
    await stream.write(blob);
    await stream.close();
  }
}
