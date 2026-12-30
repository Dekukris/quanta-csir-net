import { useEffect, useState } from 'react';
import { Progress, Result } from './components/JobPanel';
import { Button, Glyph, IconButton, ProblemBox } from './components/ui';
import { OpenDocs } from './components/OpenDocs';
import { formatBytes, plural } from './lib/format';
import { isFinished, KEEP_DAYS, KEEP_JOBS } from './lib/history';
import { clearHistory, forget, loadResult, queue, restoreQueue, retry, type QueueJob } from './lib/queue';
import { useStore } from './lib/store';
import type { JobKind, JobResult } from './lib/types';

const KIND: Record<JobKind, string> = {
  merge: 'Merge', split: 'Split', compress: 'Compress', imagesToPdf: 'JPG to PDF', pdfToImages: 'PDF to JPG',
  resize: 'Resize', scan: 'Scan', officeToPdf: 'To PDF', pdfToOffice: 'To Word/PowerPoint', unlock: 'Unlock', protect: 'Protect', edit: 'Edit', zip: 'ZIP',
};
const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function JobsPage() {
  const jobs = useStore(queue);
  useEffect(() => void restoreQueue(), []);
  const active = jobs.filter((j) => !isFinished(j));
  const finished = jobs.filter(isFinished).sort((a, b) => b.createdAt - a.createdAt);
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-8">
      <div>
        <a href="#/" className="inline-flex min-h-11 items-center gap-1.5 pr-3 text-muted hover:text-ink"><Glyph name="back" /> All tools</a>
        <h1 tabIndex={-1} className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">My files</h1>
        <p className="mt-1 text-muted">What’s open, and what you’ve made: your last {KEEP_JOBS} results, for up to {KEEP_DAYS} days. Kept on this device only.</p>
      </div>
      {active.length > 0 && (
        <section aria-labelledby="active">
          <h2 id="active" className="mb-3 text-xl font-bold">In progress</h2>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">{active.map((job) => <ActiveJob key={job.id} job={job} />)}</ul>
        </section>
      )}
      <OpenDocs />
      <section aria-labelledby="recent">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="recent" className="text-xl font-bold">Results</h2>
          {finished.length > 0 && <Button onClick={clearHistory}>Clear all</Button>}
        </div>
        {finished.length === 0
          ? <p className="text-muted">What you make shows up here, so you can use it again.</p>
          : <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">{finished.map((job) => <FinishedJob key={job.id} job={job} />)}</ul>}
      </section>
    </div>
  );
}

const Title = ({ job }: { job: QueueJob }) => (
  <p className="truncate font-semibold" title={job.label}><span className="text-muted">{KIND[job.kind]}:</span> {job.label}</p>
);

function ActiveJob({ job }: { job: QueueJob }) {
  return (
    <li className="glass rounded-[22px] p-4" data-testid="active-job">
      <Title job={job} />
      <div className="mt-2">
        {job.status === 'running'
          ? <Progress done={job.done} label={job.step} onCancel={() => forget([job.id])} />
          : <div className="flex items-center justify-between gap-3"><p className="text-muted">Waiting its turn</p><Button onClick={() => forget([job.id])}>Cancel</Button></div>}
      </div>
    </li>
  );
}

function FinishedJob({ job }: { job: QueueJob }) {
  const [result, setResult] = useState<JobResult | null>(null);
  const [missing, setMissing] = useState(false);
  const show = async () => {
    const loaded = await loadResult(job.id);
    setResult(loaded);
    setMissing(!loaded);
  };
  return (
    <li className="glass rounded-[22px] p-4" data-testid="finished-job">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Title job={job} />
          <p className="text-sm text-muted">
            {when.format(job.createdAt)}
            {job.status === 'done' && ` · ${plural(job.count ?? 0, 'file')}, ${formatBytes(job.size ?? 0)}`}
          </p>
        </div>
        {job.status === 'done' && job.filesKept && !missing && !result && <Button onClick={show}>Show files</Button>}
        <IconButton label={`Remove ${job.label} from the list`} onClick={() => forget([job.id])}><Glyph name="close" /></IconButton>
      </div>
      {(missing || !job.filesKept) && job.status === 'done' && <p className="mt-2 text-sm">The files are no longer saved, to free up space. Run the tool again to make them.</p>}
      {job.error && <div className="mt-3"><ProblemBox message={job.error.message} hint={job.error.hint}><Button onClick={() => retry(job.id)}>Try again</Button></ProblemBox></div>}
      {result && <div className="mt-4"><Result result={result} zipName={`${KIND[job.kind].toLowerCase().replaceAll(/[^a-z]+/g, '-')}.zip`} /></div>}
    </li>
  );
}
