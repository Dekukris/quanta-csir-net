import { compressPdf } from '../lib/processors/compress';
import { editPdf } from '../lib/processors/edit';
import { estimators } from '../lib/processors/estimate';
import { imagesToPdf } from '../lib/processors/imagesToPdf';
import { mergePdfs } from '../lib/processors/merge';
import { resizeImages } from '../lib/processors/resize';
import { scanPages } from '../lib/processors/scan';
import { splitPdf } from '../lib/processors/split';
import { browserCodec as codec, drawText } from './browserCanvas';
import { serveJobs } from './host';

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
      default: throw new Error(`pdf.worker can't run ${request.kind}`);
    }
  },
  (request) => {
    const estimate = estimators[request.kind as keyof typeof estimators] as ((p: unknown, c: typeof codec) => Promise<number>) | undefined;
    if (!estimate) throw new Error(`No estimate for ${request.kind}`);
    return estimate(request.payload, codec);
  },
);
