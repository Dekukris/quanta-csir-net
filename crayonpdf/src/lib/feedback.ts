import { AppError } from './errors';
import { serverUrl } from './server';

/** Everything that's sent, and nothing else. The form shows the last two to the person first. */
export interface Feedback {
  message: string;
  /** A small JPEG as a data URL, only if the person picked one. */
  screenshot: string | null;
  version: string;
  browser: string;
}

export const about = () => ({ version: __APP_VERSION__, browser: navigator.userAgent });

/** Redrawing a picture makes it smaller, and drops hidden details such as where it was taken. */
export async function prepareScreenshot(file: File): Promise<string> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch {
    throw new AppError('corrupt', `“${file.name}” can’t be read as a picture.`, 'Choose a JPG, PNG or WebP image.');
  }
}

export async function sendFeedback(feedback: Feedback): Promise<void> {
  let status = 0;
  try {
    const response = await fetch(serverUrl('feedback'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(feedback) });
    status = response.status;
  } catch {
    // no connection
  }
  if (status === 204) return;
  if (status === 429) throw new AppError('unknown', 'That’s a lot of feedback at once.', 'Wait a minute, then send it again. Your message is still here.');
  throw new AppError('unknown', navigator.onLine ? 'Your feedback couldn’t be sent.' : 'You’re offline.', 'Your message is still here. Try again later, or copy it for safekeeping.');
}
