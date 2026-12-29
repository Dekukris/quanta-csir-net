import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { parseChangelog } from '../../src/lib/changelog';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('remote settings', () => {
  let mod: typeof import('../../src/lib/config');
  beforeAll(async () => {
    vi.stubGlobal('document', { documentElement: { dataset: {} } });
    mod = await import('../../src/lib/config');
  });
  it('ships with the defaults', () => {
    expect(mod.parseConfig(JSON.parse(read('public/config.json')))).toEqual(mod.DEFAULTS);
  });
  it('survives anything', () => {
    for (const bad of [null, 'oops', 3, [], {}, { maintenance: 5, pausedTools: 'all', flags: 'no' }, { flags: { feedback: 'yes' } }]) expect(mod.parseConfig(bad)).toEqual(mod.DEFAULTS);
  });
  it('reads what it knows and ignores the rest', () => {
    expect(mod.parseConfig({ maintenance: ' Back at 5 ', pausedTools: ['scan-to-pdf', 7], flags: { feedback: false }, extra: 1 })).toEqual({
      maintenance: 'Back at 5', pausedTools: ['scan-to-pdf'], flags: { feedback: false, notifications: true },
    });
  });
});

it('the changelog starts with this version, and every release says something', () => {
  const releases = parseChangelog(read('CHANGELOG.md'));
  expect(releases[0]!.version).toBe(JSON.parse(read('package.json')).version);
  expect(releases[0]!.version).toBe(JSON.parse(read('server/package.json')).version);
  expect(releases.length).toBe(read('CHANGELOG.md').match(/^## /gm)!.length);
  for (const { items } of releases) expect(items.length).toBeGreaterThan(0);
});
