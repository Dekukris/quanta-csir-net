import type { OpenedPdf, ThumbRequest } from '../workers/thumbs.worker';
import type { Size } from './edit';
import { createThumbsWorker } from './jobs';
import { WorkerRpc } from './workerRpc';

/** Opens PDFs and draws page previews off the main thread. One per tool screen. */
export class Thumbnailer {
  #rpc = new WorkerRpc<ThumbRequest>(createThumbsWorker);
  #urls = new Map<string, Promise<string>>();

  open(doc: string, file: File): Promise<OpenedPdf> {
    return this.#rpc.ask({ type: 'open', doc, file }) as Promise<OpenedPdf>;
  }

  /** Object URL of a page preview. Cached, so scrolling back is instant. */
  page(doc: string, index: number, longSide?: number): Promise<string> {
    const key = `${doc}/${index}/${longSide}`;
    let url = this.#urls.get(key);
    if (!url) {
      url = this.#rpc.ask({ type: 'page', doc, index, longSide }).then((blob) => URL.createObjectURL(blob as Blob));
      this.#urls.set(key, url);
    }
    return url;
  }

  size(doc: string, index: number): Promise<Size> {
    return this.#rpc.ask({ type: 'size', doc, index }) as Promise<Size>;
  }

  close(doc: string) {
    this.#revoke((key) => key.startsWith(`${doc}/`));
    if (this.#rpc.running) this.#rpc.ask({ type: 'close', doc }).catch(() => {});
  }

  dispose() {
    this.#rpc.stop();
    this.#revoke(() => true);
  }

  #revoke(match: (key: string) => boolean) {
    for (const [key, url] of this.#urls) {
      if (!match(key)) continue;
      this.#urls.delete(key);
      url.then(URL.revokeObjectURL, () => {});
    }
  }
}
