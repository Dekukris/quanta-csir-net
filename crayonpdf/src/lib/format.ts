export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

/** File name without its extension, made safe to reuse in a new file name. */
export function baseName(name: string): string {
  const stem = name.replace(/\.[^./\\]+$/, '');
  // oxlint-disable-next-line no-control-regex
  return stem.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').trim() || 'file';
}

/** 7 of 120 -> "007", so files sort correctly in a folder. */
export const padIndex = (n: number, total: number) => String(n).padStart(String(total).length, '0');
