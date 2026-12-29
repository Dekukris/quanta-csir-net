import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLANNED, READY } from '../../src/tools/registry';

// axe can't judge text over gradients and glass, so the worst cases are worked out here from the real tokens.
const css = readFileSync(new URL('../../src/styles/index.css', import.meta.url), 'utf8');
type Rgba = [number, number, number, number];

function tokens(selector: string): Record<string, Rgba> {
  const block = css.slice(css.indexOf(`${selector} {`)).split('}')[0]!;
  const found: Record<string, Rgba> = {};
  for (const [, name, value] of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    const hex = /^#(..)(..)(..)$/.exec(value!);
    const rgb = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/.exec(value!);
    if (hex) found[name!] = [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16), 1];
    else if (rgb) found[name!] = rgb.slice(1).map(Number) as Rgba;
  }
  return found;
}
const over = ([r, g, b, a]: Rgba, under: Rgba): Rgba =>
  [r * a + under[0] * (1 - a), g * a + under[1] * (1 - a), b * a + under[2] * (1 - a), 1];
const luminance = (c: Rgba) => {
  const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: Rgba, b: Rgba) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe.each([['light', ':root'], ['dark', "[data-theme='dark']"]])('%s theme', (theme, selector) => {
  const t = tokens(selector);
  const washes = ['base', 'blob-1', 'blob-2', 'blob-3', 'blob-4'].map((n) => t[n]!);
  const surfaces = washes.flatMap((w) => {
    const glass = over(t.glass!, w);
    return [w, glass, over(t.tile!, glass), over(t['tile-hover']!, glass), t.solid!];
  });

  it.each(['ink', 'muted'])('%s text is AA on every surface', (name) => {
    for (const s of surfaces) expect(contrast(t[name]!, s)).toBeGreaterThanOrEqual(4.5);
  });
  it('danger text is AA on solid panels', () => expect(contrast(t.danger!, t.solid!)).toBeGreaterThanOrEqual(4.5));
  it('button text is AA', () => {
    expect(contrast(t['on-primary']!, t.primary!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t['on-primary']!, t['primary-hover']!)).toBeGreaterThanOrEqual(4.5);
  });
  it('focus rings and input borders are at least 3:1', () => {
    for (const s of surfaces) expect(contrast(t.focus!, s)).toBeGreaterThanOrEqual(3);
    expect(contrast(t['control-line']!, t.solid!)).toBeGreaterThanOrEqual(3);
  });
  it.runIf(theme === 'light')('tool icon lines are at least 3:1', () => {
    for (const tool of [...READY, ...PLANNED]) {
      const c = tool.color.match(/[\da-f]{2}/g)!.map((h) => parseInt(h, 16));
      for (const s of surfaces) expect(contrast([...c, 1] as Rgba, s), tool.id).toBeGreaterThanOrEqual(3);
    }
  });
});
