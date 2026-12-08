import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base: the built folder works from any static host or sub-path (and from a zip opened locally via `vite preview`).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022', sourcemap: false },
});
