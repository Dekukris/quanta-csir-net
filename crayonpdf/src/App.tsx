import { AnimatePresence, LazyMotion, m, MotionConfig } from 'framer-motion';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Banners } from './components/Banners';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Toaster } from './components/Toaster';
import { ToolIcon, WaxFilter } from './components/ToolIcon';
import { Button, Glyph, IconButton } from './components/ui';
import Home from './Home';
import { config, refreshConfig } from './lib/config';
import { isKind } from './lib/files';
import { HAS_SERVER, isFinished } from './lib/history';
import { startNotifying } from './lib/notify';
import { install, offerAndroidApp, startServiceWorker } from './lib/pwa';
import { queue, restoreQueue } from './lib/queue';
import { prefs, setTheme, theme, tray, useRoute, useStore } from './lib/store';
import { READY, type ReadyTool } from './tools/registry';

const JobsPage = lazy(() => import('./JobsPage'));
const Intro = lazy(() => import('./components/Intro'));
const WhatsNew = lazy(() => import('./components/WhatsNew'));
const FeedbackForm = lazy(() => import('./components/Feedback'));
const motionFeatures = () => import('./lib/motionFeatures').then((mod) => mod.default);

/** True once, on the first visit after an update. */
function justUpdated() {
  const last = prefs.get('version');
  prefs.set('version', __APP_VERSION__);
  return last !== null && last !== __APP_VERSION__;
}
const updated = justUpdated();

export default function App() {
  const route = useRoute();
  const tool = READY.find((t) => t.id === route);
  const [intro, setIntro] = useState(() => !tool && route !== 'jobs' && prefs.get('introSeen') !== 'yes');
  const [dialog, setDialog] = useState<'news' | 'feedback' | null>(() => (updated && !route ? 'news' : null));
  const { pausedTools, flags } = useStore(config);
  const offerInstall = useStore(install);
  const main = useRef<HTMLElement>(null);
  const firstRoute = useRef(true);

  useEffect(() => {
    document.title = tool ? `${tool.name} · CrayonPDF` : route === 'jobs' ? 'Jobs · CrayonPDF' : 'CrayonPDF: PDF tools in your browser';
    // A page change in a single-page app is silent for screen readers unless focus moves.
    if (!firstRoute.current) {
      window.scrollTo(0, 0);
      main.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    }
    firstRoute.current = false;
  }, [tool, route]);

  // Everything that can wait until the first screen has settled: interrupted work, settings, offline use.
  useEffect(() => {
    const stopNotifying = startNotifying();
    const timer = setTimeout(() => {
      void restoreQueue();
      void refreshConfig();
      startServiceWorker();
    }, 300);
    const checks = setInterval(() => !document.hidden && void refreshConfig(), 15 * 60_000);
    return () => {
      stopNotifying();
      clearTimeout(timer);
      clearInterval(checks);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={motionFeatures}>
        <div className="wash" aria-hidden="true"><i /><i /><i /><i /></div>
        <WaxFilter />
        <button type="button" className="sr-only z-50 rounded-xl bg-primary px-4 py-3 text-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3" onClick={() => main.current?.focus()}>
          Skip to content
        </button>
        <Header />
        <Banners />
        <main ref={main} tabIndex={-1} className="mx-auto min-h-dvh w-full max-w-6xl px-4 pt-5 pb-16 outline-none sm:px-6">
          {tool && pausedTools.includes(tool.id) ? <PausedTool name={tool.name} /> : tool ? <ToolScreen key={tool.id} tool={tool} /> : route === 'jobs' ? (
            <ErrorBoundary><Suspense fallback={<p role="status" className="py-16 text-center text-muted">Opening your jobs…</p>}><JobsPage /></Suspense></ErrorBoundary>
          ) : <Home />}
        </main>
        <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 pb-8 text-sm text-muted sm:px-6">
          <span>CrayonPDF {__APP_VERSION__}</span>
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setIntro(true)}>Show the intro</button>
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setDialog('news')}>What’s new</button>
          {HAS_SERVER && flags.feedback && <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setDialog('feedback')}>Send feedback</button>}
          {offerAndroidApp && <a href="./crayonpdf.apk" download="CrayonPDF.apk" className="inline-flex min-h-11 items-center underline underline-offset-4">Get the Android app (adds “Open with”)</a>}
          {offerInstall && <Button onClick={offerInstall}>Install the app</Button>}
        </footer>
        <Toaster />
        {dialog && (
          <Suspense fallback={null}>
            {dialog === 'news' ? <WhatsNew onClose={() => setDialog(null)} /> : <FeedbackForm onClose={() => setDialog(null)} />}
          </Suspense>
        )}
        <AnimatePresence>
          {intro && (
            <Suspense fallback={null}>
              <Intro onClose={() => { prefs.set('introSeen', 'yes'); setIntro(false); }} />
            </Suspense>
          )}
        </AnimatePresence>
      </LazyMotion>
    </MotionConfig>
  );
}

function PausedTool({ name }: { name: string }) {
  return (
    <div className="glass mx-auto mt-6 max-w-xl rounded-[28px] p-7">
      <h1 tabIndex={-1} className="text-2xl font-extrabold">{name} is paused for now</h1>
      <p className="mt-2 text-muted">It will be back soon. Your other tools and saved jobs still work.</p>
      <a href="#/" className="mt-3 inline-flex min-h-11 items-center gap-1.5 pr-3 underline underline-offset-4"><Glyph name="back" /> All tools</a>
    </div>
  );
}

function Header() {
  const current = useStore(theme);
  const active = useStore(queue).filter((j) => !isFinished(j)).length;
  const next = current === 'dark' ? 'light' : 'dark';
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5">
      <div className="glass mx-auto flex max-w-6xl items-center justify-between rounded-[20px] py-1.5 pr-1.5 pl-3">
        <a href="#/" className="flex min-h-11 items-center gap-2.5 rounded-xl pr-2 font-display text-xl font-extrabold tracking-tight" aria-label="CrayonPDF home">
          <img src="./icon.svg" alt="" width="32" height="32" /> CrayonPDF
        </a>
        <div className="flex items-center gap-1">
          <a href="#/jobs" className="flex min-h-11 items-center gap-2 rounded-xl px-3 font-medium hover:bg-tile-hover">
            Jobs
            {active > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-sm font-bold text-on-primary">{active}<span className="sr-only"> in progress</span></span>}
          </a>
          <IconButton label={`Use ${next} theme`} onClick={() => setTheme(next)}><Glyph name={current === 'dark' ? 'sun' : 'moon'} /></IconButton>
        </div>
      </div>
    </header>
  );
}

function ToolScreen({ tool }: { tool: ReadyTool }) {
  // Take the files waiting on the home screen, then clear them so they aren't added again later.
  const [initialFiles] = useState(() => tray.get().filter((f) => isKind(f, tool.accepts)));
  useEffect(() => tray.set([]), []);
  return (
    <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
      <a href="#/" className="inline-flex min-h-11 items-center gap-1.5 pr-3 text-muted hover:text-ink"><Glyph name="back" /> All tools</a>
      <div className="mt-1 mb-6 flex items-center gap-4">
        <ToolIcon tool={tool} className="size-16 shrink-0" />
        <div>
          <h1 tabIndex={-1} className="text-3xl font-extrabold tracking-tight sm:text-4xl">{tool.name}</h1>
          <p className="mt-1 text-muted">{tool.blurb}. {tool.server
            ? 'Uses a server. Your file is deleted after 1 hour, or as soon as you have the result.'
            : 'Works on your device, nothing is uploaded.'}</p>
        </div>
      </div>
      <ErrorBoundary>
        <Suspense fallback={<p role="status" className="py-16 text-center text-muted">Opening {tool.name}…</p>}>
          <tool.Component initialFiles={initialFiles} toolId={tool.id} />
        </Suspense>
      </ErrorBoundary>
    </m.div>
  );
}
