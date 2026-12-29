import { toAppError, toErrorShape, type ErrorShape } from '../lib/errors';
import type { JobKind, JobMap, JobResult, OnProgress } from '../lib/types';

export type JobMessage =
  | { type: 'progress'; done: number; label: string }
  | { type: 'done'; result: JobResult }
  | { type: 'estimate'; bytes: number }
  | { type: 'error'; error: ErrorShape };

export type JobRequest = { [K in JobKind]: { kind: K; payload: JobMap[K] } }[JobKind];
export type WorkerRequest = JobRequest & { estimate?: boolean };

/** One worker runs one job, then the page throws it away. Cancelling is simply terminating it. */
export function serveJobs(
  run: (request: JobRequest, onProgress: OnProgress) => Promise<JobResult>,
  estimate?: (request: JobRequest) => Promise<number>,
) {
  const post = (message: JobMessage) => self.postMessage(message);
  self.addEventListener('message', async ({ data }: MessageEvent<WorkerRequest>) => {
    try {
      if (data.estimate) {
        if (!estimate) throw new Error(`No estimate for ${data.kind}`);
        return post({ type: 'estimate', bytes: await estimate(data) });
      }
      const result = await run(data, (done, label) => post({ type: 'progress', done, label }));
      post({ type: 'done', result });
    } catch (error) {
      const problem = toAppError(error);
      // A mistyped password is nothing to report.
      if (!data.estimate && problem.code !== 'password') console.error(error);
      post({ type: 'error', error: toErrorShape(problem) });
    }
  });
}
