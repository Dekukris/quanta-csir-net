import { estimatePdfToImages, pdfToImages } from '../lib/processors/pdfToImages';
import { serveJobs, type JobRequest } from './host';
import { createRenderEnv } from './pdfjsEnv';

const env = createRenderEnv(self.name);
function payloadOf(request: JobRequest) {
  if (request.kind !== 'pdfToImages') throw new Error(`render.worker can't run ${request.kind}`);
  return request.payload;
}
serveJobs(
  (request, onProgress) => pdfToImages(payloadOf(request), onProgress, env),
  (request) => estimatePdfToImages(payloadOf(request), env),
);
