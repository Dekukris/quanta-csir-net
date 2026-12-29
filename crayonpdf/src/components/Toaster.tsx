import { useEffect, useState } from 'react';
import { openBlob, saveBlob } from '../lib/files';
import { answerAsk, shouldAsk, toast, type Toast } from '../lib/notify';
import { loadResult } from '../lib/queue';
import { useStore } from '../lib/store';
import type { OutputFile } from '../lib/types';
import { useDirectJob } from '../lib/useJob';
import { Tick } from './Tick';
import { Button, Glyph, IconButton } from './ui';

const STAY = 10_000;

export function Toaster() {
  const current = useStore(toast);
  return (
    <>
      {/* Announced here, unless the tool's own screen has just said the same thing. */}
      <p role="status" className="sr-only">{current && !current.seen ? `${current.title}. ${current.detail}` : ''}</p>
      {current && <ToastCard key={current.id} toast={current} />}
    </>
  );
}

function ToastCard({ toast: { jobIds, title, detail, failed } }: { toast: Toast }) {
  const [files, setFiles] = useState<OutputFile[]>([]);
  const [held, setHeld] = useState(false);
  const [asking, setAsking] = useState(() => !failed && shouldAsk());
  const zip = useDirectJob();
  const close = () => toast.set(null);

  useEffect(() => {
    let live = true;
    void Promise.all(jobIds.map(loadResult)).then((results) => live && setFiles(results.flatMap((r) => r?.outputs ?? [])));
    return () => {
      live = false;
    };
  }, [jobIds]);
  // Stays put while someone is reading it, using it, or away in another tab.
  const busy = held || zip.state.status === 'running';
  useEffect(() => {
    if (busy) return;
    let timer: ReturnType<typeof setTimeout>;
    const restart = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(() => toast.set(null), asking ? STAY * 2 : STAY);
    };
    restart();
    document.addEventListener('visibilitychange', restart);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', restart);
    };
  }, [busy, asking]);

  const only = files.length === 1 ? files[0]! : null;
  const saveAll = async () => {
    const made = await zip.run('zip', { files, name: 'crayonpdf.zip' });
    if (made) saveBlob(made.outputs[0]!.blob, 'crayonpdf.zip');
  };
  return (
    <section
      aria-label="Notification"
      data-testid="toast"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="toast fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-[22px] border border-control bg-solid p-3 shadow-xl sm:right-5 sm:bottom-5 sm:left-auto sm:mx-0 sm:w-md"
    >
      <div className="flex items-center gap-3">
        {!failed && <Tick className="size-10" />}
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          <p className="truncate text-sm text-muted">{detail}</p>
        </div>
        <IconButton label="Dismiss" onClick={close}><Glyph name="close" /></IconButton>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {only && <Button variant="primary" className="flex-1" onClick={() => saveBlob(only.blob, only.name)}>Download<span className="sr-only"> {only.name}</span></Button>}
        {only && <Button className="flex-1" onClick={() => openBlob(only.blob)}>Open<span className="sr-only"> {only.name}</span></Button>}
        {files.length > 1 && <Button variant="primary" className="flex-1" disabled={busy && zip.state.status === 'running'} onClick={saveAll}>Download ZIP</Button>}
        {(failed || files.length > 1) && <Button className="flex-1" onClick={() => { window.location.hash = '#/jobs'; close(); }}>{failed ? 'See what happened' : 'Show files'}</Button>}
      </div>
      {asking && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="text-sm">Want a notification when a job finishes while you’re in another tab?</p>
          <div className="mt-2 flex gap-2">
            <Button className="flex-1" onClick={() => { setAsking(false); void answerAsk(true); }}>Yes, notify me</Button>
            <Button className="flex-1" onClick={() => { setAsking(false); void answerAsk(false); }}>No thanks</Button>
          </div>
        </div>
      )}
    </section>
  );
}
