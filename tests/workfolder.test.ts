import { mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { createServer, request, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkFolder, isAllowedFile, workFolderHandler } from '../server/workfolder';

let home: string;
let server: Server;
let port: number;

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), 'geneoatlas-'));
  const handler = workFolderHandler({ config: join(home, 'config.json'), home, project: join(home, 'project') });
  server = createServer((req, res) => handler(req, res, () => res.end('next')));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  port = (server.address() as { port: number }).port;
});
afterAll(async () => {
  server.close();
  await rm(home, { recursive: true, force: true });
});

const call = (method: string, path: string, body = '', headers: Record<string, string> = {}) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request({ port, host: '127.0.0.1', method, path: `/api/workfolder${path}`, headers: { 'x-geneoatlas': '1', ...headers } }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode!, body: data }));
    });
    req.on('error', reject);
    req.end(body);
  });

describe('work folder', () => {
  it('only accepts its own file names', () => {
    expect(['geneoatlas-notes.md', 'photos.csv', 'media/lyon-a1.jpg'].every(isAllowedFile)).toBe(true);
    expect(['../x', 'media/../x.jpg', '/etc/passwd', 'media/a/b.jpg', 'other.txt'].some(isAllowedFile)).toBe(false);
  });

  it('only accepts visible folders of the home, outside the project', async () => {
    const project = join(home, 'project');
    for (const bad of ['/etc', '~', '../x', '~/.ssh', '~/project', '~/project/inside']) {
      await expect(checkFolder(bad, home, project), bad).rejects.toThrow('forbidden');
    }
    await symlink('/tmp', join(home, 'escape'));
    await expect(checkFolder('~/escape', home, project)).rejects.toThrow('forbidden');
  });

  it('writes files and keeps the previous backup', async () => {
    expect((await call('PUT', '/config', JSON.stringify({ path: '~/work' }))).status).toBe(200);
    for (const content of ['first', 'second']) {
      expect((await call('PUT', '/file?name=geneoatlas-backup.json', content)).status).toBe(200);
    }
    expect((await call('GET', '/backup')).body).toBe('second');
    const day = new Date().toISOString().slice(0, 10);
    expect(await readFile(join(home, 'work', `geneoatlas-backup.${day}.json`), 'utf8')).toBe('first');
    expect((await call('PUT', '/file?name=../out.ged', 'x')).status).toBe(404);
  });

  it('refuses other sites and other hosts', async () => {
    expect((await call('GET', '', '', { 'x-geneoatlas': '' })).status).toBe(403);
    expect((await call('GET', '', '', { origin: 'http://example.org' })).status).toBe(403);
    expect((await call('GET', '', '', { host: 'attacker.example' })).status).toBe(403);
  });
});
