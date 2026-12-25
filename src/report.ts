/**
 * What the user changed, written as a list to carry over by hand into their genealogy software.
 * Importing a partial or rewritten GEDCOM file can duplicate or damage data, a list cannot.
 */
import { parseDate, typedDate } from './gedcom';
import { townName } from './model';
import type { Added, Edit, Review } from './store';
import type { Family, LifeEvent, Tree } from './types';

export interface ReportInput {
  /** The tree as imported, without any correction. */
  original: Tree;
  edits: Record<string, Edit>;
  added: Record<string, Added[]>;
  photos: { file: string; place: string; caption: string; person?: string; reported?: boolean }[];
  /** The imported file the list refers to. */
  source?: { name: string; date: string; done?: number; pending?: number };
  review?: Review[];
  keyOf: (id: string) => string;
  t: (key: string, params?: Record<string, string | number>) => string;
  /** Writings of places, with the one the application uses. */
  places?: Map<string, string>;
}

const line = (text: string) => text.replace(/\s+/g, ' ').trim();

/** One line saying what a doubt is about. */
export function describeReview(r: Review, t: ReportInput['t']) {
  const show = (v?: { place?: string; address?: string; year?: number; date?: string; sort?: number }) =>
    [v?.date ? typedDate(parseDate(v.date).sort) : v?.sort ? typedDate(v.sort) : v?.year, v?.address, v?.place]
      .filter(Boolean).join(', ');
  return {
    title: line(`${r.who} · ${t(`event.${r.event}`)}`),
    reason: t(`review.${r.type}`),
    mine: show(r.home ?? r.edit),
    file: r.type === 'conflict' || r.type === 'home' ? show(r.before) || t('report.empty') : '',
  };
}

export function buildReport({ original, edits, added, photos, keyOf, t, places = new Map(), source, review = [] }: ReportInput): string {
  const sections = new Map<string, string[]>();
  const add = (title: string, ...lines: string[]) => sections.set(title, [...(sections.get(title) ?? []), ...lines]);
  const nameOf = (id?: string) => original.people.get(id ?? '')?.name ?? '?';

  const couple = (f: Family) => ({
    key: keyOf(f.id), title: line(`${nameOf(f.husband)} × ${nameOf(f.wife)} (${f.id.replace(/@/g, '')})`), events: f.events,
  });
  // A couple follows one of its spouses, so that nothing about a person is left far down the list.
  const spouseOf = (f: Family) => [f.husband, f.wife].find((id) => original.people.has(id ?? ''));
  const families = [...original.families.values()];
  const owners = [
    ...[...original.people.values()].flatMap((p) => [
      { key: keyOf(p.id), title: line(`${p.name} (${p.id.replace(/@/g, '')})`), events: p.events },
      ...families.filter((f) => spouseOf(f) === p.id).map(couple),
    ]),
    ...families.filter((f) => !spouseOf(f)).map(couple),
  ];

  const change = (label: string, before: string | undefined, after: string) =>
    `  - ${label}: ${before ? line(before) : t('report.empty')} → **${line(after)}**`;

  const correction = (event: LifeEvent, edit: Edit) => {
    const lines: string[] = [];
    if (edit.place && edit.place !== event.place) lines.push(change(t('notes.town'), event.place, edit.place));
    if (edit.address && edit.address !== event.address) lines.push(change(t('notes.address'), event.address, edit.address));
    const date = edit.date ? typedDate(parseDate(edit.date).sort) : '';
    if (date && date !== typedDate(event.sort)) lines.push(change(t('edit.date'), typedDate(event.sort), date));
    if (edit.coords && !edit.carried) lines.push(`  - ${t('report.position')}: ${edit.coords[1].toFixed(6)}, ${edit.coords[0].toFixed(6)}`);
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
    for (const p of photos.filter((x) => x.person === key && !x.reported)) {
      add(title, `- [ ] ${t('report.photo')} \`${p.file}\` — ${line([townName(p.place), p.caption].filter(Boolean).join(', '))}`);
    }
  }
  const known = new Set(owners.map((o) => o.key));
  for (const p of photos.filter((x) => !x.reported && (!x.person || !known.has(x.person)))) {
    add(t('report.otherPhotos'), `- [ ] \`${p.file}\` — ${line([p.place, p.caption].filter(Boolean).join(', '))}`);
  }

  for (const item of review) {
    const { title, reason, mine, file } = describeReview(item, t);
    add(t('review.section'), `- [ ] ${title} — ${reason}`,
      ...(mine ? [`  - ${t('review.mine')}: **${line(mine)}**`] : []),
      ...(file ? [`  - ${t('review.file')}: ${line(file)}`] : []));
  }

  // Writings of the file that mean the same town: worth unifying at the source.
  const written = new Set([...original.people.values(), ...original.families.values()].flatMap((x) => x.events).map((e) => e.place));
  for (const [from, to] of [...places].sort((a, b) => a[1].localeCompare(b[1]))) {
    if (from !== to && written.has(from)) add(t('report.harmonise'), `- [ ] ${line(from)} → **${line(to)}**`);
  }

  const about = source ? [
    t('report.source', { name: line(source.name), date: source.date }),
    ...(source.done !== undefined ? [t('report.tally', { done: source.done, pending: source.pending ?? 0, review: review.length })] : []),
    '',
  ] : [];

  return [`# ${t('report.title')}`, '', t('report.intro'), '', ...about,
    ...(sections.size ? [...sections].flatMap(([title, lines]) => [`## ${title}`, '', ...lines, '']) : [t('report.none'), '']),
  ].join('\n');
}
