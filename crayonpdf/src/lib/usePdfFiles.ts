import { useCallback, useEffect, useRef, useState } from 'react';
import { errors, toAppError, type AppError } from './errors';
import { Thumbnailer } from './thumbs';

export interface PdfItem {
  id: string;
  file: File;
  /** null while the file is being opened. */
  pageCount: number | null;
  error: AppError | null;
  /** Zero-based pages the user has taken out. */
  skip: number[];
}

/** The PDFs on a tool screen, opened in the background so problems show up before the user presses go. */
export function usePdfFiles({ allowRestricted = false } = {}) {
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

  const load = useCallback(
    (files: File[], replace: boolean) => {
      const added = files.map((file): PdfItem => ({ id: crypto.randomUUID(), file, pageCount: null, error: null, skip: [] }));
      setItems((old) => (replace ? added : [...old, ...added]));
      for (const { id, file } of added) {
        const patch = (change: Partial<PdfItem>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...change } : i)));
        thumbs.open(id, file).then(
          ({ pageCount, restricted }) => {
            open.current.add(id);
            // pdf-lib can't rewrite encrypted files, even ones that open without a password.
            patch(restricted && !allowRestricted ? { error: errors.locked(file.name) } : { pageCount });
          },
          (error) => patch({ error: withName(toAppError(error), file) }),
        );
      }
    },
    [thumbs, allowRestricted],
  );
  const add = useCallback((files: File[]) => load(files, false), [load]);
  const replace = useCallback((files: File[]) => load(files.slice(0, 1), true), [load]);
  return { items, setItems, add, replace, thumbs };
}

const withName = (error: AppError, file: File) => (error.code === 'corrupt' ? errors.corrupt(file.name) : error);
