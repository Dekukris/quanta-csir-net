import { pdfToImages } from '../lib/processors/pdfToImages';
import { serveJobs } from './host';
import { createRenderEnv } from './pdfjsEnv';

serveJobs((request, onProgress) => {
  if (request.kind !== 'pdfToImages') throw new Error(`render.worker can't run ${request.kind}`);
  return pdfToImages(request.payload, onProgress, createRenderEnv(self.name));
});
