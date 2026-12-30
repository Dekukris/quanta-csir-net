import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');
const config = read('vite.config.ts');
const manifest = read('android/app/src/main/AndroidManifest.xml');
const java = (name: string) => read(`android/app/src/main/java/in/zeromoonlabs/crayonpdf/${name}.java`);

it('the Android app takes the same kinds of file as the site', () => {
  const site = /const OPENS[^{]*(\{[\s\S]*?\n\};|\{.*\};)/.exec(config)![1]!;
  const types = [...site.matchAll(/'([a-z]+\/[^']+)'/g)].map((m) => m[1]!);
  expect(types.length).toBeGreaterThan(4);
  for (const type of types) expect(manifest).toContain(`android:mimeType="${type}"`);
  // Without this, opening a second file only brings the first one back.
  expect(/<activity [^>]*FileActivity[^>]*>/.exec(manifest)![0]).toContain('documentLaunchMode="always"');
  expect(manifest.indexOf('intent.action.VIEW')).toBeGreaterThan(manifest.indexOf('.FileActivity'));
});

it('page and app agree on what they can ask of each other', () => {
  const page = /interface AppBridge \{([\s\S]*?)\n\}/.exec(read('src/lib/android.ts'))![1]!;
  const asked = [...page.matchAll(/^ {2}(\w+)\(/gm)].map((m) => m[1]!).sort();
  const answered = [...java('Bridge').matchAll(/@JavascriptInterface\s+public \w+ (\w+)\(/g)].map((m) => m[1]!).sort();
  expect(answered).toEqual(asked);
});

it('the app to download carries the whole site, for offline use, and can’t reach the internet', () => {
  const list = execFileSync('unzip', ['-Z1', 'public/crayonpdf.apk']).toString();
  for (const file of ['index.html', 'privacy.html', 'config.json', 'icon.svg']) expect(list).toContain(`assets/site/${file}\n`);
  expect(list).not.toMatch(/assets\/site\/(office|sw|.*\.apk)/);
  // Binary manifests keep their text as UTF-16.
  const inside = execFileSync('unzip', ['-p', 'public/crayonpdf.apk', 'AndroidManifest.xml']).toString('utf16le') + execFileSync('unzip', ['-p', 'public/crayonpdf.apk', 'AndroidManifest.xml']).subarray(1).toString('utf16le');
  expect(inside).toContain('android.permission.CAMERA');
  expect(inside).not.toContain('android.permission.INTERNET');
  expect(manifest).toMatch(/permission\.INTERNET" tools:node="remove"/);
});

it('the site vouches for the app', () => {
  const [link] = JSON.parse(read('public/.well-known/assetlinks.json'));
  expect(link.target.package_name).toBe('in.zeromoonlabs.crayonpdf');
  expect(read('android/app/build.gradle')).toContain(`applicationId '${link.target.package_name}'`);
  expect(config).toContain(`id: '${link.target.package_name}'`);
  expect(link.target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});

it('no worker starts another one from an address: a recent WebView never asks the app for that file', () => {
  const nested = readdirSync('src/workers').filter((file) => /new Worker\(\s*new URL/.test(readFileSync(`src/workers/${file}`, 'utf8')));
  expect(nested).toEqual([]);
});
