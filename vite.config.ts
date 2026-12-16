import { resolve } from 'node:path';
import { build, defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const ROOT_DIR = import.meta.dirname;
const SRC_DIR = resolve(ROOT_DIR, 'src');
const PUBLIC_DIR = resolve(ROOT_DIR, 'public');
const DIST_DIR = resolve(ROOT_DIR, 'dist');

function buildIsolatedChromeScripts(): Plugin {
  return {
    name: 'fb-bulk-downloader-isolated-scripts',
    apply: 'build',
    async closeBundle() {
      if (process.env.VITE_SINGLE_SCRIPT_BUILD === '1') {
        return;
      }
      process.env.VITE_SINGLE_SCRIPT_BUILD = '1';
      try {
        const singleEntries = [
          {
            entry: resolve(SRC_DIR, 'content/content.ts'),
            name: 'FBBulkContent',
            outFile: 'content/content.js',
          },
          {
            entry: resolve(SRC_DIR, 'injected/interceptor.ts'),
            name: 'FBBulkInterceptor',
            outFile: 'injected/interceptor.js',
          },
        ];

        for (const item of singleEntries) {
          await build({
            configFile: false,
            root: SRC_DIR,
            publicDir: false,
            logLevel: 'warn',
            resolve: {
              alias: {
                '@shared': resolve(SRC_DIR, 'shared'),
              },
            },
            build: {
              outDir: DIST_DIR,
              emptyOutDir: false,
              copyPublicDir: false,
              minify: true,
              sourcemap: false,
              lib: {
                entry: item.entry,
                name: item.name,
                formats: ['iife'],
                fileName: () => item.outFile,
              },
            },
          });
        }
      } finally {
        delete process.env.VITE_SINGLE_SCRIPT_BUILD;
      }
    },
  };
}

export default defineConfig({
  root: SRC_DIR,
  publicDir: PUBLIC_DIR,
  base: './',
  resolve: {
    alias: {
      '@shared': resolve(SRC_DIR, 'shared'),
    },
  },
  plugins: [react(), tailwindcss(), buildIsolatedChromeScripts()],
  build: {
    outDir: DIST_DIR,
    emptyOutDir: true,
    sourcemap: false,
    rolldownOptions: {
      input: {
        sidepanel: resolve(SRC_DIR, 'sidepanel/index.html'),
        offscreen: resolve(SRC_DIR, 'offscreen/offscreen.html'),
        'background/service-worker': resolve(SRC_DIR, 'background/service-worker.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'background/service-worker') {
            return 'background/service-worker.js';
          }
          return 'assets/[name]-[hash].js';
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
