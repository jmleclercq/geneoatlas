import { allPhotos, clearPhotos, emptySettings, putPhoto, saveSettings, type Settings } from './store';

const toDataUrl = (b: Blob) =>
  new Promise<string>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.readAsDataURL(b);
  });

export async function buildBackup(settings: Settings): Promise<Blob> {
  const photos = await Promise.all(
    (await allPhotos()).map(async ({ blob, id: _, ...rest }) => ({ ...rest, data: await toDataUrl(blob) })),
  );
  return new Blob([JSON.stringify({ app: 'geneoatlas', version: 1, settings, photos })], { type: 'application/json' });
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Validates the whole file before replacing anything. */
export async function importBackup(file: File): Promise<Settings> {
  const data = JSON.parse(await file.text());
  if (data.app !== 'geneoatlas' || !data.settings || !Array.isArray(data.photos)) throw new Error('bad backup');
  const photos = await Promise.all(
    data.photos.map(async (p: { place: string; caption: string; uid?: string; person?: string; address?: string; reported?: boolean; data: string }) => {
      if (!p.data.startsWith('data:image/')) throw new Error('bad photo');
      return {
        place: String(p.place), caption: String(p.caption ?? ''),
        uid: p.uid && String(p.uid), person: p.person && String(p.person),
        address: p.address && String(p.address),
        reported: p.reported === true,
        blob: await (await fetch(p.data)).blob(),
      };
    }),
  );
  const settings: Settings = { ...emptySettings(), ...data.settings };
  await clearPhotos();
  for (const p of photos) await putPhoto(p);
  await saveSettings(settings);
  return settings;
}
