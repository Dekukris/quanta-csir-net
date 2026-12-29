import { useEffect, useState } from 'react';
import { HAS_SERVER } from '../lib/history';
import { findServer } from '../lib/server';

/** Says so when the conversion server can't be reached, and keeps checking until it can. */
export function ServerNotice() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!HAS_SERVER) return;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const check = async () => {
      clearTimeout(timer);
      const found = await findServer(controller.signal);
      if (controller.signal.aborted) return;
      setAway(!found);
      if (!found) timer = setTimeout(check, 10_000);
    };
    void check();
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, []);
  return (
    <div role="status" className="empty:-mb-4">
      {away && (
        <p className="rounded-2xl border border-control bg-solid p-4">
          <span className="font-semibold">The conversion server can’t be reached right now.</span> You can still start. Your file waits on this device, and converts when the server is back.
        </p>
      )}
    </div>
  );
}
