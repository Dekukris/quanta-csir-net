import { estimatePdfToImages, pdfToImages } from '../lib/processors/pdfToImages';
import { pdfToOffice } from '../lib/processors/pdfToOffice';
import { serveJobs, type JobRequest } from './host';
import { createRenderEnv, OPS } from './pdfjsEnv';

const env = createRenderEnv(self.name);
function payloadOf(request: JobRequest) {
  if (request.kind !== 'pdfToImages') throw new Error(`render.worker can't run ${request.kind}`);
  return request.payload;
}
serveJobs(
  (request, onProgress) => (request.kind === 'pdfToOffice' ? pdfToOffice(request.payload, onProgress, env, OPS) : pdfToImages(payloadOf(request), onProgress, env)),
  (request) => estimatePdfToImages(payloadOf(request), env),
);
