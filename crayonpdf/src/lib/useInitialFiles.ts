import { useEffect, useRef } from 'react';

/** Add the files handed over from another screen, exactly once each time. */
export function useInitialFiles(files: File[], add: (files: File[]) => void) {
  const taken = useRef<File[]>([]);
  useEffect(() => {
    if (taken.current === files) return;
    taken.current = files;
    if (files.length) add(files);
  });
}
