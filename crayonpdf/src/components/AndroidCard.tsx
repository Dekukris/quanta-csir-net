import { useEffect, useState } from 'react';
import { hasAndroidApp } from '../lib/pwa';
import { prefs } from '../lib/store';
import { Glyph, IconButton } from './ui';

/** For Android phones showing the site, which can't be in the "Open with" list itself. */
export function AndroidCard() {
  const [hidden, setHidden] = useState(() => prefs.get('androidCard') === 'closed');
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    void hasAndroidApp().then(setInstalled);
  }, []);
  if (hidden) return null;
  return (
    <section aria-label="Android app" className="glass grid gap-3 rounded-[22px] p-4">
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 pt-1.5 text-lg font-bold">{installed ? 'The Android app is on this phone' : 'Open PDFs from WhatsApp and Files'}</h2>
        <IconButton label="Hide this" onClick={() => { prefs.set('androidCard', 'closed'); setHidden(true); }}><Glyph name="close" /></IconButton>
      </div>
      {installed ? <p>Tap a PDF in WhatsApp or Files and choose CrayonPDF. New apps are often at the very end of the list, so scroll down.</p> : (
        <>
          <p>This is the web version. The Android app is in the “Open with” and Share lists, and works without internet.</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Download it, then open the downloaded file.</li>
            <li>If Android asks, allow your browser to install apps.</li>
            <li>Tap a PDF and choose CrayonPDF. The first time, scroll to the end of the list.</li>
          </ol>
          <a href="./crayonpdf.apk" download="CrayonPDF.apk" className="inline-flex min-h-12 items-center justify-center rounded-[18px] bg-primary px-5 py-2 font-semibold text-on-primary">Download the Android app</a>
        </>
      )}
    </section>
  );
}
