import { toAppError, toErrorShape, type ErrorShape } from '../lib/errors';
import type { JobKind, JobMap, JobResult, OnProgress } from '../lib/types';

export type JobMessage =
  | { type: 'progress'; done: number; label: string }
  | { type: 'done'; result: JobResult }
  | { type: 'error'; error: ErrorShape };

export type JobRequest = { [K in JobKind]: { kind: K; payload: JobMap[K] } }[JobKind];

/** One worker runs one job, then the page throws it away. Cancelling is simply terminating it. */
export function serveJobs(run: (request: JobRequest, onProgress: OnProgress) => Promise<JobResult>) {
  const post = (message: JobMessage) => self.postMessage(message);
  self.addEventListener('message', async ({ data }: MessageEvent<JobRequest>) => {
    try {
      const result = await run(data, (done, label) => post({ type: 'progress', done, label }));
      post({ type: 'done', result });
    } catch (error) {
      console.error(error);
      post({ type: 'error', error: toErrorShape(toAppError(error)) });
    }
  });
}
