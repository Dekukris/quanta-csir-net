import { useState } from 'react';
import { DropOverlay, FileButton, useWindowDrop } from './components/files';
import { AndroidCard } from './components/AndroidCard';
import { OpenDocs } from './components/OpenDocs';
import { ToolIcon, ToolName } from './components/ToolIcon';
import { Glyph, IconButton } from './components/ui';
import { config } from './lib/config';
import { isKind, type FileKind } from './lib/files';
import { plural } from './lib/format';
import { read } from './lib/handover';
import { offerAndroidApp } from './lib/pwa';
import { tray, useStore } from './lib/store';
import { GROUPS, matches, READY } from './tools/registry';

export default function Home() {
  const [query, setQuery] = useState('');
  const files = useStore(tray);
  const choose = (chosen: File[]) => tray.set(chosen);
  const over = useWindowDrop(choose);

  const usable = (accepts: FileKind) => files.length === 0 || files.some((f) => isKind(f, accepts));
  const { pausedTools } = useStore(config);
  const ready = READY.filter((t) => !pausedTools.includes(t.id) && matches(t, query) && usable(t.accepts));
  const unsupported = files.length > 0 && !READY.some((t) => usable(t.accepts));
  const groups = GROUPS.map((g) => ({ ...g, tools: g.tools.flatMap((id) => ready.filter((t) => t.id === id)) })).filter((g) => g.tools.length > 0);

  /** PDFs on their own are simply opened; every tool is one tap away from there. */
  const open = (chosen: File[]) => {
    const pdfs = chosen.filter((f) => isKind(f, 'pdf') && f.size > 0);
    if (pdfs.length === chosen.length) read(pdfs);
    else choose(chosen);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:gap-7">
      <div className="pt-2 sm:pt-8">
        <h1 tabIndex={-1} className="text-[2rem] leading-[1.05] font-extrabold tracking-tight sm:text-6xl">Your PDF buddy</h1>
        <p className="mt-1.5 text-muted sm:mt-3 sm:text-xl">PDF tools that work right in your browser. Your files stay with you.</p>
      </div>

      <div className="flex gap-2.5">
        <FileButton kinds={['pdf', 'image', 'office']} multiple variant="primary" className="min-h-14 shrink-0 px-5 text-lg sm:px-8" onFiles={open}><Glyph name="plus" /> Open files</FileButton>
        <label className="glass flex min-h-14 min-w-0 flex-1 items-center gap-2.5 rounded-[18px] px-3.5 has-focus-visible:outline-3 has-focus-visible:outline-(--focus)">
          <Glyph name="search" className="size-5 shrink-0" />
          <span className="sr-only">Search tools</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tools" className="min-h-12 w-full min-w-0 bg-transparent text-lg outline-none placeholder:text-muted" />
        </label>
      </div>

      {files.length > 0 && (
        <div role="status" className="glass flex items-center justify-between gap-3 rounded-[20px] py-2 pr-2 pl-5">
          <p className="min-w-0">
            <span className="block truncate font-semibold">{files.length === 1 ? files[0]!.name : plural(files.length, 'file')}</span>
            {unsupported ? 'No tool can use this yet. Try a PDF, an image, or a Word or PowerPoint file.' : 'Now pick what to do with it.'}
          </p>
          <IconButton label="Clear files" onClick={() => tray.set([])}><Glyph name="close" /></IconButton>
        </div>
      )}
      {files.length === 0 && !query && <OpenDocs most={4} />}
      {offerAndroidApp && files.length === 0 && !query && <AndroidCard />}

      {groups.length > 0 && (
        <nav aria-label="Tools" className="grid gap-5 sm:gap-7">
          {groups.map((group) => (
            <section key={group.name} aria-label={group.name}>
              <h2 className="mb-2 px-1 text-lg font-bold sm:mb-3 sm:text-xl">{group.name}</h2>
              <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
                {group.tools.map((tool) => (
                  <li key={tool.id}>
                    <a href={`#/${tool.id}`} className="glass liquid flex h-full flex-col gap-2 rounded-[22px] p-3.5 [--drop:var(--tile-hover)] sm:gap-3 sm:p-5">
                      <ToolIcon tool={tool} className="size-11 shrink-0 sm:size-14" />
                      <span className="min-w-0">
                        <span className="block font-display text-[1.05rem] leading-tight font-bold sm:text-xl"><ToolName tool={tool} /></span>
                        <span className="mt-1 block text-sm text-muted sm:text-base">{tool.blurb}</span>
                        {tool.server && <span className="mt-1.5 inline-block rounded-lg border border-control px-2 py-0.5 text-sm">Uses a server</span>}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      )}

      {ready.length === 0 && !unsupported && (
        <p role="status" className="text-lg">No tool matches “{query}”. Try “merge”, “split” or “photo”.</p>
      )}
      <DropOverlay show={over} text="Drop, then pick a tool" />
    </div>
  );
}
