import { useId, useState, type FormEvent } from 'react';
import { toAppError, type AppError } from '../lib/errors';
import { about, prepareScreenshot, sendFeedback } from '../lib/feedback';
import { FileButton } from './files';
import { Modal } from './Modal';
import { Tick } from './Tick';
import { Button, ProblemBox } from './ui';

export default function FeedbackForm({ onClose }: { onClose: () => void }) {
  const id = useId();
  const [message, setMessage] = useState('');
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [state, setState] = useState<'writing' | 'sending' | 'sent'>('writing');
  const [problem, setProblem] = useState<AppError | null>(null);
  const [copied, setCopied] = useState(false);
  const { version, browser } = about();

  const pick = async ([file]: File[]) => {
    setProblem(null);
    try {
      setScreenshot(await prepareScreenshot(file!));
    } catch (error) {
      setProblem(toAppError(error));
    }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setState('sending');
    setProblem(null);
    try {
      await sendFeedback({ message: message.trim(), screenshot, version, browser });
      setState('sent');
    } catch (error) {
      setProblem(toAppError(error));
      setState('writing');
    }
  };

  if (state === 'sent') {
    return (
      <Modal title="Send feedback" onClose={onClose}>
        <p role="status" className="flex items-center gap-3 text-lg font-semibold"><Tick /> Thank you. Your feedback was sent.</p>
      </Modal>
    );
  }
  return (
    <Modal title="Send feedback" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <div>
          <label htmlFor={id} className="mb-1.5 block font-medium">What went well, or what should be better?</label>
          <textarea id={id} required maxLength={4000} rows={5} value={message} onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-xl border border-control bg-solid p-3.5 text-base text-ink" />
        </div>
        {screenshot ? (
          <div className="flex flex-wrap items-end gap-3">
            <img src={screenshot} alt="Your screenshot" className="max-h-40 rounded-lg border border-line" />
            <Button onClick={() => setScreenshot(null)}>Remove screenshot</Button>
          </div>
        ) : (
          <FileButton kinds={['image']} onFiles={pick}>Add a screenshot (optional)</FileButton>
        )}
        {screenshot && <p className="text-sm">Check that it doesn’t show anything private.</p>}
        <div className="rounded-xl border border-line p-3 text-sm">
          <p>Sent along with it: CrayonPDF {version}, and your browser’s description of itself:</p>
          <p className="mt-1 break-words text-muted">{browser}</p>
          <p className="mt-1">Never your files or their names.</p>
        </div>
        {problem && (
          <ProblemBox message={problem.message} hint={problem.hint}>
            <Button onClick={() => navigator.clipboard.writeText(message).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy message'}</Button>
          </ProblemBox>
        )}
        <Button type="submit" variant="primary" disabled={!message.trim() || state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send'}</Button>
      </form>
    </Modal>
  );
}
