import { config } from '../lib/config';
import { isKind, type FileKind } from '../lib/files';
import { asFile, canShare, sendTo, share } from '../lib/handover';
import { useRoute, useStore } from '../lib/store';
import type { OutputFile } from '../lib/types';
import { READY, type ReadyTool } from '../tools/registry';
import { Modal } from './Modal';
import { ToolIcon, ToolName } from './ToolIcon';
import { Button, Glyph } from './ui';

/** Most wanted first. Anything not listed comes after. */
const ORDER = ['edit', 'compress', 'merge', 'split', 'pdf-to-jpg', 'pdf-to-office', 'jpg-to-pdf', 'resize', 'scan'];
const place = (t: ReadyTool) => (ORDER.indexOf(t.id) + 1 || 99);

export function useToolsFor(kind: FileKind | null) {
  const { pausedTools } = useStore(config);
  const here = useRoute().split('/')[0];
  return READY.filter((t) => t.accepts === kind && t.id !== here && t.id !== 'view' && !pausedTools.includes(t.id)).sort((a, b) => place(a) - place(b));
}

/** Every tool that can take the open PDF. */
export function ToolsSheet({ onPick, onClose }: { onPick: (toolId: string) => void; onClose: () => void }) {
  const tools = useToolsFor('pdf');
  return (
    <Modal title="Do more with this PDF" onClose={onClose}>
      <ul className="grid grid-cols-2 gap-2">
        {tools.map((t) => (
          <li key={t.id}>
            <button type="button" className="flex h-full min-h-16 w-full items-center gap-2.5 rounded-2xl border border-line bg-tile p-2.5 text-left font-semibold hover:bg-tile-hover" onClick={() => onPick(t.id)}>
              <ToolIcon tool={t} className="size-10 shrink-0" /> <span className="min-w-0"><ToolName tool={t} /></span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** What to do with a result: straight into another tool, with nothing to save and choose again. */
export function NextTools({ outputs }: { outputs: OutputFile[] }) {
  const files = outputs.map(asFile);
  const kind = (['pdf', 'image'] as const).find((k) => files.every((f) => isKind(f, k))) ?? null;
  const tools = useToolsFor(kind).filter((t) => t.id !== 'unlock' && (files.length === 1 || t.id !== 'edit'));
  if (!kind || files.length === 0) return null;
  return (
    <section aria-label="Keep going" className="border-t border-line pt-3">
      <h3 className="mb-2 font-semibold">Keep going with {files.length === 1 ? 'it' : 'them'}</h3>
      <ul className="flex flex-wrap gap-2">
        {tools.map((t) => (
          <li key={t.id}>
            <button type="button" className="flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-solid py-1 pr-3 pl-1.5 hover:bg-tile-hover" onClick={() => sendTo(t.id, files)}>
              <ToolIcon tool={t} className="size-7" /> {t.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ShareButton({ outputs, onFail, className }: { outputs: OutputFile[]; onFail: () => void; className?: string }) {
  const files = outputs.map(asFile);
  if (!canShare(files)) return null;
  return <Button className={className} onClick={() => void share(files).then((ok) => !ok && onFail())}><Glyph name="share" /> Share</Button>;
}
