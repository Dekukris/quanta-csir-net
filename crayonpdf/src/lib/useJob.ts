import { useCallback, useEffect, useRef, useState } from 'react';
import { fromErrorShape, toAppError, type AppError } from './errors';
import { isFinished } from './history';
import { useOnScreen } from './handover';
import { estimateJob, runJob } from './jobs';
import { enqueue, forget, laneOf, onScreen, peekResult, queue } from './queue';
import { useStore } from './store';
import type { JobKind, JobMap, JobResult } from './types';

export type JobState =
  | { status: 'idle' }
  /** `done` is null when there's no telling how long is left. */
  | { status: 'running'; done: number | null; label: string }
  /** `failures` lists files from a batch that didn't work, alongside the ones that did. */
  | { status: 'done'; result: JobResult; failures: AppError[] }
  | { status: 'error'; error: AppError };

/**
 * Runs a tool's work through the queue. Leaving the screen lets it carry on; it can be found under Jobs.
 * `inputs` describes the current files and options: when it changes, work in progress carries on and
 * results stay to hand, marked as `stale`, because they no longer match what's on screen.
 */
export function useJob(inputs: string) {
  const [batch, setBatch] = useState<{ inputs: string; ids: string[] }>({ inputs, ids: [] });
  const jobs = useStore(queue);

  const own = useRef<string[]>([]);
  const cancel = useCallback(() => {
    const unfinished = queue.get().filter((j) => own.current.includes(j.id) && !isFinished(j));
    own.current = [];
    setBatch({ inputs: '', ids: [] });
    if (unfinished.length) forget(unfinished.map((j) => j.id));
  }, []);

  const visible = useOnScreen();
  useEffect(() => {
    if (!visible) return; // then a pop-up says how it went
    batch.ids.forEach((id) => onScreen.add(id));
    return () => batch.ids.forEach((id) => onScreen.delete(id));
  }, [batch, visible]);

  const run = <K extends JobKind>(kind: K, payloads: JobMap[K][]) => {
    own.current = enqueue(kind, payloads);
    setBatch({ inputs, ids: own.current });
  };

  const mine = jobs.filter((j) => batch.ids.includes(j.id));
  const state = summarise(mine, jobs);
  const stale = batch.inputs !== inputs;
  // What went wrong with other settings says nothing about these.
  return { state: stale && state.status === 'error' ? { status: 'idle' as const } : state, stale, run, cancel };
}
export type Job = ReturnType<typeof useJob>;

function summarise(mine: ReturnType<typeof queue.get>, all: ReturnType<typeof queue.get>): JobState {
  if (mine.length === 0) return { status: 'idle' };
  const active = mine.find((j) => j.status === 'running') ?? mine.find((j) => j.status === 'waiting');
  if (active) {
    const position = mine.length > 1 ? `File ${mine.indexOf(active) + 1} of ${mine.length}: ` : '';
    const label = active.status === 'waiting' && all.some((j) => j.status === 'running' && laneOf(j) === laneOf(active)) ? 'Waiting for another job to finish' : active.step;
    return { status: 'running', done: mine.length === 1 ? active.done : mine.reduce((sum, j) => sum + (j.done ?? 0.5), 0) / mine.length, label: position + label };
  }
  const failures = mine.flatMap((j) => (j.error ? [fromErrorShape(j.error)] : []));
  const results = mine.flatMap((j) => (j.status === 'done' ? (peekResult(j.id) ?? []) : []));
  if (results.length === 0) return failures[0] ? { status: 'error', error: failures[0] } : { status: 'idle' };
  const before = results.every((r) => r.before !== undefined) ? results.reduce((sum, r) => sum + r.before!, 0) : undefined;
  return { status: 'done', result: { outputs: results.flatMap((r) => r.outputs), notes: results.flatMap((r) => r.notes), before }, failures };
}

type DirectState = Exclude<JobState, { status: 'done' }> | { status: 'done' };
/** For quick follow-up work, such as making a ZIP, that doesn't belong in the queue or history. */
export function useDirectJob() {
  const [state, setState] = useState<DirectState>({ status: 'idle' });
  const controller = useRef<AbortController | null>(null);
  const cancel = useCallback(() => {
    controller.current?.abort();
    setState({ status: 'idle' });
  }, []);
  useEffect(() => () => controller.current?.abort(), []);

  /** Resolves to the result, or null if it failed or was cancelled. */
  const run = async <K extends JobKind>(kind: K, payload: JobMap[K]): Promise<JobResult | null> => {
    controller.current?.abort();
    const { signal } = (controller.current = new AbortController());
    setState({ status: 'running', done: 0, label: 'Starting' });
    try {
      const result = await runJob(kind, payload, { id: crypto.randomUUID(), signal, onProgress: (done, label) => setState({ status: 'running', done, label }) });
      setState({ status: 'done' });
      return result;
    } catch (error) {
      if (!signal.aborted) setState({ status: 'error', error: toAppError(error) });
      return null;
    }
  };
  return { state, run, cancel };
}

export type Estimate = { status: 'none' } | { status: 'working' } | { status: 'ready'; bytes: number };
/** Predicted output size. Recalculated shortly after `inputs` settles; pass null when there's nothing to estimate. */
export function useEstimate<K extends JobKind>(inputs: string, kind: K, payloads: JobMap[K][] | null): Estimate {
  const [answer, setAnswer] = useState<{ inputs: string; bytes: number | null } | null>(null);
  const latest = useRef(payloads);
  useEffect(() => {
    latest.current = payloads;
  });
  const possible = payloads !== null && payloads.length > 0;
  useEffect(() => {
    if (!possible) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const all = latest.current ?? [];
        // For a big batch, measure a few files and scale up.
        const picked = all.slice(0, 4);
        let bytes = 0;
        for (const payload of picked) bytes += await estimateJob(kind, payload, controller.signal);
        setAnswer({ inputs, bytes: (bytes / picked.length) * all.length });
      } catch {
        if (!controller.signal.aborted) setAnswer({ inputs, bytes: null });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inputs, kind, possible]);
  if (!possible) return { status: 'none' };
  if (answer?.inputs !== inputs) return { status: 'working' };
  return answer.bytes === null ? { status: 'none' } : { status: 'ready', bytes: answer.bytes };
}
