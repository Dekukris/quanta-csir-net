import type { OpenedPdf, ThumbReply, ThumbRequest } from '../workers/thumbs.worker';
import { AppError, fromErrorShape } from './errors';
import { createThumbsWorker } from './jobs';

type Pending = { resolve: (value: unknown) => void; reject: (error: unknown) => void };
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;

/** Opens PDFs and draws page previews off the main thread. One per tool screen. */
export class Thumbnailer {
  #worker: Worker | null = null;
  #pending = new Map<number, Pending>();
  #urls = new Map<string, Promise<string>>();
  #nextId = 0;

  #start(): Worker {
    if (this.#worker) return this.#worker;
    const worker = createThumbsWorker();
    worker.onmessage = ({ data }: MessageEvent<ThumbReply>) => {
      const pending = this.#pending.get(data.id);
      this.#pending.delete(data.id);
      if (data.ok) pending?.resolve(data.value);
      else pending?.reject(fromErrorShape(data.error));
    };
    worker.onerror = () => {
      const error = new AppError('unknown', 'Page previews couldn’t load.', 'Reload the page, then add your file again.');
      for (const pending of this.#pending.values()) pending.reject(error);
      this.dispose();
    };
    return (this.#worker = worker);
  }

  #ask(request: WithoutId<ThumbRequest>): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const worker = this.#start();
      const id = this.#nextId++;
      this.#pending.set(id, { resolve, reject });
      worker.postMessage({ ...request, id });
    });
  }

  open(doc: string, file: File): Promise<OpenedPdf> {
    return this.#ask({ type: 'open', doc, file }) as Promise<OpenedPdf>;
  }

  /** Object URL of a page preview. Cached, so scrolling back is instant. */
  page(doc: string, index: number): Promise<string> {
    const key = `${doc}/${index}`;
    let url = this.#urls.get(key);
    if (!url) {
      url = this.#ask({ type: 'page', doc, index }).then((blob) => URL.createObjectURL(blob as Blob));
      this.#urls.set(key, url);
    }
    return url;
  }

  close(doc: string) {
    this.#revoke((key) => key.startsWith(`${doc}/`));
    if (this.#worker) this.#ask({ type: 'close', doc }).catch(() => {});
  }

  dispose() {
    this.#worker?.terminate();
    this.#worker = null;
    this.#pending.clear();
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
