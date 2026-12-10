import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { benchPlugin } from './bench/vitePlugin.ts';

// Relative base: the built folder works from any static host or sub-path (and from a zip opened locally via `vite preview`).
// The bench plugin only runs on the dev server: it serves the picture scorecard's saving (see bench/index.html).
export default defineConfig({
  base: './',
  plugins: [react(), benchPlugin()],
  build: { target: 'es2022', sourcemap: false },
});
