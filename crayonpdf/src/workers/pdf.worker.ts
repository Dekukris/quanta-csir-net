import { compressPdf } from '../lib/processors/compress';
import { editPdf } from '../lib/processors/edit';
import { estimators } from '../lib/processors/estimate';
import { imagesToPdf } from '../lib/processors/imagesToPdf';
import { mergePdfs } from '../lib/processors/merge';
import { protectPdf } from '../lib/processors/protect';
import { resizeImages } from '../lib/processors/resize';
import { scanPages } from '../lib/processors/scan';
import { splitPdf } from '../lib/processors/split';
import { unlockPdf, type LoadQpdf } from '../lib/processors/unlock';
import { browserCodec as codec, drawText } from './browserCanvas';
import { serveJobs } from './host';

const loadQpdf: LoadQpdf = async () => {
  const [{ default: create }, { default: url }] = await Promise.all([import('@neslinesli93/qpdf-wasm'), import('@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url')]);
  // This build always prints to the console, a mistyped password included. Its exit codes say everything needed.
  const { error } = console;
  console.error = () => {};
  try {
    const options = { locateFile: () => new URL(url, self.location.href).href, noInitialRun: true };
    return create(options) as ReturnType<LoadQpdf>;
  } finally {
    console.error = error;
  }
};

serveJobs(
  (request, onProgress) => {
    switch (request.kind) {
      case 'merge': return mergePdfs(request.payload, onProgress, codec);
      case 'split': return splitPdf(request.payload, onProgress, codec);
      case 'compress': return compressPdf(request.payload, onProgress, codec);
      case 'imagesToPdf': return imagesToPdf(request.payload, onProgress, codec);
      case 'resize': return resizeImages(request.payload, onProgress, codec);
      case 'scan': return scanPages(request.payload, onProgress, codec);
      case 'edit': return editPdf(request.payload, onProgress, codec, drawText);
      case 'unlock': return unlockPdf(request.payload, onProgress, loadQpdf);
      case 'protect': return protectPdf(request.payload, onProgress, loadQpdf);
      default: throw new Error(`pdf.worker can't run ${request.kind}`);
    }
  },
  (request) => {
    const estimate = estimators[request.kind as keyof typeof estimators] as ((p: unknown, c: typeof codec) => Promise<number>) | undefined;
    if (!estimate) throw new Error(`No estimate for ${request.kind}`);
    return estimate(request.payload, codec);
  },
);
