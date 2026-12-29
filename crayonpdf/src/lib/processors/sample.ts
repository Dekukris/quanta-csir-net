export const SAMPLE = 3;
/** Evenly spread picks, so one odd item at the start doesn't skew the guess. */
export function sample<T>(items: T[], count = SAMPLE): T[] {
  if (items.length <= count) return items;
  return Array.from({ length: count }, (_, i) => items[Math.floor(((i + 0.5) * items.length) / count)]!);
}
