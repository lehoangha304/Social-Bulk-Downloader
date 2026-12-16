import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const ROOT_DIR = import.meta.dirname;

export default defineConfig({
  root: resolve(ROOT_DIR, 'website'),
  publicDir: resolve(ROOT_DIR, 'website/public'),
  base: '/Social-Bulk-Downloader/',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: resolve(ROOT_DIR, 'dist-website'),
    emptyOutDir: true,
    sourcemap: false,
  },
});
