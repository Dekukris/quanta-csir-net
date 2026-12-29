import { useCallback, useEffect, useRef, useState } from 'react';
import { toAppError, type AppError } from './errors';
import type { JobKind, JobMap, JobResult } from './types';
import { runJob } from './jobs';

export type JobState =
  | { status: 'idle' }
  | { status: 'running'; done: number; label: string }
  | { status: 'done'; result: JobResult }
  | { status: 'error'; error: AppError };

/**
 * Runs one job at a time. `inputs` describes the current files and options: when it changes, an old
 * result or error no longer matches what's on screen, so it is dropped.
 */
export function useJob(inputs: string) {
  const [state, setState] = useState<JobState>({ status: 'idle' });
  const controller = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setState({ status: 'idle' });
  }, []);

  useEffect(() => cancel, [cancel, inputs]);

  /** Resolves to the result, or null if the job failed or was cancelled. */
  const run = useCallback(async <K extends JobKind>(kind: K, payload: JobMap[K]): Promise<JobResult | null> => {
    controller.current?.abort();
    const own = (controller.current = new AbortController());
    const update = (next: JobState) => {
      if (controller.current === own) setState(next);
    };
    update({ status: 'running', done: 0, label: 'Starting' });
    try {
      const result = await runJob(kind, payload, {
        signal: own.signal,
        onProgress: (done, label) => update({ status: 'running', done, label }),
      });
      update({ status: 'done', result });
      return own.signal.aborted ? null : result;
    } catch (error) {
      if (!own.signal.aborted) update({ status: 'error', error: toAppError(error) });
      return null;
    }
  }, []);

  return { state, run, cancel };
}
export type Job = ReturnType<typeof useJob>;
