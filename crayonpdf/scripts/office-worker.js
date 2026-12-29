// Converts Word and PowerPoint files to PDF with LibreOffice, inside the browser. One worker per file.
// A plain script rather than a module, because LibreOffice's own loader needs importScripts.
// scripts/office-engine.mjs fills in __ENGINE__ and copies this to public/office/worker.js.
/* global importScripts */
const ENGINE = __ENGINE__;
const CACHE = 'crayonpdf-office';
const TOTAL = ENGINE.program.packed + ENGINE.data.packed;

class Failure extends Error {
  constructor(code, detail) {
    super(detail ?? code);
    this.code = code;
  }
}
const progress = (done, label) => postMessage({ type: 'progress', done, label });

let received = 0;
/** Streams hide the reason they broke, so it's kept here. */
let lost = null;
/** One piece of the download: from this device if it's been here before, otherwise from the site. */
async function piece(name, cache) {
  const saved = await cache?.match(name);
  if (saved) return saved.arrayBuffer().then((b) => ((received += b.byteLength), new Uint8Array(b)));
  let response;
  try {
    response = await fetch(name);
  } catch {
    throw (lost = new Failure('offline'));
  }
  // A static host can answer a missing file with its home page.
  if (!response.ok || /html/.test(response.headers.get('content-type') ?? '')) throw (lost = new Failure('offline'));
  const chunks = [];
  try {
    for (const reader = response.body.getReader(); ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      progress((received / TOTAL) * 0.8, 'Downloading the converter, first time only');
    }
  } catch {
    throw (lost = new Failure('offline'));
  }
  const blob = new Blob(chunks);
  // If storage is full, it's simply downloaded again next time.
  await cache?.put(name, new Response(blob)).catch(() => {});
  return new Uint8Array(await blob.arrayBuffer());
}

/** All pieces in order, unpacked as they arrive. */
function unpacked({ pieces }, cache) {
  const waiting = [...pieces];
  return new ReadableStream({
    async pull(controller) {
      const name = waiting.shift();
      if (name) controller.enqueue(await piece(name, cache));
      else controller.close();
    },
  }).pipeThrough(new DecompressionStream('gzip'));
}

/** Copy a string into the program's memory. Never freed: the worker ends with its one conversion. */
function text(M, s) {
  const encoded = new TextEncoder().encode(`${s}\0`);
  const at = M._malloc(encoded.length);
  M.HEAPU8.set(encoded, at);
  return at;
}

async function start() {
  if (!self.crossOriginIsolated || typeof DecompressionStream === 'undefined') throw new Failure('old-browser');
  const cache = await caches.open(CACHE).catch(() => null);
  const current = [...ENGINE.program.pieces, ...ENGINE.data.pieces];
  for (const request of (await cache?.keys()) ?? []) if (!current.some((name) => request.url.endsWith(name))) await cache.delete(request);

  const data = await new Response(unpacked(ENGINE.data, cache)).arrayBuffer();
  const url = (name) => new URL(name, self.location.href).href;
  let office = 0;
  await new Promise((resolve, reject) => {
    self.Module = {
      mainScriptUrlOrBlob: url('soffice.js'),
      locateFile: url,
      print() {},
      printErr() {},
      getPreloadedPackage: () => data,
      instantiateWasm(imports, ready) {
        const program = new Response(unpacked(ENGINE.program, cache), { headers: { 'Content-Type': 'application/wasm' } });
        WebAssembly.instantiateStreaming(program, imports).then(({ instance, module }) => ready(instance, module)).catch(reject);
        return {};
      },
      onRuntimeInitialized() {
        const M = self.Module;
        M.ENV.MAX_CONCURRENCY = '1'; // With more, it waits for ever for threads a browser starts too late.
        // Must happen in this very step: its main thread is already running, and the two would wait for each other.
        office = M._libreofficekit_hook(text(M, '/instdir/program'));
        resolve();
      },
      onAbort: (what) => reject(new Failure('failed', String(what))),
    };
    importScripts(url('soffice.js'));
  });
  if (!office) throw new Failure('failed', 'LibreOffice did not start');
  const M = self.Module;
  M._lok_enableSyncEvents();
  for (const dir of ['/tmp', '/tmp/in', '/tmp/out']) {
    try {
      M.FS.mkdir(dir);
    } catch {
      // It's there already.
    }
  }
  return { M, office };
}

function convert({ M, office }, bytes, extension, options) {
  M.FS.writeFile(`/tmp/in/file.${extension}`, bytes);
  const doc = M._lok_documentLoad(office, text(M, `file:///tmp/in/file.${extension}`));
  if (!doc) throw new Failure('corrupt');
  if (!M._lok_documentSaveAs(doc, text(M, 'file:///tmp/out/file.pdf'), text(M, 'pdf'), text(M, JSON.stringify(options)))) throw new Failure('failed');
  return new Uint8Array(M.FS.readFile('/tmp/out/file.pdf'));
}

self.onmessage = async ({ data: { file, extension, options } }) => {
  try {
    progress(0, 'Starting the converter');
    const program = await start();
    progress(0.85, 'Converting');
    // Its threads can only finish starting while this one is idle.
    await new Promise((resolve) => setTimeout(resolve, 100));
    const pdf = convert(program, new Uint8Array(await file.arrayBuffer()), extension, options);
    postMessage({ type: 'done', pdf }, [pdf.buffer]);
  } catch (error) {
    postMessage({ type: 'error', code: (lost ?? error)?.code ?? 'failed', detail: String(error?.message ?? error) });
  }
};
