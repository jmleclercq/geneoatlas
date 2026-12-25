/**
 * Lets the application save into a folder of this computer when it is served by `npm run dev` or
 * `npm run preview`. Only pages opened on this computer may use it.
 */
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, readFile, realpath, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Plugin } from 'vite';

const DATA = 'geneoatlas-data';
const BACKUP = `${DATA}/geneoatlas-backup.json`;
const OLD_BACKUP = 'geneoatlas-backup.json';
const FILES = /^(geneoatlas-notes(-previous)?\.md|geneoatlas-README\.txt|geneoatlas-data\/geneoatlas-backup(\.previous|\.before-import)?\.json|media\/[\p{L}\p{N}_-]+\.[a-z0-9]{2,5})$/u;

export const isAllowedFile = (name: string) => FILES.test(name);

const inside = (parent: string, child: string) => {
  const path = relative(parent, child);
  return path !== '' && !path.startsWith('..') && !path.startsWith(sep);
};

/** A visible folder of the user's home, outside the project (whose files the server can publish). */
export async function checkFolder(input: string, home: string, project: string): Promise<string> {
  const path = resolve(home, input.replace(/^~(?=$|\/)/, home));
  const valid = (p: string) =>
    inside(home, p) && !relative(home, p).split(sep).some((part) => part.startsWith('.')) &&
    p !== project && !inside(project, p);
  if (!valid(path)) throw new Error('forbidden');
  await mkdir(path, { recursive: true });
  const real = await realpath(path); // a link must not lead elsewhere
  if (!valid(real)) throw new Error('forbidden');
  return real;
}

const LOOPBACK = /^(127\.|::1$|::ffff:127\.)/;

/** Refuses other machines, other web sites and rebound host names. */
export function isLocalRequest(req: IncomingMessage): boolean {
  const host = req.headers.host ?? '';
  const origin = req.headers.origin;
  return LOOPBACK.test(req.socket.remoteAddress ?? '') &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) &&
    (!origin || origin === `http://${host}`) &&
    // A custom header cannot be sent by another site's form.
    req.headers['x-geneoatlas'] === '1';
}

/**
 * Earlier versions wrote everything at the top of the folder. Their files are moved, never deleted:
 * backups beside the new one, the files no longer made into "old".
 */
async function tidy(folder: string) {
  const names = await readdir(folder);
  if (!names.includes(OLD_BACKUP)) return;
  await mkdir(join(folder, DATA, 'old'), { recursive: true });
  for (const name of names) {
    const backup = /^geneoatlas-backup(\.[\w-]+)?\.json$/.test(name);
    if (backup || name === 'geneoatlas.ged' || name === 'photos.csv') {
      await rename(join(folder, name), join(folder, DATA, backup ? '' : 'old', name));
    }
  }
}

export interface Options { config: string; home?: string; project?: string }

export function workFolderHandler({ config, home = homedir(), project = process.cwd() }: Options) {
  const current = async (): Promise<string | null> => {
    try {
      return await checkFolder(JSON.parse(await readFile(config, 'utf8')).path, home, project);
    } catch {
      return null;
    }
  };

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith('/api/workfolder')) return next();
    const reply = (status: number, body: unknown = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    if (!isLocalRequest(req)) return reply(403);
    const action = `${req.method} ${url.pathname.slice('/api/workfolder'.length) || '/'}`;
    try {
      const folder = await current();
      const exists = (path: string) => stat(path).then((s) => s, () => undefined);
      const backupIn = async (path: string) =>
        (await exists(join(path, BACKUP))) ? join(path, BACKUP)
          : (await exists(join(path, OLD_BACKUP))) ? join(path, OLD_BACKUP) : undefined;
      const status = async (path: string | null) =>
        ({ path, hasBackup: !!path && !!(await backupIn(path)), suggestion: join(home, 'Documents', 'GeneoAtlas') });

      if (action === 'GET /') return reply(200, await status(folder));
      if (action === 'PUT /config') {
        let body = '';
        for await (const chunk of req) if ((body += chunk).length > 4096) return reply(413);
        const path = await checkFolder(String(JSON.parse(body).path), home, project);
        await writeFile(config, JSON.stringify({ path }));
        return reply(200, await status(path));
      }
      if (!folder) return reply(409);
      if (action === 'GET /backup') {
        const path = await backupIn(folder);
        if (!path) return reply(404);
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        return await pipeline(createReadStream(path), res);
      }
      const name = url.searchParams.get('name') ?? '';
      if (action === 'PUT /file' && isAllowedFile(name)) {
        // A link must not turn the data folder into a way out.
        if (name.startsWith(`${DATA}/`)) {
          await mkdir(join(folder, DATA), { recursive: true });
          if (!inside(folder, await realpath(join(folder, DATA)))) return reply(403);
          await tidy(folder);
        }
        const path = join(folder, name);
        await mkdir(dirname(path), { recursive: true });
        if (!inside(folder, join(await realpath(dirname(path)), basename(path))) ) return reply(403);
        // Once a day, keep the backup as it was before being replaced.
        if (name === BACKUP && (await exists(path))) {
          const dated = join(folder, DATA, `geneoatlas-backup.${new Date().toISOString().slice(0, 10)}.json`);
          if (!(await exists(dated))) await copyFile(path, dated);
        }
        // Write aside then rename, so that an interruption cannot leave half a file.
        const part = `${path}.part`;
        try {
          await rm(part, { force: true });
          await pipeline(req, createWriteStream(part, { flags: 'wx' }));
          await rename(part, path);
        } finally {
          await rm(part, { force: true });
        }
        return reply(200);
      }
      return reply(404);
    } catch (error) {
      return reply(error instanceof Error && error.message === 'forbidden' ? 403 : 500);
    }
  };
}

export function workFolder(options: Options): Plugin {
  return {
    name: 'geneoatlas-work-folder',
    configureServer: (server) => { server.middlewares.use(workFolderHandler(options)); },
    configurePreviewServer: (server) => { server.middlewares.use(workFolderHandler(options)); },
  };
}
