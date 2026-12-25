/** The work folder: written by the local server (any browser) or by the browser itself (Chrome, Edge). */
import { writeFolder, type WorkFile } from './export';

const HEADERS = { 'x-geneoatlas': '1' };
const BACKUP = 'geneoatlas-backup.json';

export interface ServerStatus { path: string | null; hasBackup: boolean; suggestion: string }

export interface Target {
  name: string;
  write(files: WorkFile[]): Promise<void>;
  readBackup(): Promise<Blob | undefined>;
}

const api = async (path: string, init: RequestInit = {}) => {
  const res = await fetch(`api/workfolder${path}`, { ...init, headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
};

/** Undefined when there is no local server, e.g. on the public site. */
export async function serverStatus(): Promise<ServerStatus | undefined> {
  try {
    const status = await (await api('')).json();
    return typeof status.suggestion === 'string' ? status : undefined;
  } catch {
    return undefined;
  }
}

export const setServerFolder = async (path: string): Promise<ServerStatus> =>
  (await api('/config', { method: 'PUT', body: JSON.stringify({ path }) })).json();

export function serverTarget(path: string): Target {
  // Photos never change: send each one once.
  const sent = new Set<string>();
  return {
    name: path,
    async write(files) {
      for (const { path: name, blob } of files) {
        if (sent.has(name)) continue;
        await api(`/file?name=${encodeURIComponent(name)}`, { method: 'PUT', body: blob });
        if (name.startsWith('media/')) sent.add(name);
      }
    },
    readBackup: async () => api('/backup').then((r) => r.blob(), () => undefined),
  };
}

export const browserTarget = (handle: FileSystemDirectoryHandle): Target => ({
  name: handle.name,
  write: (files) => writeFolder(handle, files),
  readBackup: () => handle.getFileHandle(BACKUP).then((f) => f.getFile()).catch(() => undefined),
});
