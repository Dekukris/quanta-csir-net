import { detectScan, renderScan } from '../lib/processors/scan';
import type { Quad, ScanFilter } from '../lib/types';
import { browserCodec } from './browserCanvas';
import { serveRpc } from './rpc';

export type ScanRequest = { type: 'detect'; file: File } | { type: 'preview'; file: File; quad: Quad; filter: ScanFilter };

serveRpc<ScanRequest>(async (request) => {
  if (request.type === 'detect') return detectScan(request.file, browserCodec);
  const jpeg = await renderScan(request.file, request.quad, request.filter, 420, 0.8, browserCodec);
  return new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' });
});
