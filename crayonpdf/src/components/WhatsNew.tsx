import text from '../../CHANGELOG.md?raw';
import { parseChangelog } from '../lib/changelog';
import { Modal } from './Modal';

const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeZone: 'UTC' });

export default function WhatsNew({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="What’s new" onClose={onClose}>
      <div className="grid gap-6">
        {parseChangelog(text).map(({ version, date, items }) => (
          <section key={version}>
            <h3 className="text-lg font-bold">Version {version}</h3>
            <p className="text-sm text-muted">{day.format(new Date(date))}</p>
            <ul className="mt-2 grid list-disc gap-1.5 pl-5">{items.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
