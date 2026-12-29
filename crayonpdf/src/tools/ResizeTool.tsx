import { useRef, useState } from 'react';
import { DropOverlay, DropZone, FileButton, useFileIntake, useWindowDrop } from '../components/files';
import { ImagePreview } from '../components/ImagePreview';
import { JobPanel } from '../components/JobPanel';
import { QualityPicker } from '../components/QualityPicker';
import { SizeField, sizeInBytes, type SizeInput } from '../components/SizeField';
import { Checkbox, Choices, Glyph, IconButton, TextField } from '../components/ui';
import { toAppError } from '../lib/errors';
import { formatBytes, plural } from '../lib/format';
import { resizedTo } from '../lib/processors/resizeSize';
import type { ImageFormat, Quality, ResizeMode, ResizeOptions } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useEstimate, useJob } from '../lib/useJob';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

interface ImageItem {
  id: string;
  file: File;
  size: [number, number] | null;
}
const pixels = (text: string) => (text.trim() ? Number(text) : null);

export default function ResizeTool({ initialFiles }: ToolProps) {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  // The size boxes stay locked until the first picture is read, so filling them in can't collide with typing.
  const started = useRef(false);
  const [ready, setReady] = useState(false);
  const intake = useFileIntake('image', (files) => {
    const added = files.map((file): ImageItem => ({ id: crypto.randomUUID(), file, size: null }));
    setItems((old) => [...old, ...added]);
    for (const { id, file } of added) {
      createImageBitmap(file).then((bitmap) => {
        const size: [number, number] = [bitmap.width, bitmap.height];
        bitmap.close();
        setItems((all) => all.map((i) => (i.id === id ? { ...i, size } : i)));
        if (!started.current) setWidth(String(size[0])); // start from the picture's own width
      }, () => {}).finally(() => {
        started.current = true;
        setReady(true);
      }); // a damaged image is reported when the job runs
    }
  });
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);

  const [kind, setKind] = useState<ResizeMode['kind']>('dimensions');
  const [stretch, setStretch] = useState(false);
  const [percent, setPercent] = useState('50');
  const [target, setTarget] = useState<SizeInput>({ text: '500', unit: 'KB' });
  const [format, setFormat] = useState<ImageFormat>('keep');
  const [quality, setQuality] = useState<Quality>('high');

  const mode: ResizeMode =
    kind === 'dimensions' ? { kind, width: pixels(width), height: pixels(height), stretch }
    : kind === 'percent' ? { kind, percent: Number(percent) }
    : { kind, bytes: sizeInBytes(target) };
  const options: ResizeOptions = { mode, format, quality };
  const outcome = (size: [number, number]) => {
    try {
      return { size: resizedTo(size[0], size[1], mode), problem: null };
    } catch (error) {
      const { message, hint } = toAppError(error);
      return { size: null, problem: `${message} ${hint}` };
    }
  };
  const problem = outcome([100, 100]).problem;
  const blocked = !!problem || (mode.kind === 'target' && !mode.bytes);
  const inputs = `${items.map((i) => i.id).join()}|${JSON.stringify(options)}`;
  const job = useJob(inputs);
  const payload = { files: items.map((i) => i.file), options };
  const estimate = useEstimate(inputs, 'resize', blocked || kind === 'target' || !items.length ? null : [payload]);

  if (items.length === 0) {
    return (
      <div className="grid gap-4">
        {intake.problems}
        <DropZone kind="image" multiple onFiles={intake.add} title="Choose images" />
        <DropOverlay show={over} text="Drop to add" />
      </div>
    );
  }
  return (
    <ToolLayout
      side={
        <>
          <Choices legend="Resize by" value={kind} onChange={setKind}
            options={[{ value: 'dimensions', label: 'Pixels' }, { value: 'percent', label: 'Percent' }, { value: 'target', label: 'File size' }]} />
          {kind === 'dimensions' && (
            <div>
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Width" disabled={!ready} inputMode="numeric" placeholder="Auto" value={width} onChange={(e) => setWidth(e.target.value)} hint="pixels" />
                <TextField label="Height" disabled={!ready} inputMode="numeric" placeholder="Auto" value={height} onChange={(e) => setHeight(e.target.value)} hint="pixels" />
              </div>
              {problem && ready && <p role="alert" className="mt-1 text-sm text-danger">{problem}</p>}
              <Checkbox label="Stretch to fit" hint="Off keeps the picture’s shape" checked={stretch} onChange={setStretch} />
            </div>
          )}
          {kind === 'percent' && <TextField label="Percent" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} error={problem} hint="50 halves the width and height" />}
          {kind === 'target' && <SizeField label={items.length > 1 ? 'Largest size for each image' : 'Largest size'} value={target} onChange={setTarget} />}
          <Choices legend="Save as" value={format} onChange={setFormat} compact
            options={[{ value: 'keep', label: 'Same' }, { value: 'jpeg', label: 'JPG' }, { value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' }]} />
          {kind !== 'target' && (
            <QualityPicker value={quality} onChange={setQuality} hint={format === 'png' ? 'PNG always keeps full quality. Only its dimensions change the size.' : undefined} />
          )}
          <JobPanel job={job} zipName="resized-images.zip" estimate={estimate} before={items.reduce((s, i) => s + i.file.size, 0)} disabled={blocked}
            action={`Resize ${items.length > 1 ? plural(items.length, 'image') : 'image'}`}
            onRun={() => job.run('resize', [payload])} />
        </>
      }
    >
      {intake.problems}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="Images">
        {items.map((item) => {
          const after = item.size && kind !== 'target' ? outcome(item.size).size : null;
          return (
            <li key={item.id} data-testid="file-row" className="flex items-center gap-3 rounded-[18px] border border-line bg-solid p-2">
              <ImagePreview file={item.file} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium" title={item.file.name}>{item.file.name}</p>
                <p className="text-sm text-muted">
                  {formatBytes(item.file.size)}{item.size && ` · ${item.size.join(' × ')}`}{after && ` → ${after.join(' × ')}`}
                </p>
              </div>
              <IconButton label={`Remove ${item.file.name}`} onClick={() => setItems((all) => all.filter((i) => i.id !== item.id))}><Glyph name="close" /></IconButton>
            </li>
          );
        })}
      </ul>
      <FileButton kinds={['image']} multiple onFiles={intake.add}><Glyph name="plus" /> Add more images</FileButton>
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}
