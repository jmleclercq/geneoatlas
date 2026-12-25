/** Everything the user adds stays in IndexedDB, on this device only. */
import type { GeoEntry } from './geo';
import type { EventType } from './types';

export interface Photo {
  id?: number;
  place: string;
  blob: Blob;
  caption: string;
  /** Unique, used for the file name in the work folder. */
  uid?: string;
  /** "id|name" of the person the picture is attached to in the GEDCOM. */
  person?: string;
  /** The address it shows: it then concerns whoever lived there. */
  address?: string;
  /** A later file holds it: no longer listed as to be added. */
  reported?: boolean;
}

/** A place the user accepted from a note. */
export interface Added {
  type: 'residence' | 'birth';
  place: string;
  address?: string;
  year?: number;
  /** Exact position of the address, [lon, lat]. */
  coords?: [number, number];
  note: string;
}

/** A correction of an event of the file. */
export interface Edit {
  place?: string;
  address?: string;
  coords?: [number, number];
  /** In GEDCOM form, such as 12 MAY 1965. */
  date?: string;
  /** Only the position, kept for the map: the rest is in the file, nothing left to carry over. */
  carried?: boolean;
}

/** A doubt after importing a newer file, waiting for the user's answer. */
export interface Review {
  id: string;
  /** The file says something else; a home with another year; an event or a person not found. */
  type: 'conflict' | 'home' | 'lostEvent' | 'lostPerson';
  who: string;
  event: EventType;
  /** Where the user's version goes if they keep it. */
  ref?: string;
  owner?: string;
  edit?: Edit;
  home?: Added;
  /** The event as the file (or the previous file) has it. */
  before?: { place?: string; address?: string; year?: number; sort: number };
}

export interface Settings {
  gedcom?: string;
  demo?: boolean;
  root?: string;
  geo: Record<string, GeoEntry>;
  addresses: Record<string, string>;
  /** Keyed by "id|name" so that another file cannot inherit them by accident. */
  added: Record<string, Added[]>;
  dismissed: string[];
  edits: Record<string, Edit>;
  review?: Review[];
  /** The imported file, and how much of the user's work it already held. */
  source?: { name: string; date: string; done?: number; pending?: number };
  /** The list of changes as it was before the last import. */
  previousNotes?: string;
}

export const emptySettings = (): Settings => ({ geo: {}, addresses: {}, added: {}, dismissed: [], edits: {} });

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('geneoatlas', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('kv');
      req.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

let db: Promise<IDBDatabase> | undefined;

async function run<T>(name: 'kv' | 'photos', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await (db ??= open())).transaction(name, mode);
  const req = fn(tx.objectStore(name));
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const loadSettings = async (): Promise<Settings> => ({
  ...emptySettings(),
  ...(await run('kv', 'readonly', (s) => s.get('settings'))),
});
export const saveSettings = (v: Settings) => run('kv', 'readwrite', (s) => s.put(v, 'settings'));
export const allPhotos = () => run<Photo[]>('photos', 'readonly', (s) => s.getAll());
export const putPhoto = (p: Photo) => run('photos', 'readwrite', (s) => s.put(p));
export const deletePhoto = (id: number) => run('photos', 'readwrite', (s) => s.delete(id));
export const clearPhotos = () => run('photos', 'readwrite', (s) => s.clear());
/** The folder handle is kept apart: it cannot go into a backup file. */
export const loadFolder = () => run<FileSystemDirectoryHandle | undefined>('kv', 'readonly', (s) => s.get('folder'));
export const saveFolder = (v: FileSystemDirectoryHandle) => run('kv', 'readwrite', (s) => s.put(v, 'folder'));

/** Shrinks large camera pictures to save browser storage. */
export async function shrink(file: Blob, max = 2000): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  if (scale === 1) return file;
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', 0.85));
}
