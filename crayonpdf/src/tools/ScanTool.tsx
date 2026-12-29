import { useEffect, useRef, useState } from 'react';
import { Camera } from '../components/Camera';
import { CornerEditor } from '../components/CornerEditor';
import { DropOverlay, FileButton, useFileIntake, useWindowDrop } from '../components/files';
import { useObjectUrl } from '../components/ImagePreview';
import { JobPanel } from '../components/JobPanel';
import { QualityPicker } from '../components/QualityPicker';
import { SortableList } from '../components/SortableList';
import { Button, Choices, Glyph } from '../components/ui';
import { toAppError, type AppError } from '../lib/errors';
import { plural } from '../lib/format';
import { createScanWorker } from '../lib/jobs';
import type { Detection } from '../lib/processors/scanGeometry';
import type { Quad, Quality, ScanFilter } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useEstimate, useJob } from '../lib/useJob';
import { WorkerRpc } from '../lib/workerRpc';
import type { ScanRequest } from '../workers/scan.worker';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

interface ScanItem {
  id: string;
  file: File;
  quad: Quad | null;
  note: string;
  error: AppError | null;
}
const NOTES: Record<Detection['found'], string> = {
  edges: 'Cropped to the page',
  tilt: 'Straightened',
  none: 'No edges found, using the whole photo',
};

export default function ScanTool({ initialFiles, toolId }: ToolProps) {
  const [items, setItems] = useState<ScanItem[]>([]);
  const [helper] = useState(() => new WorkerRpc<ScanRequest>(createScanWorker));
  const shutdown = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(shutdown.current); // see usePdfFiles: StrictMode remounts straight away
    return () => {
      shutdown.current = setTimeout(() => helper.stop());
    };
  }, [helper]);

  const patch = (id: string, change: Partial<ScanItem>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...change } : i)));
  const add = (files: File[]) => {
    const added = files.map((file): ScanItem => ({ id: crypto.randomUUID(), file, quad: null, note: 'Finding the page…', error: null }));
    setItems((old) => [...old, ...added]);
    for (const { id, file } of added) {
      helper.ask({ type: 'detect', file }).then(
        (reply) => {
          const { quad, found } = reply as Detection;
          patch(id, { quad, note: NOTES[found] });
        },
        (error) => patch(id, { error: toAppError(error) }),
      );
    }
  };
  const intake = useFileIntake('image', add);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);

  const [output, setOutput] = useState<'pdf' | 'jpg'>(toolId === 'scan-to-jpg' ? 'jpg' : 'pdf');
  const [filter, setFilter] = useState<ScanFilter>('color');
  const [quality, setQuality] = useState<Quality>('medium');
  const [camera, setCamera] = useState(false);
  const [editing, setEditing] = useState<ScanItem | null>(null);

  const options = { filter, quality, output };
  const inputs = `${items.map((i) => `${i.id}:${JSON.stringify(i.quad)}`).join()}|${JSON.stringify(options)}`;
  const job = useJob(inputs);
  const reason = items.some((i) => i.error) ? 'Remove the photo marked in red to continue.' : items.some((i) => !i.quad) ? 'Finding the page edges…' : undefined;
  const payload = { pages: items.flatMap(({ file, quad }) => (quad ? [{ file, quad }] : [])), options };
  const estimate = useEstimate(inputs, 'scan', reason || !items.length ? null : [payload]);

  // The camera sits outside the two layouts, so it keeps running when the first photo switches between them.
  return (
    <>
      {items.length === 0 ? renderEmpty() : renderPages()}
      {camera && <Camera onPhoto={(file) => add([file])} onClose={() => setCamera(false)} />}
      <DropOverlay show={over} text="Drop to add" />
    </>
  );

  function renderEmpty() {
    return (
      <div className="grid gap-4">
        {intake.problems}
        <div className="glass grid place-items-center gap-4 rounded-[28px] px-6 py-14 text-center sm:py-20">
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="primary" className="min-h-14 px-7 text-lg" onClick={() => setCamera(true)}>Use camera</Button>
            <FileButton kinds={['image']} multiple onFiles={intake.add} className="min-h-14 px-7 text-lg">Choose photos</FileButton>
          </div>
          <p className="text-muted">or drop photos anywhere on this page</p>
        </div>
      </div>
    );
  }
  function renderPages() {
    return (
    <ToolLayout
      side={
        <>
          <Choices legend="Save as" value={output} onChange={setOutput} options={[{ value: 'pdf', label: 'PDF' }, { value: 'jpg', label: 'JPG' }]} />
          <Choices legend="Look" value={filter} onChange={setFilter}
            options={[{ value: 'color', label: 'Color' }, { value: 'gray', label: 'Grayscale' }, { value: 'bw', label: 'B&W' }]} />
          <QualityPicker value={quality} onChange={setQuality} />
          <JobPanel job={job} zipName="scans.zip" estimate={estimate} disabled={!!reason} reason={reason}
            action={output === 'pdf' ? 'Make PDF' : `Make ${plural(items.length, 'JPG')}`}
            onRun={() => job.run('scan', [payload])} />
        </>
      }
    >
      {intake.problems}
      <SortableList
        items={items}
        onChange={setItems}
        renderDetails={(item) => (item.error ? <span role="alert" className="text-danger">{item.error.message} {item.error.hint}</span> : <span role="status">{item.note}</span>)}
        renderBelow={(item) => item.quad && (
          <div className="flex flex-wrap items-end gap-3 p-2">
            <ScanPreview helper={helper} item={item} quad={item.quad} filter={filter} />
            <Button onClick={() => setEditing(item)}>Adjust edges<span className="sr-only"> of {item.file.name}</span></Button>
          </div>
        )}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Button onClick={() => setCamera(true)}>Use camera</Button>
        <FileButton kinds={['image']} multiple onFiles={intake.add}><Glyph name="plus" /> Add photos</FileButton>
      </div>
      {editing?.quad && (
        <CornerEditor key={editing.id} file={editing.file} quad={editing.quad} onClose={() => setEditing(null)}
          onSave={(quad) => patch(editing.id, { quad, note: 'Edges set by you' })} />
      )}
    </ToolLayout>
    );
  }
}

/** Shows the straightened, filtered page, so what you see is what gets saved. */
function ScanPreview({ helper, item, quad, filter }: { helper: WorkerRpc<ScanRequest>; item: ScanItem; quad: Quad; filter: ScanFilter }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const { file } = item;
  useEffect(() => {
    let live = true;
    helper.ask({ type: 'preview', file, quad, filter }).then((b) => live && setBlob(b as Blob), () => {});
    return () => {
      live = false;
    };
  }, [helper, file, quad, filter]);
  const url = useObjectUrl(blob);
  return url
    ? <img src={url} alt={`Preview of ${file.name}`} data-testid="scan-preview" className="max-h-56 max-w-full rounded-lg border border-line bg-white" />
    : <span className="h-56 w-40 rounded-lg border border-line bg-tile" />;
}
