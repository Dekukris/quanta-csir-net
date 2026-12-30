import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { prepareOfficeEngine } from './scripts/office-engine.mjs';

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

// LibreOffice runs on several threads, which browsers only allow on pages sent with these. Hosts read public/_headers.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

// The conversion server, for `npm run dev` and `npm run preview`. Start it with `npm run server`.
const proxy = { '/api': process.env.API_TARGET ?? 'http://127.0.0.1:8080' };

/** What the installed app can be handed by other apps. */
const OPENS: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.ms-powerpoint': ['.ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
};

export default defineConfig(({ isPreview }) => {
  // Without the conversion server, the app carries its own converters. See src/lib/history.ts.
  if (!isPreview && !process.env.VITEST) prepareOfficeEngine(process.env.VITE_SERVER_TOOLS !== 'on');
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt', // src/lib/pwa.ts asks first, because switching over reloads the page
        injectRegister: false,
        manifest: {
          id: './',
          name: 'CrayonPDF',
          short_name: 'CrayonPDF',
          description: 'PDF and image tools that work in your browser, even offline.',
          start_url: './',
          scope: './',
          display: 'standalone',
          background_color: '#e8edf9',
          theme_color: '#e8edf9',
          categories: ['productivity', 'utilities'],
          // Appear in the phone's Share menu, and in a computer's "Open with". src/lib/incoming.ts takes it from there.
          share_target: { action: './share', method: 'POST', enctype: 'multipart/form-data', params: { files: [{ name: 'files', accept: Object.entries(OPENS).flat(2) }] } },
          file_handlers: [{ action: './?open', accept: OPENS }],
          // Lets the site see whether the Android app is installed as well.
          related_applications: [{ platform: 'play', url: 'https://crayonpdf.zeromoonlabs.in/crayonpdf.apk', id: 'in.zeromoonlabs.crayonpdf' }],
          launch_handler: { client_mode: 'navigate-new' },
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Change this whenever the headers above or in public/_headers change: files already saved keep the headers they came with.
          cacheId: 'crayonpdf-isolated',
          // Every screen, and pdf.js's fonts and decoders, so nothing is missing the first time someone is offline.
          globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,wasm,bcmap,pfb,ttf,icc,pdf}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/\/api\//, /\.apk$/],
          importScripts: ['sw-notify.js', 'sw-share.js'],
          cleanupOutdatedCaches: true,
          clientsClaim: true, // offline from the very first visit, without a reload
        },
      }),
    ],
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    server: { proxy, headers },
    preview: { proxy, headers },
    worker: { format: 'es' },
    // These load on demand, so Vite would otherwise find them mid-job and reload the page.
    optimizeDeps: { include: ['dexie', 'pdf-lib', 'jszip', 'pdfjs-dist/legacy/build/pdf.mjs'] },
    build: { target: 'es2022', chunkSizeWarningLimit: 700 },
    test: { include: ['tests/unit/**/*.test.ts', 'server/test/**/*.test.ts'], environment: 'node', env: { VITE_SERVER_TOOLS: 'on' }, testTimeout: 20_000 },
  };
});
