import { defineConfig } from 'vite';
import { workFolder } from './server/workfolder.ts';

export default defineConfig({
  // Relative base so the build also works under https://<user>.github.io/geneoatlas/
  base: './',
  plugins: [workFolder({ config: '.workfolder.json' })],
  server: {
    fs: {
      // Personal files lying in the project must never be served, especially with --host.
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '*.{ged,gedz,GED,GEDZ}', 'geneoatlas-backup*.json', '.workfolder.json'],
    },
  },
});
