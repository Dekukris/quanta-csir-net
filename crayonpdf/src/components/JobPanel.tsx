import { openBlob, saveBlob } from '../lib/files';
import { formatBytes, plural } from '../lib/format';
import type { JobResult } from '../lib/types';
import { useJob, type Job } from '../lib/useJob';
import { Button, Glyph, ProblemBox } from './ui';

export function Progress({ done, label, onCancel }: { done: number; label: string; onCancel: () => void }) {
  const percent = Math.round(done * 100);
  return (
    <div className="grid gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate">{label}</p>
        <p className="font-semibold tabular-nums">{percent}%</p>
      </div>
      <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${percent}%, ${label}`} className="h-3 overflow-hidden rounded-full border border-control bg-solid">
        <div className="h-full origin-left rounded-full bg-primary transition-transform duration-200" style={{ transform: `scaleX(${done})` }} />
      </div>
      <Button onClick={onCancel}>Cancel</Button>
    </div>
  );
}

/** Everything below a tool's options: the run button, then progress, then the result or what went wrong. */
export function JobPanel({ job, action, onRun, disabled, reason, zipName }: {
  job: Job;
  action: string;
  onRun: () => void;
  disabled?: boolean;
  /** Why the button is disabled. */
  reason?: string;
  zipName: string;
}) {
  const { state } = job;
  if (state.status === 'running') return <Progress done={state.done} label={state.label} onCancel={job.cancel} />;
  if (state.status === 'done') return <Result result={state.result} zipName={zipName} />;
  return (
    <div className="grid gap-3">
      {state.status === 'error' && <ProblemBox message={state.error.message} hint={state.error.hint} />}
      <Button variant="primary" className="min-h-14 w-full text-lg" onClick={onRun} disabled={disabled}>
        {state.status === 'error' ? 'Try again' : action}
      </Button>
      {disabled && reason && <p className="text-sm text-muted">{reason}</p>}
    </div>
  );
}

function Result({ result: { outputs, notes }, zipName }: { result: JobResult; zipName: string }) {
  const zip = useJob(zipName);
  const total = outputs.reduce((sum, o) => sum + o.blob.size, 0);
  const only = outputs.length === 1 ? outputs[0]! : null;
  const downloadAll = async () => {
    const made =
      zip.state.status === 'done' ? zip.state.result : await zip.run('zip', { files: outputs, name: zipName });
    if (made) saveBlob(made.outputs[0]!.blob, zipName);
  };
  return (
    <section aria-label="Result" className="grid gap-3">
      <p role="status" className="flex items-center gap-2 text-lg font-semibold">
        <span className="grid size-8 place-items-center rounded-full bg-primary text-on-primary"><Glyph name="check" /></span>
        {only ? 'Your file is ready' : `${plural(outputs.length, 'file')} ready`}
      </p>
      {notes.map((note) => <p key={note} className="rounded-xl border border-line bg-solid p-3 text-sm">{note}</p>)}
      {only ? (
        <>
          <p className="text-sm break-words text-muted">{only.name} · {formatBytes(only.blob.size)}</p>
          <Button variant="primary" className="min-h-14 text-lg" onClick={() => saveBlob(only.blob, only.name)}>Download</Button>
          <Button onClick={() => openBlob(only.blob)}>Open in a new tab</Button>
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
            {outputs.map((o) => (
              <li key={o.name} className="border-b border-line last:border-0">
                <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 px-3 text-left text-sm -outline-offset-3 hover:bg-tile-hover" onClick={() => saveBlob(o.blob, o.name)}>
                  <span className="min-w-0 truncate"><span className="sr-only">Download </span>{o.name}</span>
                  <span className="shrink-0 text-muted">{formatBytes(o.blob.size)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
