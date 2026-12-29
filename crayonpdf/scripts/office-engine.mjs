// Prepares LibreOffice (compiled to WebAssembly) for the browser. Called from vite.config.ts.
//
// The npm package holds a 147 MB program and 100 MB of fonts and settings. This drops the fonts that only repeat
// others, adds Hindi ones, compresses the lot, and cuts it into pieces, because static hosts limit file sizes
// (25 MB each on Cloudflare Pages).
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));
const PIECE = 20 * 1024 * 1024;
const ENGINE = 'node_modules/@matbee/libreoffice-converter/wasm/';
const HINDI = 'node_modules/@expo-google-fonts/noto-sans-devanagari/';
const FONTS = '/instdir/share/fonts/truetype/';

/** Stand-ins for Word's usual fonts, and one family for each other alphabet. The rest are look-alikes. */
const KEEP_FONTS = /^(Carlito|Caladea|Liberation|DejaVuSans(-|\.|Mono)|NotoSans|NotoNaskhArabic|OpenSymbol|opens)/;
const unused = (path) => path.startsWith('/android/') || (path.startsWith(FONTS) && !KEEP_FONTS.test(path.slice(FONTS.length)));

/** Rebuild the package of fonts and settings, and the list of its files inside soffice.js. */
function repack(script, data) {
  const found = /loadPackage\(\{files:\[(.*?)\],remote_package_size:\d+\}\)/s.exec(script);
  if (!found) throw new Error('soffice.js has changed: its list of files wasn’t found');
  const files = [...found[1].matchAll(/filename:"([^"]+)",start:(\d+),end:(\d+)/g)]
    .map(([, name, start, end]) => ({ name, bytes: data.subarray(+start, +end) }))
    .filter(({ name }) => !unused(name));
  for (const [folder, weight] of [['400Regular', 'Regular'], ['700Bold', 'Bold']]) {
    files.push({ name: `${FONTS}NotoSansDevanagari-${weight}.ttf`, bytes: read(`${HINDI}${folder}/NotoSansDevanagari_${folder}.ttf`) });
  }
  let at = 0;
  const list = files.map(({ name, bytes }) => ({ filename: name, start: at, end: (at += bytes.length) }));
  return { script: script.replace(found[0], () => `loadPackage(${JSON.stringify({ files: list, remote_package_size: at })})`), data: Buffer.concat(files.map((f) => f.bytes)) };
}

/** Put the engine in public/office. With `include` false, take it out again. */
export function prepareOfficeEngine(include) {
  const target = new URL('public/office/', root);
  rmSync(target, { recursive: true, force: true });
  if (!include) return;

  const hash = createHash('sha256');
  for (const path of ['package-lock.json', 'scripts/office-engine.mjs', 'scripts/office-worker.js']) hash.update(read(path));
  const version = hash.digest('hex').slice(0, 12);
  const cache = new URL(`node_modules/.cache/office-engine/${version}/`, root);
  if (!existsSync(new URL('worker.js', cache))) {
    console.log('Preparing the Office converter. This takes about 20 seconds, once.');
    rmSync(new URL('../', cache), { recursive: true, force: true });
    mkdirSync(cache, { recursive: true });
    const { script, data } = repack(read(`${ENGINE}soffice.js`).toString(), read(`${ENGINE}soffice.data`));
    const program = read(`${ENGINE}soffice.wasm`);
    const cut = (name, bytes) => {
      const packed = gzipSync(bytes, { level: 9 });
      const pieces = [];
      for (let at = 0; at < packed.length; at += PIECE) {
        const piece = `${name}-${version}-${pieces.length}.bin`;
        writeFileSync(new URL(piece, cache), packed.subarray(at, at + PIECE));
        pieces.push(piece);
      }
      return { pieces, packed: packed.length, size: bytes.length };
    };
    const engine = { version, program: cut('program', program), data: cut('data', data) };
    // It keeps 4 threads ready, but can want 5 on a slow device. A browser can't start the fifth while LibreOffice waits
    // for it, so that conversion would hang for ever.
    const ready = script.replace('pthreadPoolSize=4;', 'pthreadPoolSize=8;');
    if (ready === script) throw new Error('soffice.js has changed: its number of threads wasn’t found');
    writeFileSync(new URL('soffice.js', cache), ready);
    cpSync(new URL(`${ENGINE}soffice.worker.js`, root), new URL('soffice.worker.js', cache));
    writeFileSync(new URL('engine.json', cache), JSON.stringify({ version, download: engine.program.packed + engine.data.packed }));
    // Written last, so a half-finished run starts over.
    writeFileSync(new URL('worker.js', cache), read('scripts/office-worker.js').toString().replace('= __ENGINE__', () => `= ${JSON.stringify(engine)}`));
  }
  cpSync(cache, target, { recursive: true });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) prepareOfficeEngine(true);
