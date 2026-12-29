import { useEffect, useState } from 'react';
import { DropOverlay, DropZone, FileButton, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { SortableList } from '../components/SortableList';
import { Checkbox, Choices, Glyph, Slider } from '../components/ui';
import { formatBytes, plural } from '../lib/format';
import type { Dpi, ImagesToPdfOptions, Margin, Orientation, PageSize } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useJob } from '../lib/useJob';
import { DPI_OPTIONS, formatQuality } from './options';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

interface ImageItem {
  id: string;
  file: File;
}

export default function JpgToPdfTool({ initialFiles }: ToolProps) {
  const [items, setItems] = useState<ImageItem[]>([]);
  const intake = useFileIntake('image', (files) => setItems((old) => [...old, ...files.map((file) => ({ id: crypto.randomUUID(), file }))]));
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);

  const [pageSize, setPageSize] = useState<PageSize>('match');
  const [orientation, setOrientation] = useState<Orientation>('auto');
  const [margin, setMargin] = useState<Margin>('none');
  const [keep, setKeep] = useState(true);
  const [dpi, setDpi] = useState<Dpi>(150);
  const [quality, setQuality] = useState(80);
  const options: ImagesToPdfOptions = { pageSize, orientation, margin, recompress: keep ? null : { dpi, quality } };
  const job = useJob(`${items.map((i) => i.id).join()}|${JSON.stringify(options)}`);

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
          <Choices legend="Page size" value={pageSize} onChange={setPageSize}
            options={[{ value: 'match', label: 'Match image' }, { value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }]} />
          {pageSize !== 'match' && (
            <Choices legend="Orientation" value={orientation} onChange={setOrientation}
              options={[{ value: 'auto', label: 'Auto' }, { value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} />
          )}
          <Choices legend="Margin" value={margin} onChange={setMargin}
            options={[{ value: 'none', label: 'None' }, { value: 'small', label: 'Small' }, { value: 'large', label: 'Large' }]} />
          <div>
            <Checkbox label="Keep original image quality" hint="Turn off for a smaller file" checked={keep} onChange={setKeep} />
            {!keep && (
              <div className="mt-3 grid gap-4">
                <Choices legend="DPI" value={dpi} onChange={setDpi} options={DPI_OPTIONS} />
                <Slider label="Image quality" min={10} max={100} value={quality} onChange={setQuality} format={formatQuality} />
              </div>
            )}
          </div>
          <JobPanel job={job} action="Make PDF" zipName="images.zip"
            onRun={() => job.run('imagesToPdf', { files: items.map((i) => i.file), options })} />
        </>
      }
    >
      {intake.problems}
      <p className="text-muted">{plural(items.length, 'image')}, one per page</p>
      <SortableList items={items} onChange={setItems} preview={(item) => <ImagePreview file={item.file} />}
        renderDetails={(item) => formatBytes(item.file.size)} />
      <FileButton kinds={['image']} multiple onFiles={intake.add}><Glyph name="plus" /> Add more images</FileButton>
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}

function ImagePreview({ file }: { file: File }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const created = URL.createObjectURL(file);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  return <img src={url} alt="" loading="lazy" decoding="async" className="size-16 shrink-0 rounded-lg border border-line bg-white object-contain" />;
}
