import { useEffect, useRef, useState } from 'react';
import { inApp } from '../lib/android';
import { plural } from '../lib/format';
import { Button, ProblemBox } from './ui';

function explain(error: unknown): { message: string; hint: string } {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError') return { message: inApp ? 'CrayonPDF isn’t allowed to use the camera.' : 'The camera is blocked for this site.', hint: inApp ? 'Allow it in the phone’s settings, under Apps, CrayonPDF, Permissions. Or choose photos from your device instead.' : 'Allow it in your browser’s site settings, or choose photos from your device instead.' };
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return { message: 'No camera was found.', hint: 'Connect one, or choose photos from your device instead.' };
  if (name === 'NotReadableError') return { message: 'Another app is using the camera.', hint: 'Close that app, then try again.' };
  return { message: 'The camera couldn’t start.', hint: 'Choose photos from your device instead.' };
}

/** Live camera view for photographing pages one after another. Nothing is recorded or sent anywhere. */
export function Camera({ onPhoto, onClose }: { onPhoto: (file: File) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<{ message: string; hint: string } | null>(null);
  const [taken, setTaken] = useState(0);
  const [saving, setSaving] = useState(0);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    let stream: MediaStream | null = null;
    let closed = false;
    const start = async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('No camera support');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 3840 }, height: { ideal: 2160 } } });
        if (closed) return stream.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = stream;
        await video.current!.play();
        setReady(true);
      } catch (error) {
        if (!closed) setProblem(explain(error));
      }
    };
    void start();
    return () => {
      closed = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const shoot = () => {
    const { videoWidth: width, videoHeight: height } = video.current!;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(video.current!, 0, 0);
    // The picture is captured now. Encoding it can take a second or two, so count it straight away.
    setTaken((n) => n + 1);
    setSaving((n) => n + 1);
    canvas.toBlob((blob) => {
      setSaving((n) => n - 1);
      if (!blob) {
        setTaken((n) => n - 1);
        return setProblem({ message: 'That photo couldn’t be saved.', hint: 'Your device may be low on memory. Close other apps, then open the camera again.' });
      }
      onPhoto(new File([blob], `photo-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jpg`, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.95);
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-label="Camera" className="glass m-auto w-[min(48rem,calc(100vw-1.5rem))] rounded-[28px] bg-solid p-4 text-ink">
      {problem ? (
        <ProblemBox {...problem} />
      ) : (
        <video ref={video} playsInline muted aria-label="Camera view" className="max-h-[65dvh] w-full rounded-2xl bg-black object-contain" />
      )}
      <p role="status" className="mt-3 text-center text-muted">
        {taken ? `${plural(taken, 'photo')} added` : problem ? '' : 'Fit the whole page in view, on a darker surface.'}
      </p>
      <div className="mt-3 flex justify-center gap-3">
        {!problem && <Button variant="primary" className="min-h-14 px-8 text-lg" onClick={shoot} disabled={!ready}>Take photo</Button>}
        <Button className="min-h-14" disabled={saving > 0} onClick={() => dialog.current?.close()}>{saving ? 'Saving…' : taken ? 'Done' : 'Close'}</Button>
      </div>
    </dialog>
  );
}
