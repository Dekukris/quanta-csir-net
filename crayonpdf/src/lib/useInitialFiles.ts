import { useEffect, useRef } from 'react';

/** Add the files handed over from the home screen, exactly once. */
export function useInitialFiles(files: File[], add: (files: File[]) => void) {
  const pending = useRef(files);
  useEffect(() => {
    const now = pending.current;
    pending.current = [];
    if (now.length) add(now);
  });
}
