import { useCallback, useEffect, useRef, useState } from 'react';
import { errors, toAppError, type AppError } from './errors';
import { Thumbnailer } from './thumbs';

export interface PdfItem {
  id: string;
  file: File;
  /** null while the file is being opened, and 0 when only a password would tell. */
  pageCount: number | null;
  error: AppError | null;
  /** Zero-based pages the user has taken out. */
  skip: number[];
}

/** The PDFs on a tool screen, opened in the background so problems show up before the user presses go. */
export function usePdfFiles({ allowRestricted = false, wantLocked = false } = {}) {
  const [items, setItems] = useState<PdfItem[]>([]);
  const [thumbs] = useState(() => new Thumbnailer());
  const open = useRef(new Set<string>());

  // StrictMode unmounts and remounts straight away in development. Waiting a tick means only a real
  // unmount shuts the worker down.
  const shutdown = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(shutdown.current);
    return () => {
      shutdown.current = setTimeout(() => thumbs.dispose());
    };
  }, [thumbs]);

  // Close documents that have left the list.
  useEffect(() => {
    const ids = new Set(items.map((i) => i.id));
    for (const id of open.current) {
      if (ids.has(id)) continue;
      open.current.delete(id);
      thumbs.close(id);
    }
  }, [items, thumbs]);

  /** Open a file, or try again with a password. */
  const start = useCallback(
    ({ id, file }: Pick<PdfItem, 'id' | 'file'>, password?: string) => {
      const patch = (change: Partial<PdfItem>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...change } : i)));
      return thumbs.open(id, file, password).then(
        ({ pageCount, restricted }) => {
          open.current.add(id);
          if (wantLocked) return patch(restricted ? { pageCount } : { error: errors.notLocked(file.name) });
          // pdf-lib can't rewrite encrypted files, even ones that open without a password.
          patch(restricted && !allowRestricted ? { error: errors.locked(file.name) } : { pageCount, error: null });
        },
        (error) => {
          const known = withName(toAppError(error), file);
          if (password !== undefined && known.code === 'locked') patch({ error: errors.wrongPassword(file.name) });
          else patch(wantLocked && known.code === 'locked' ? { pageCount: 0 } : { error: known });
        },
      );
    },
    [thumbs, allowRestricted, wantLocked],
  );
  const add = useCallback(
    (files: File[]) => {
      const added = files.map((file): PdfItem => ({ id: crypto.randomUUID(), file, pageCount: null, error: null, skip: [] }));
      setItems((old) => [...old, ...added]);
      for (const item of added) void start(item);
    },
    [start],
  );
  /** Swap a locked file for a copy without its password, made on this device. */
  const unlock = useCallback(async ({ id, file }: Pick<PdfItem, 'id' | 'file'>, password: string) => {
    const patch = (change: Partial<PdfItem>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...change } : i)));
    try {
      const { unlockHere } = await import('./jobs');
      const copy = await unlockHere(file, password);
      patch({ file: copy, error: null, pageCount: null });
      await start({ id, file: copy });
    } catch (error) {
      patch({ error: toAppError(error, file.name) });
    }
  }, [start]);
  return { items, setItems, add, open: start, unlock, thumbs };
}

const withName = (error: AppError, file: File) => (error.code === 'corrupt' ? errors.corrupt(file.name) : error);
