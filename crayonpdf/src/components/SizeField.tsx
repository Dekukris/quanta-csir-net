import { TextField } from './ui';

export type SizeUnit = 'KB' | 'MB';
export interface SizeInput {
  text: string;
  unit: SizeUnit;
}
export const sizeInBytes = ({ text, unit }: SizeInput) => {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() && value > 0 ? Math.round(value * 1024 * (unit === 'MB' ? 1024 : 1)) : 0;
};

/** A number with a KB/MB choice. */
export function SizeField({ label, value, onChange }: { label: string; value: SizeInput; onChange: (value: SizeInput) => void }) {
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <TextField label={label} inputMode="decimal" autoComplete="off" value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })}
          error={sizeInBytes(value) ? null : 'Enter a number above zero.'} />
      </div>
      <select aria-label="Unit" value={value.unit} onChange={(e) => onChange({ ...value, unit: e.target.value as SizeUnit })}
        className="mt-[1.875rem] min-h-12 rounded-xl border border-control bg-solid px-3 text-base text-ink">
        <option>KB</option>
        <option>MB</option>
      </select>
    </div>
  );
}
