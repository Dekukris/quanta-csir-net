// Checks the content and the built pages. Run after build.mjs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), dist = join(here, 'dist');
const read = (n) => JSON.parse(readFileSync(join(here, 'content', `${n}.json`), 'utf8'));
const units = read('theory'), questions = read('questions');
assert.equal(new Set(questions.map((q) => q.id)).size, questions.length, 'question ids repeat');
for (const q of questions) {
  assert.ok(units[q.unit]?.topics[q.topic], `${q.id}: no such topic`);
  assert.equal(new Set(q.options).size, 4, `${q.id}: needs four different options`);
  assert.ok(q.options[q.answer] && q.why, `${q.id}: needs an answer and a reason`);
}
for (const [part, n] of [['A', 20], ['B', 25], ['C', 30]]) assert.ok(questions.filter((q) => q.part === part).length >= n, `part ${part} is too short for a paper`);
const files = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html'));
const html = new Map(files.map((f) => [f, readFileSync(join(dist, f), 'utf8')]));
const titles = new Set();
for (const [f, h] of html) {
  const title = /<title>(.*?)<\/title>/.exec(h)[1];
  assert.ok(!titles.has(title), `${f}: title is used twice`); titles.add(title);
  assert.ok(!/undefined|NaN|&amp;(lt|gt);|\{\{/.test(h), `${f}: broken text`);
  assert.equal(h.match(/<h1/g).length, f === '404.html' ? 1 : 1, `${f}: one h1`);
  for (const [, to] of h.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const [path, hash] = to.split('#');
    const target = path === '/' ? 'index.html' : path.slice(1);
    assert.ok(existsSync(join(dist, /\.\w+$/.test(target) ? target : `${target}.html`)), `${f}: ${to} leads nowhere`);
    if (hash) assert.ok(html.get(target)?.includes(`id="${hash}"`), `${f}: ${to} leads nowhere`);
  }
}
console.log(`${files.length} pages and ${questions.length} questions are fine`);
