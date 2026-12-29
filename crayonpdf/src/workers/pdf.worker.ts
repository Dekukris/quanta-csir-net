import { imagesToPdf } from '../lib/processors/imagesToPdf';
import { mergePdfs } from '../lib/processors/merge';
import { splitPdf } from '../lib/processors/split';
import { browserCodec } from './browserCanvas';
import { serveJobs } from './host';

serveJobs((request, onProgress) => {
  switch (request.kind) {
    case 'merge': return mergePdfs(request.payload, onProgress);
    case 'split': return splitPdf(request.payload, onProgress);
    case 'imagesToPdf': return imagesToPdf(request.payload, onProgress, browserCodec);
    default: throw new Error(`pdf.worker can't run ${request.kind}`);
  }
});
