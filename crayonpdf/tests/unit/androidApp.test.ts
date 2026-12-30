import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');
const config = read('vite.config.ts');
const strings = read('android/app/src/main/res/values/strings.xml').replaceAll('\\"', '"');
const manifest = read('android/app/src/main/AndroidManifest.xml');

it('the Android app shares the same kinds of file, in the same way, as the site accepts', () => {
  const target = JSON.parse(/name="share_target"[^>]*>(.*)<\/string>/.exec(strings)![1]!);
  const site = /const OPENS[^{]*(\{[\s\S]*?\n\};|\{.*\};)/.exec(config)![1]!;
  const types = [...site.matchAll(/'([a-z]+\/[^']+)'/g)].map((m) => m[1]!).sort();
  expect(types.length).toBeGreaterThan(4);
  expect([...target.params.files[0].accept].filter((t: string) => t.includes('/')).sort()).toEqual(types);
  expect(target).toMatchObject({ action: 'https://crayonpdf.zeromoonlabs.in/share', method: 'POST', enctype: 'multipart/form-data' });
  expect(target.params.files[0].name).toBe('files');
  expect(manifest).toContain('trusted.ManageDataLauncherActivity'); // the library crashes at start without it
  // Without this, opening a second file only brings the first one back.
  expect(/<activity [^>]*FileActivity[^>]*>/.exec(manifest)![0]).toContain('documentLaunchMode="always"');
  // And without this, the library restarts that window for ever.
  expect(read('android/app/src/main/java/in/zeromoonlabs/crayonpdf/FileActivity.java')).toContain('~Intent.FLAG_ACTIVITY_NEW_DOCUMENT');
  expect(manifest.indexOf('intent.action.VIEW')).toBeGreaterThan(manifest.indexOf('.FileActivity'));
  for (const type of types) expect(manifest).toContain(`android:mimeType="${type}"`);
});

it('the app to download is there, for the site that vouches for it', () => {
  expect(existsSync('public/crayonpdf.apk')).toBe(true);
  expect(execFileSync('unzip', ['-l', 'public/crayonpdf.apk']).toString()).toContain('AndroidManifest.xml');
  const [link] = JSON.parse(read('public/.well-known/assetlinks.json'));
  expect(link.target.package_name).toBe('in.zeromoonlabs.crayonpdf');
  expect(read('android/app/build.gradle')).toContain(`applicationId '${link.target.package_name}'`);
  expect(config).toContain(`id: '${link.target.package_name}'`);
  expect(link.target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});
