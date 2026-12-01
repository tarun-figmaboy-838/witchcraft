import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * Cache-busting for the art and audio in public/assets (stable file names): a short content hash
 * per file, exposed as `virtual:asset-hashes` and appended by assetUrl() as `?v=<hash>`. A changed
 * file gets a new URL (players never see stale art after a deploy); unchanged files stay cached.
 */
function assetHashes(): Plugin {
  const id = 'virtual:asset-hashes';
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      return statSync(full).isDirectory() ? walk(full) : [full];
    });
  return {
    name: 'asset-hashes',
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load(resolved) {
      if (resolved !== `\0${id}`) return null;
      const root = path.resolve(import.meta.dirname, 'public');
      const map: Record<string, string> = {};
      for (const file of walk(path.join(root, 'assets'))) {
        map[path.relative(root, file).split(path.sep).join('/')] = createHash('md5').update(readFileSync(file)).digest('hex').slice(0, 8);
      }
      return `export default ${JSON.stringify(map)};`;
    },
  };
}

// Vite serves `public/` as-is (runtime assets only). Editable sources live in `design/`
// and are never imported by the app, so they stay out of the production bundle.
export default defineConfig({
  plugins: [react(), assetHashes()],
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
