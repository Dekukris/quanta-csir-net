import { useState } from 'react';
import { DropOverlay, DropZone, FileButton, useFileIntake, useWindowDrop } from '../components/files';
import { ImagePreview } from '../components/ImagePreview';
import { JobPanel } from '../components/JobPanel';
import { QualityPicker } from '../components/QualityPicker';
import { SortableList } from '../components/SortableList';
import { Choices, Glyph, Slider } from '../components/ui';
import { formatBytes, plural } from '../lib/format';
import { EXPORT, matchExport } from '../lib/quality';
import type { Dpi, ImagesToPdfOptions, Margin, Orientation, PageSize } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useEstimate, useJob } from '../lib/useJob';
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
  const inputs = `${items.map((i) => i.id).join()}|${JSON.stringify(options)}`;
  const job = useJob(inputs);
  const payload = { files: items.map((i) => i.file), options };
  const estimate = useEstimate(inputs, 'imagesToPdf', items.length ? [payload] : null);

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
          <QualityPicker value={keep ? 'original' : matchExport(dpi, quality)}
            onChange={(q) => {
              setKeep(q === 'original');
              if (q !== 'original') {
                setDpi(EXPORT[q].dpi);
                setQuality(EXPORT[q].quality);
              }
            }} />
          {!keep && (
            <>
              <Choices legend="DPI" value={dpi} onChange={setDpi} options={DPI_OPTIONS} />
              <Slider label="Image quality" min={10} max={100} value={quality} onChange={setQuality} format={formatQuality} />
            </>
          )}
          <JobPanel job={job} estimate={estimate} action="Make PDF" zipName="images.zip"
            onRun={() => job.run('imagesToPdf', [payload])} />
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
