import { config } from '../lib/config';
import { isFinished } from '../lib/history';
import { online, update } from '../lib/pwa';
import { queue } from '../lib/queue';
import { useStore } from '../lib/store';
import { Button } from './ui';

/** Notes across the top: maintenance, no connection, a new version. */
export function Banners() {
  const { maintenance } = useStore(config);
  const connected = useStore(online);
  const switchOver = useStore(update);
  const idle = useStore(queue).every(isFinished);
  return (
    <div role="status" className="mx-auto grid max-w-6xl gap-2 px-4 sm:px-6 [&>*]:mt-3">
      {maintenance && <Banner>{maintenance}</Banner>}
      {!connected && <Banner><strong>You’re offline.</strong> Tools that work on your device keep working. Office conversions wait until you’re back.</Banner>}
      {/* Updating reloads the page, so it waits for a moment when nothing is running. */}
      {switchOver && idle && (
        <Banner>
          <span className="flex flex-wrap items-center justify-between gap-3"><strong>A new version is ready.</strong> <Button onClick={switchOver}>Update now</Button></span>
        </Banner>
      )}
    </div>
  );
}

const Banner = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-2xl border border-control bg-solid px-4 py-2.5">{children}</div>
);
