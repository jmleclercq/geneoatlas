/** Names and writes the files of the work folder. */

/** The application's own files live apart, so that nobody edits them by mistake. */
export const DATA = 'geneoatlas-data';
/** The work as it was before the last import of a newer file. */
export const BEFORE_IMPORT = `${DATA}/geneoatlas-backup.before-import.json`;
export const BACKUP = `${DATA}/geneoatlas-backup.json`;
/** Where earlier versions put it, and files they wrote that are no longer made. */
export const OLD_BACKUP = 'geneoatlas-backup.json';
export const OBSOLETE = ['geneoatlas.ged', 'photos.csv'];

export const slug = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photo';

export interface WorkFile { path: string; blob: Blob }

/** Writes into a folder chosen by the user. Only our own files are written. */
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
  await tidy(folder);
}

/** Removes what an earlier version left at the top, once the new backup is written. */
async function tidy(folder: FileSystemDirectoryHandle) {
  try {
    await folder.getFileHandle(OLD_BACKUP);
  } catch {
    return; // not a folder of an earlier version
  }
  for (const name of [OLD_BACKUP, ...OBSOLETE]) await folder.removeEntry(name).catch(() => {});
}
