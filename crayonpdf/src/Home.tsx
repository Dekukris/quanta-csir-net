import { useState } from 'react';
import { DropOverlay, useWindowDrop } from './components/files';
import { ToolIcon } from './components/ToolIcon';
import { Button, Glyph, IconButton, ProblemBox } from './components/ui';
import { config } from './lib/config';
import { isKind, type FileKind } from './lib/files';
import { plural } from './lib/format';
import { tray, useStore } from './lib/store';
import { matches, PLANNED, READY } from './tools/registry';

export default function Home() {
  const [query, setQuery] = useState('');
  const [sampleFailed, setSampleFailed] = useState(false);
  const files = useStore(tray);
  const over = useWindowDrop((dropped) => tray.set(dropped));

  const usable = (accepts: FileKind) => files.length === 0 || files.some((f) => isKind(f, accepts));
  const { pausedTools } = useStore(config);
  const ready = READY.filter((t) => !pausedTools.includes(t.id) && matches(t, query) && usable(t.accepts));
  const planned = files.length ? [] : PLANNED.filter((t) => matches(t, query));
  const unsupported = files.length > 0 && !READY.some((t) => usable(t.accepts));

  const loadSample = async () => {
    setSampleFailed(false);
    try {
      const response = await fetch('./sample.pdf');
      if (!response.ok) throw new Error(`${response.status}`);
      tray.set([new File([await response.blob()], 'crayon-sample.pdf', { type: 'application/pdf' })]);
      setQuery('');
    } catch {
      setSampleFailed(true);
    }
  };

  return (
    <div className="grid gap-7">
      <div className="max-w-3xl pt-4 sm:pt-10">
        <h1 tabIndex={-1} className="text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-6xl">PDF tools that work right in your browser</h1>
        <p className="mt-4 text-lg text-muted sm:text-xl">Pick a tool, or drop files anywhere to begin. Files stay on your device unless a tool says it uses a server.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="glass flex min-h-14 flex-[1_1_16rem] items-center gap-3 rounded-[18px] px-4 has-focus-visible:outline-3 has-focus-visible:outline-(--focus)">
          <Glyph name="search" />
          <span className="sr-only">Search tools</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tools" className="min-h-12 w-full bg-transparent text-lg outline-none placeholder:text-muted" />
        </label>
        <Button onClick={loadSample} className="min-h-14 max-sm:w-full">Try with a sample PDF</Button>
      </div>

      {sampleFailed && <ProblemBox message="The sample couldn’t load." hint="Check your connection and try again, or use a PDF of your own." />}

      {files.length > 0 && (
        <div role="status" className="glass flex items-center justify-between gap-3 rounded-[20px] py-2 pr-2 pl-5">
          <p className="min-w-0">
            <span className="block truncate font-semibold">{files.length === 1 ? files[0]!.name : plural(files.length, 'file')}</span>
            {unsupported ? 'No tool can use this yet. Try a PDF, an image, or a Word or PowerPoint file.' : 'Now pick what to do with it.'}
          </p>
          <IconButton label="Clear files" onClick={() => tray.set([])}><Glyph name="close" /></IconButton>
        </div>
      )}

      {ready.length > 0 && (
        <nav aria-label="Tools" className="glass rounded-[32px] p-3 sm:p-4">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ready.map((tool) => (
              <li key={tool.id}>
                <a
                  href={`#/${tool.id}`}
                  className="liquid flex h-full items-center gap-4 rounded-[22px] border border-line bg-tile p-4 [--drop:var(--tile-hover)] sm:flex-col sm:items-start sm:p-5"
                >
                  <ToolIcon tool={tool} className="size-14 shrink-0 sm:size-16" />
                  <span>
                    <span className="block font-display text-xl font-bold">{tool.name}</span>
                    <span className="mt-0.5 block text-muted">{tool.blurb}</span>
                    {tool.server && <span className="mt-1.5 inline-block rounded-lg border border-control px-2 py-0.5 text-sm">Uses a server</span>}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {planned.length > 0 && (
        <section aria-labelledby="planned">
          <h2 id="planned" className="text-xl font-bold">Not ready yet</h2>
          <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
            {planned.map((tool) => (
              <li key={tool.id} className="flex items-center gap-3 py-1.5">
                <ToolIcon tool={tool} className="size-10 shrink-0" />
                <span><span className="font-medium">{tool.name}</span> <span className="block text-sm text-muted">{tool.blurb}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ready.length + planned.length === 0 && !unsupported && (
        <p role="status" className="text-lg">No tool matches “{query}”. Try “merge”, “split” or “photo”.</p>
      )}
      <DropOverlay show={over} text="Drop, then pick a tool" />
    </div>
  );
}
