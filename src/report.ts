/**
 * What the user changed, written as a list to carry over by hand into their genealogy software.
 * Importing a partial or rewritten GEDCOM file can duplicate or damage data, a list cannot.
 */
import { parseDate, typedDate } from './gedcom';
import { townName } from './model';
import type { Added, Edit } from './store';
import type { LifeEvent, Tree } from './types';

export interface ReportInput {
  /** The tree as imported, without any correction. */
  original: Tree;
  edits: Record<string, Edit>;
  added: Record<string, Added[]>;
  photos: { file: string; place: string; caption: string; person?: string }[];
  keyOf: (id: string) => string;
  t: (key: string, params?: Record<string, string | number>) => string;
  /** Writings of places, with the one the application uses. */
  places?: Map<string, string>;
}

const line = (text: string) => text.replace(/\s+/g, ' ').trim();

export function buildReport({ original, edits, added, photos, keyOf, t, places = new Map() }: ReportInput): string {
  const sections = new Map<string, string[]>();
  const add = (title: string, ...lines: string[]) => sections.set(title, [...(sections.get(title) ?? []), ...lines]);
  const nameOf = (id?: string) => original.people.get(id ?? '')?.name ?? '?';

  const owners = [
    ...[...original.people.values()].map((p) => ({ key: keyOf(p.id), title: line(`${p.name} (${p.id.replace(/@/g, '')})`), events: p.events })),
    ...[...original.families.values()].map((f) => ({
      key: keyOf(f.id), title: line(`${nameOf(f.husband)} × ${nameOf(f.wife)} (${f.id.replace(/@/g, '')})`), events: f.events,
    })),
  ];

  const change = (label: string, before: string | undefined, after: string) =>
    `  - ${label}: ${before ? line(before) : t('report.empty')} → **${line(after)}**`;

  const correction = (event: LifeEvent, edit: Edit) => {
    const lines: string[] = [];
    if (edit.place && edit.place !== event.place) lines.push(change(t('notes.town'), event.place, edit.place));
    if (edit.address && edit.address !== event.address) lines.push(change(t('notes.address'), event.address, edit.address));
    const date = edit.date ? typedDate(parseDate(edit.date).sort) : '';
    if (date && date !== typedDate(event.sort)) lines.push(change(t('edit.date'), typedDate(event.sort), date));
    if (edit.coords) lines.push(`  - ${t('report.position')}: ${edit.coords[1].toFixed(6)}, ${edit.coords[0].toFixed(6)}`);
    return lines;
  };

  for (const { key, title, events } of owners) {
    events.forEach((event, i) => {
      const edit = edits[`${key}#${i}`];
      // An occupation has no place of its own.
      if (!edit || event.type === 'occupation') return;
      const lines = correction(event, edit);
      const when = [event.year, event.place && townName(event.place)].filter(Boolean).join(', ');
      if (lines.length) add(title, `- [ ] ${t('report.fix')} **${t(`event.${event.type}`)}**${when ? ` (${when})` : ''}`, ...lines);
    });
    for (const a of added[key] ?? []) {
      add(title, `- [ ] ${t(a.type === 'birth' ? 'report.addBirth' : 'report.addHome')}`,
        ...(a.year ? [`  - ${t('edit.date')}: **${a.year}**`] : []),
        `  - ${t('notes.town')}: **${line(a.place)}**`,
        ...(a.address ? [`  - ${t('notes.address')}: **${line(a.address)}**`] : []),
        ...(a.coords ? [`  - ${t('report.position')}: ${a.coords[1].toFixed(6)}, ${a.coords[0].toFixed(6)}`] : []),
        ...(a.note ? [`  - ${t('report.note')}: ${line(a.note)}`] : []));
    }
    for (const p of photos.filter((x) => x.person === key)) {
      add(title, `- [ ] ${t('report.photo')} \`${p.file}\` — ${line([townName(p.place), p.caption].filter(Boolean).join(', '))}`);
    }
  }
  const known = new Set(owners.map((o) => o.key));
  for (const p of photos.filter((x) => !x.person || !known.has(x.person))) {
    add(t('report.otherPhotos'), `- [ ] \`${p.file}\` — ${line([p.place, p.caption].filter(Boolean).join(', '))}`);
  }

  // Writings of the file that mean the same town: worth unifying at the source.
  const written = new Set([...original.people.values(), ...original.families.values()].flatMap((x) => x.events).map((e) => e.place));
  for (const [from, to] of [...places].sort((a, b) => a[1].localeCompare(b[1]))) {
    if (from !== to && written.has(from)) add(t('report.harmonise'), `- [ ] ${line(from)} → **${line(to)}**`);
  }

  return [`# ${t('report.title')}`, '', t('report.intro'), '',
    ...(sections.size ? [...sections].flatMap(([title, lines]) => [`## ${title}`, '', ...lines, '']) : [t('report.none'), '']),
  ].join('\n');
}
