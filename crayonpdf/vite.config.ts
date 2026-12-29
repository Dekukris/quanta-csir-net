import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// pdf.js fetches these at run time (CJK character maps, stand-in fonts, image decoders).
// They are served from our own origin so no page ever talks to a CDN.
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  const target = new URL(`./public/pdfjs/${dir}/`, import.meta.url);
  mkdirSync(target, { recursive: true });
  cpSync(new URL(`./node_modules/pdfjs-dist/${dir}/`, import.meta.url), target, {
    recursive: true,
    filter: (src) => !src.includes('quickjs'),
  });
}

// The conversion server, for `npm run dev` and `npm run preview`. Start it with `npm run server`.
const proxy = { '/api': process.env.API_TARGET ?? 'http://127.0.0.1:8080' };

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { proxy },
  preview: { proxy },
  worker: { format: 'es' },
  // These load on demand, so Vite would otherwise find them mid-job and reload the page.
  optimizeDeps: { include: ['dexie', 'pdf-lib', 'jszip', 'pdfjs-dist/legacy/build/pdf.mjs'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
  test: { include: ['tests/unit/**/*.test.ts', 'server/test/**/*.test.ts'], environment: 'node', testTimeout: 20_000 },
});
