import { useEffect, useState } from 'react';
import { isKind, openBlob, saveBlob } from '../lib/files';
import { asFile, read } from '../lib/handover';
import { answerAsk, shouldAsk, toast, type Toast } from '../lib/notify';
import { loadResult } from '../lib/queue';
import { useStore } from '../lib/store';
import type { OutputFile } from '../lib/types';
import { useDirectJob } from '../lib/useJob';
import { Tick } from './Tick';
import { Button, Glyph, IconButton } from './ui';

const STAY = 8_000;

export function Toaster() {
  const current = useStore(toast);
  return (
    <>
      {/* Announced here, unless the tool's own screen has just said the same thing. */}
      <p role="status" className="sr-only">{current && !current.seen ? `${current.title}. ${current.detail}` : ''}</p>
      {/* That screen has the result itself, so only a question is worth covering it for. */}
      {current && (!current.seen || (!current.failed && shouldAsk())) && <ToastCard key={current.id} toast={current} />}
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
      <div className="flex items-center gap-1.5">
        {!failed && <Tick className="size-9 shrink-0" />}
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate font-semibold">{title}</p>
          <p className="truncate text-sm text-muted">{detail}</p>
        </div>
        {only && <Button className="min-h-11 shrink-0 px-4" onClick={() => { if (!isKind(asFile(only), 'pdf')) return openBlob(only.blob, only.name); read([asFile(only)]); close(); }}>Open<span className="sr-only"> {only.name}</span></Button>}
        {only && <IconButton label={`Download ${only.name}`} onClick={() => saveBlob(only.blob, only.name)}><Glyph name="save" /></IconButton>}
        {files.length > 1 && <IconButton label="Download ZIP" aria-disabled={zip.state.status === 'running'} onClick={() => zip.state.status !== 'running' && void saveAll()}><Glyph name="save" /></IconButton>}
        {(failed || files.length > 1) && <Button className="min-h-11 shrink-0 px-3" onClick={() => { window.location.hash = '#/jobs'; close(); }}>{failed ? 'See why' : 'Show files'}</Button>}
        <IconButton label="Dismiss" onClick={close}><Glyph name="close" /></IconButton>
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
