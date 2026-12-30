import type { OpenedPdf, ThumbRequest } from '../workers/thumbs.worker';
import type { Box, OwnPicture, Size } from './edit';
import type { Matrix } from './processors/matrix';
import type { OwnPictureBox } from './processors/pictures';
import type { Part } from './processors/pdfToImages';
import type { PageText } from './processors/pageText';
import type { PageRuns, Show } from './processors/textRuns';
import { createThumbsWorker } from './jobs';
import { WorkerRpc } from './workerRpc';

/** Opens PDFs and draws page previews off the main thread. One per tool screen. */
export class Thumbnailer {
  #rpc = new WorkerRpc<ThumbRequest>(createThumbsWorker);
  #urls = new Map<string, Promise<string>>();

  open(doc: string, file: File, password?: string): Promise<OpenedPdf> {
    return this.#rpc.ask({ type: 'open', doc, file, password }) as Promise<OpenedPdf>;
  }

  /** Object URL of a page preview. Cached, so scrolling back is instant. */
  page(doc: string, index: number, longSide?: number, without: Show[] = [], pulled: Matrix[] = []): Promise<string> {
    const key = `${doc}/${index}/${longSide}/${without.map(([show]) => show).sort((a, b) => a - b).join()}/${pulled.join(' ')}`;
    let url = this.#urls.get(key);
    if (!url) {
      url = this.#rpc.ask({ type: 'page', doc, index, longSide, without, pulled }).then((blob) => URL.createObjectURL(blob as Blob));
      this.#urls.set(key, url);
    }
    return url;
  }

  size(doc: string, index: number): Promise<Size> {
    return this.#rpc.ask({ type: 'size', doc, index }) as Promise<Size>;
  }

  sizes(doc: string): Promise<Size[]> {
    return this.#rpc.ask({ type: 'sizes', doc }) as Promise<Size[]>;
  }

  /** Not cached: a whole page at reading size takes several megabytes. */
  bitmap(doc: string, index: number, width: number, key: string, part: Part = { x: 0, y: 0, w: 1, h: 1 }): Promise<ImageBitmap> {
    return this.#rpc.ask({ type: 'bitmap', doc, index, width, part, key }) as Promise<ImageBitmap>;
  }

  /** A page drawn with `bitmap` is no longer near the screen. */
  leave(doc: string, index: number) {
    if (this.#rpc.running) this.#rpc.ask({ type: 'leave', doc, index }).catch(() => {});
  }

  pictures(doc: string, index: number): Promise<OwnPictureBox[]> {
    return this.#rpc.ask({ type: 'pictures', doc, index }) as Promise<OwnPictureBox[]>;
  }

  /** Object URL of one of the page's own pictures. */
  picture(doc: string, { src, at }: OwnPicture, box: Box): Promise<string> {
    const key = `${doc}/${src}/picture/${at.join()}`;
    let url = this.#urls.get(key);
    if (!url) {
      url = this.#rpc.ask({ type: 'picture', doc, index: src, at, box }).then((blob) => URL.createObjectURL(blob as Blob));
      this.#urls.set(key, url);
    }
    return url;
  }

  text(doc: string, index: number): Promise<PageText> {
    return this.#rpc.ask({ type: 'text', doc, index }) as Promise<PageText>;
  }

  runs(doc: string, index: number): Promise<PageRuns> {
    return this.#rpc.ask({ type: 'runs', doc, index }) as Promise<PageRuns>;
  }

  font(doc: string, index: number, show: number): Promise<Uint8Array | null> {
    return this.#rpc.ask({ type: 'font', doc, index, show }) as Promise<Uint8Array | null>;
  }

  /** Let go of a document's previews, but keep it open. */
  forget(doc: string) {
    this.#revoke((key) => key.startsWith(`${doc}/`));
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
