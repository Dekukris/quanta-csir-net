import { zipFiles } from '../lib/processors/zip';
import { serveJobs } from './host';

serveJobs((request, onProgress) => {
  if (request.kind !== 'zip') throw new Error(`zip.worker can't run ${request.kind}`);
  return zipFiles(request.payload, onProgress);
});
