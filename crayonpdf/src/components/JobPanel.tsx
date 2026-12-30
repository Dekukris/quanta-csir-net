import { useState } from 'react';
import { inApp } from '../lib/android';
import type { AppError } from '../lib/errors';
import { isKind, openBlob, saveBlob } from '../lib/files';
import { formatBytes, plural } from '../lib/format';
import { asFile, read } from '../lib/handover';
import type { JobResult } from '../lib/types';
import { useDirectJob, type Estimate, type Job } from '../lib/useJob';
import { NextTools, ShareButton } from './NextTools';
import { Tick } from './Tick';
import { Button, Glyph, ProblemBox } from './ui';

/** `done` runs from 0 to 1, or is null when there's no telling how long is left. */
export function Progress({ done, label, onCancel }: { done: number | null; label: string; onCancel: () => void }) {
  const percent = done === null ? null : Math.round(done * 100);
  return (
    <div className="grid gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className={percent === null ? 'min-w-0' : 'min-w-0 truncate'}>{label}</p>
        {percent !== null && <p className="font-semibold tabular-nums">{percent}%</p>}
      </div>
      <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined} aria-valuetext={percent === null ? label : `${percent}%, ${label}`} className="h-3 overflow-hidden rounded-full border border-control bg-solid">
        {done === null
          ? <div className="working h-full rounded-full bg-primary" />
          : <div className="h-full origin-left rounded-full bg-primary transition-transform duration-200" style={{ transform: `scaleX(${done})` }} />}
      </div>
      <Button onClick={onCancel}>Cancel</Button>
    </div>
  );
}

/** Everything below a tool's options: the run button, then progress, then the result or what went wrong. */
export function JobPanel({ job, action, onRun, disabled, reason, zipName, estimate, before }: {
  job: Job;
  action: string;
  onRun: () => void;
  disabled?: boolean;
  /** Why the button is disabled. */
  reason?: string;
  zipName: string;
  estimate?: Estimate;
  /** Input size, to compare the estimate with. */
  before?: number;
}) {
  const { state, stale } = job;
  if (state.status === 'running') {
    return (
      <div className="grid gap-2">
        <Progress done={state.done} label={state.label} onCancel={job.cancel} />
        {stale && <p role="status" className="text-sm text-muted">Finishing with the settings you started with. You can run it again after this.</p>}
      </div>
    );
  }
  if (state.status === 'done' && !stale) return <Result result={state.result} failures={state.failures} zipName={zipName} />;
  return (
    <div className="grid gap-3">
      {state.status === 'error' && <ProblemBox message={state.error.message} hint={state.error.hint} />}
      {estimate && !disabled && <EstimateLine estimate={estimate} before={before} />}
      <Button variant="primary" className="min-h-14 w-full text-lg" onClick={onRun} disabled={disabled}>
        {state.status === 'error' ? 'Try again' : action}
      </Button>
      {disabled && reason && <p className="text-sm text-muted">{reason}</p>}
      {state.status === 'done' && (
        <details className="rounded-2xl border border-line p-3" data-testid="earlier-result">
          <summary className="flex min-h-11 items-center gap-3">
            <Glyph name="file" className="size-5 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">Your last result</span>
              <span className="block truncate text-sm text-muted">{describe(state.result)}</span>
            </span>
            <Glyph name="down" className="turns size-5 shrink-0" />
          </summary>
          <div className="mt-2"><Result label="Earlier result" result={state.result} failures={state.failures} zipName={zipName} /></div>
        </details>
      )}
    </div>
  );
}

const describe = ({ outputs }: JobResult) => `${outputs.length === 1 ? outputs[0]!.name : plural(outputs.length, 'file')} · ${formatBytes(outputs.reduce((sum, o) => sum + o.blob.size, 0))}`;

function EstimateLine({ estimate, before }: { estimate: Estimate; before?: number }) {
  if (estimate.status === 'none') return null;
  return (
    <p className="flex justify-between gap-3" data-testid="estimate">
      <span className="text-muted">Estimated size</span>
      <span className="text-right font-semibold">
        {estimate.status === 'working' ? 'Working it out…' : `About ${formatBytes(Math.round(estimate.bytes))}`}
        {estimate.status === 'ready' && before !== undefined && <span className="block text-sm font-normal text-muted">now {formatBytes(before)}</span>}
      </span>
    </p>
  );
}

function SizeChange({ before, after }: { before: number; after: number }) {
  const change = Math.round((1 - after / before) * 100);
  return (
    <p className="rounded-xl border border-line bg-solid p-3" data-testid="size-change">
      <span className="text-muted">{formatBytes(before)} → </span>
      <span className="text-lg font-semibold">{formatBytes(after)}</span>
      <span className="block text-sm">{change > 0 ? `${change}% smaller` : change < 0 ? `${-change}% larger` : 'About the same size'}</span>
    </p>
  );
}

export function Result({ label = 'Result', result: { outputs, notes, before }, failures = [], zipName }: { label?: string; result: JobResult; failures?: AppError[]; zipName: string }) {
  const zip = useDirectJob();
  const total = outputs.reduce((sum, o) => sum + o.blob.size, 0);
  const only = outputs.length === 1 ? outputs[0]! : null;
  const readable = outputs.length > 0 && outputs.every((o) => isKind(asFile(o), 'pdf'));
  const [unshared, setUnshared] = useState(false);
  const downloadAll = async () => {
    const made = await zip.run('zip', { files: outputs, name: zipName });
    if (made) saveBlob(made.outputs[0]!.blob, zipName);
  };
  return (
    <section aria-label={label} className="grid gap-3">
      <p role="status" className="flex items-center gap-2 text-lg font-semibold">
        <Tick />
        {only ? 'Your file is ready' : `${plural(outputs.length, 'file')} ready`}
      </p>
      {failures.map((f, i) => <ProblemBox key={i} message={f.message} hint={f.hint} />)}
      {before !== undefined && <SizeChange before={before} after={total} />}
      {notes.map((note) => <p key={note} className="rounded-xl border border-line bg-solid p-3 text-sm">{note}</p>)}
      {only ? (
        <>
          <p className="text-sm break-words text-muted">{only.name} · {formatBytes(only.blob.size)}</p>
          <Button variant="primary" className="min-h-14 text-lg" onClick={() => saveBlob(only.blob, only.name)}>Download</Button>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => (readable ? read([asFile(only)]) : openBlob(only.blob, only.name))}>{readable ? 'Open' : inApp ? 'Open in another app' : 'Open in a new tab'}</Button>
            <ShareButton className="flex-1" outputs={outputs} onFail={() => setUnshared(true)} />
          </div>
        </>
      ) : (
        <>
          {zip.state.status === 'running' ? (
            <Progress done={zip.state.done} label={zip.state.label} onCancel={zip.cancel} />
          ) : (
            <>
              {zip.state.status === 'error' && <ProblemBox message={zip.state.error.message} hint={zip.state.error.hint} />}
              <Button variant="primary" className="min-h-14 text-lg" onClick={downloadAll}>
                Download all as ZIP
              </Button>
            </>
          )}
          <p className="text-sm text-muted">About {formatBytes(total)} in total, or pick single files:</p>
          <ul className="max-h-72 overflow-y-auto rounded-xl border border-line bg-solid" tabIndex={0} aria-label="Files">
            {outputs.map((o, i) => (
              <li key={i} className="border-b border-line last:border-0">
                <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 px-3 text-left text-sm -outline-offset-3 hover:bg-tile-hover" onClick={() => saveBlob(o.blob, o.name)}>
                  <span className="min-w-0 truncate"><span className="sr-only">Download </span>{o.name}</span>
                  <span className="shrink-0 text-muted">{formatBytes(o.blob.size)}</span>
                </button>
              </li>
            ))}
          </ul>
          {readable && <Button onClick={() => read(outputs.map(asFile))}>Open them all</Button>}
        </>
      )}
      {unshared && <p role="alert" className="text-sm">Sharing didn’t work. Download it, then attach it where you need it.</p>}
      <NextTools outputs={outputs} />
    </section>
  );
}
