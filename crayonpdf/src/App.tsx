import { AnimatePresence, LazyMotion, m, MotionConfig } from 'framer-motion';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Banners } from './components/Banners';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Toaster } from './components/Toaster';
import { LiquidBackground } from './components/LiquidBackground';
import { ToolIcon, WaxFilter } from './components/ToolIcon';
import { Button, Glyph, IconButton } from './components/ui';
import Home from './Home';
import { desk, fileForTools, findDoc, restoreDesk } from './lib/desk';
import { OnScreen } from './lib/handover';
import { config, refreshConfig } from './lib/config';
import { isKind } from './lib/files';
import { HAS_SERVER, isFinished } from './lib/history';
import { startNotifying } from './lib/notify';
import { install, offerAndroidApp, startServiceWorker } from './lib/pwa';
import { queue, restoreQueue } from './lib/queue';
import { prefs, setTheme, theme, tray, useRoute, useStore } from './lib/store';
import { READY, type ReadyTool } from './tools/registry';

const JobsPage = lazy(() => import('./JobsPage'));
const ViewTool = lazy(() => import('./tools/ViewTool'));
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

/** Addresses from before two tools became one. */
const MOVED: Record<string, string> = { 'scan-to-pdf': 'scan', 'scan-to-jpg': 'scan' };

export default function App() {
  const route = useRoute();
  const [toolId = '', doc = null] = route.split('/') as [string?, string?];
  const tool = READY.find((t) => t.id === (MOVED[toolId] ?? toolId));
  const tools = useOpenTools(tool, doc);
  const front = tools.find((t) => t.tool === tool)?.key;
  const [intro, setIntro] = useState(() => !tool && route !== 'jobs' && prefs.get('introSeen') !== 'yes');
  const [dialog, setDialog] = useState<'news' | 'feedback' | null>(() => (updated && !route ? 'news' : null));
  const { pausedTools, flags } = useStore(config);
  const offerInstall = useStore(install);
  const main = useRef<HTMLElement>(null);
  const firstRoute = useRef(true);

  useEffect(() => {
    document.title = tool ? `${tool.name} · CrayonPDF` : route === 'jobs' ? 'My files · CrayonPDF' : 'CrayonPDF: your PDF buddy';
    // A page change in a single-page app is silent for screen readers unless focus moves.
    if (!firstRoute.current) {
      window.scrollTo(0, 0);
      main.current?.querySelector<HTMLElement>(':scope > :not([hidden]) h1')?.focus({ preventScroll: true });
    }
    // A tool's screen can arrive a moment after its address does.
    if (!tool || tool.id === 'view' || front) firstRoute.current = false;
  }, [tool, route, front]);

  // Everything that can wait until the first screen has settled: interrupted work, settings, offline use.
  useEffect(() => {
    const stopNotifying = startNotifying();
    const timer = setTimeout(() => {
      void restoreQueue();
      void restoreDesk();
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
        <LiquidBackground />
        <WaxFilter />
        <button type="button" className="sr-only z-50 rounded-xl bg-primary px-4 py-3 text-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3" onClick={() => main.current?.focus()}>
          Skip to content
        </button>
        <Header />
        <Banners />
        <main ref={main} tabIndex={-1} className="mx-auto min-h-dvh w-full max-w-6xl px-4 pt-5 pb-16 outline-none sm:px-6">
          {tools.map((t) => <ToolScreen key={t.key} open={t} active={t.tool === tool && !pausedTools.includes(tool.id)} />)}
          {tool && pausedTools.includes(tool.id) ? <PausedTool name={tool.name} /> : tool?.id === 'view' ? (
            <ErrorBoundary key="view"><Suspense fallback={<p role="status" className="py-16 text-center text-muted">Opening…</p>}><ViewTool doc={doc} /></Suspense></ErrorBoundary>
          ) : tool ? null : route === 'jobs' ? (
            <ErrorBoundary><Suspense fallback={<p role="status" className="py-16 text-center text-muted">Opening your files…</p>}><JobsPage /></Suspense></ErrorBoundary>
          ) : <Home />}
        </main>
        <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 pb-8 text-sm text-muted sm:px-6">
          <span>CrayonPDF {__APP_VERSION__}</span>
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setIntro(true)}>Show the intro</button>
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setDialog('news')}>What’s new</button>
          <a href="./privacy.html" className="inline-flex min-h-11 items-center underline underline-offset-4">Privacy</a>
          {HAS_SERVER && flags.feedback && <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setDialog('feedback')}>Send feedback</button>}
          {offerAndroidApp && <a href="./crayonpdf.apk" download="CrayonPDF.apk" className="inline-flex min-h-11 items-center underline underline-offset-4">Get the Android app (adds “Open with”)</a>}
          {/* On Android this would only add the site, without "Open with", under the same name as the real app. */}
          {offerInstall && !offerAndroidApp && <Button onClick={offerInstall}>Install the app</Button>}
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
      <p className="mt-2 text-muted">It will be back soon. Your other tools and saved files still work.</p>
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
      <div className="glass over mx-auto flex max-w-6xl items-center justify-between rounded-[20px] py-1.5 pr-1.5 pl-3">
        <a href="#/" className="flex min-h-11 items-center gap-2.5 rounded-xl pr-2 font-display text-xl font-extrabold tracking-tight" aria-label="CrayonPDF home">
          <img src="./icon.svg" alt="" width="34" height="34" />
          <span className="grid leading-none">CrayonPDF<span className="mt-0.5 font-sans text-xs font-medium tracking-normal text-muted">Your PDF buddy</span></span>
        </a>
        <div className="flex items-center gap-1">
          <a href="#/jobs" className="flex min-h-11 items-center gap-2 rounded-xl px-3 font-medium hover:bg-tile-hover">
            My files
            {active > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-sm font-bold text-on-primary">{active}<span className="sr-only"> in progress</span></span>}
          </a>
          <IconButton label={`Use ${next} theme`} onClick={() => setTheme(next)}><Glyph name={current === 'dark' ? 'sun' : 'moon'} /></IconButton>
        </div>
      </div>
    </header>
  );
}

interface OpenTool {
  key: string;
  tool: ReadyTool;
  /** Handed over from another screen. A new list is added to what's there. */
  files: File[];
  /** The open PDF these came from. Coming back by the same address doesn't hand it over again. */
  doc: string | null;
  /** It was opened with a password, and this is a copy without one. */
  unlocked: boolean;
  usedAt: number;
}
/** How many tools keep their work while you're elsewhere. */
const KEEP_TOOLS = 4;
/** These gather files. In the others, new files start afresh. */
const GATHERS = new Set(['merge', 'jpg-to-pdf', 'scan']);

/** Tools stay as they were left, files, settings, results and all, so going back to one is never starting over. */
function useOpenTools(tool: ReadyTool | undefined, doc: string | null) {
  const [all, setAll] = useState<OpenTool[]>([]);
  const route = useRoute();
  const waiting = useStore(tray);
  const count = useRef(0);
  const latest = useRef(all);
  useLayoutEffect(() => {
    latest.current = all;
  });
  useLayoutEffect(() => {
    if (!tool || tool.id === 'view') return;
    let live = true;
    const show = (files: File[], from: string | null, unlocked = false) => setAll((old) => {
      const known = old.find((t) => t.tool.id === tool.id);
      const usedAt = ++count.current;
      const next = known && (files.length === 0 || GATHERS.has(tool.id))
        ? { ...known, usedAt, doc: files.length ? from : known.doc, files: files.length ? files : known.files, unlocked: files.length ? unlocked : known.unlocked }
        : { key: `${tool.id}-${usedAt}`, tool, files, doc: from, unlocked, usedAt };
      const others = old.filter((t) => t.tool.id !== tool.id).sort((a, b) => b.usedAt - a.usedAt).slice(0, KEEP_TOOLS - 1);
      // In a fixed order: moving a screen in the page would reset its scrolling.
      return [...others, next].sort((a, b) => a.key.localeCompare(b.key));
    });
    if (doc) {
      if (latest.current.some((t) => t.tool.id === tool.id && t.doc === doc)) show([], null);
      else void (tool.id === 'unlock' ? findDoc(doc) : fileForTools(doc)).then((found) => {
        if (live) show(found ? [found.file] : [], found ? doc : null, !!found && 'unlocked' in found && found.unlocked);
      });
    } else {
      const files = tray.get().filter((f) => isKind(f, tool.accepts));
      if (tray.get().length) tray.set([]); // so they aren't added again later
      show(files, null);
    }
    return () => {
      live = false;
    };
  }, [tool, doc, route, waiting]);
  return all;
}

function ToolScreen({ open: { tool, files, doc, unlocked }, active }: { open: OpenTool; active: boolean }) {
  const screen = useRef<HTMLDivElement>(null);
  const source = useStore(desk).find((d) => d.id === doc);
  useEffect(() => {
    // An open dialog would keep the rest of the page out of reach, even with its screen put away.
    if (!active) screen.current?.querySelectorAll('dialog[open]').forEach((d) => (d as HTMLDialogElement).close());
  }, [active]);
  return (
    <OnScreen.Provider value={active}>
      <div ref={screen} hidden={!active} data-screen={active ? tool.id : undefined}>
        <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
          <nav aria-label="Back" className="flex flex-wrap gap-x-4">
            <a href="#/" className="inline-flex min-h-11 items-center gap-1.5 pr-1 text-muted hover:text-ink"><Glyph name="back" /> All tools</a>
            {source && <a href={`#/view/${source.id}`} className="inline-flex min-h-11 max-w-full min-w-0 items-center gap-1.5 text-muted hover:text-ink"><Glyph name="file" className="size-4 shrink-0" /><span className="truncate">Back to {source.name}</span></a>}
          </nav>
          <div className="tool-head mt-1 mb-6 flex items-center gap-4">
            <ToolIcon tool={tool} className="size-16 shrink-0" />
            <div>
              <h1 tabIndex={-1} className="text-3xl font-extrabold tracking-tight sm:text-4xl">{tool.name}</h1>
              <p className="mt-1 text-muted"><span data-blurb>{tool.blurb}. </span>{tool.server
                ? 'Uses a server. Your file is deleted after 1 hour, or as soon as you have the result.'
                : 'Works on your device, nothing is uploaded.'}</p>
            </div>
          </div>
          {unlocked && <p className="mb-4 rounded-2xl border border-line bg-solid px-4 py-3 text-sm">You opened this PDF with its password, so this is an unlocked copy. The original stays locked.</p>}
          <ErrorBoundary>
            <Suspense fallback={<p role="status" className="py-16 text-center text-muted">Opening {tool.name}…</p>}>
              <tool.Component initialFiles={files} toolId={tool.id} doc={doc} />
            </Suspense>
          </ErrorBoundary>
        </m.div>
      </div>
    </OnScreen.Provider>
  );
}
