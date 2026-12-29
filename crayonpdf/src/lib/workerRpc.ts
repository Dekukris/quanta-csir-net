import type { RpcReply } from '../workers/rpc';
import { AppError, fromErrorShape } from './errors';

type Pending = { resolve: (value: unknown) => void; reject: (error: unknown) => void };

/** Page side of a long-lived helper worker. Starts on first use and can start again after `stop`. */
export class WorkerRpc<R extends object> {
  #create: () => Worker;
  #worker: Worker | null = null;
  #pending = new Map<number, Pending>();
  #nextId = 0;

  constructor(create: () => Worker) {
    this.#create = create;
  }

  get running() {
    return this.#worker !== null;
  }

  ask(request: R): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const worker = (this.#worker ??= this.#start());
      const id = this.#nextId++;
      this.#pending.set(id, { resolve, reject });
      worker.postMessage({ ...request, id });
    });
  }

  stop() {
    this.#worker?.terminate();
    this.#worker = null;
    this.#pending.clear();
  }

  #start() {
    const worker = this.#create();
    worker.onmessage = ({ data }: MessageEvent<RpcReply>) => {
      const pending = this.#pending.get(data.id);
      this.#pending.delete(data.id);
      if (data.ok) pending?.resolve(data.value);
      else pending?.reject(fromErrorShape(data.error));
    };
    worker.onerror = () => {
      const error = new AppError('unknown', 'Previews couldn’t load.', 'Reload the page, then add your file again.');
      for (const pending of this.#pending.values()) pending.reject(error);
      this.stop();
    };
    return worker;
  }
}
