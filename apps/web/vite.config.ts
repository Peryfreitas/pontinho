import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { benchPlugin } from './bench/vitePlugin.ts';

/**
 * The helpers' engine comes in two builds; the worker always names the plain one (src/helpers/worker.ts), so the
 * other (27 MB, the library's fallback when no path is set) is left out of the site.
 */
function dropUnusedEngine(): Plugin {
  let out = 'dist';
  return {
    name: 'pontinho-drop-unused-engine',
    apply: 'build',
    configResolved: (c) => void (out = join(c.root, c.build.outDir, c.build.assetsDir)),
    closeBundle() {
      for (const f of readdirSync(out)) if (/^ort-wasm-simd-threaded\.asyncify-.*\.wasm$/.test(f)) rmSync(join(out, f));
    },
  };
}

// Relative base: the built folder works from any static host or sub-path (and from a zip opened locally via `vite preview`).
// The bench plugin only runs on the dev server: it serves the picture scorecard's saving (see bench/index.html).
export default defineConfig({
  base: './',
  plugins: [react(), benchPlugin(), dropUnusedEngine()],
  build: { target: 'es2022', sourcemap: false },
});
