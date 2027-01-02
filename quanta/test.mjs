// Checks the content and the built pages. Run after build.mjs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cards, links, questions, units } from './src/content.mjs';
import { demos } from './src/client/demos.js';

const here = dirname(fileURLToPath(import.meta.url)), dist = join(here, 'dist');

assert.equal(new Set(questions.map((q) => q.id)).size, questions.length, 'question ids repeat');
for (const q of questions) {
  assert.equal(q.options.length, 4, `${q.id}: needs four options`);
  assert.equal(new Set(q.options).size, 4, `${q.id}: needs four different options`);
  assert.ok(q.options[q.answer] && q.why, `${q.id}: needs an answer and a reason`);
}
const slugs = new Set(units.map((u) => String(u.n)).concat('all', units.flatMap((u) => u.topics.map((t) => t.slug))));
for (const u of units) for (const t of u.topics) {
  for (const k of ['lead', 'points', 'formulas', 'steps', 'examples', 'questions']) assert.ok(t[k].length, `${t.slug}: no ${k}`);
  assert.ok(!t.demo || demos[t.demo], `${t.slug}: no demo called ${t.demo}`);
}
assert.equal(new Set(units.flatMap((u) => u.topics.map((t) => t.slug))).size, units.reduce((n, u) => n + u.topics.length, 0), 'topic slugs repeat');
assert.equal(new Set(cards.map((c) => c.front)).size, cards.length, 'two cards have the same front');
for (const l of links) { assert.ok(/^https?:\/\//.test(l.url), `${l.title}: bad address`); for (const w of l.where) assert.ok(slugs.has(w), `${l.title}: no unit or topic ${w}`); }
for (const [part, n] of [['A', 20], ['B', 25], ['C', 30]]) assert.ok(questions.filter((q) => q.part === part).length >= n, `part ${part} is too short for a paper`);
const files = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html'));
const html = new Map(files.map((f) => [f, readFileSync(join(dist, f), 'utf8')]));
const titles = new Set();
for (const [f, h] of html) {
  const title = /<title>(.*?)<\/title>/.exec(h)[1];
  assert.ok(!titles.has(title), `${f}: title is used twice`); titles.add(title);
  assert.ok(!/undefined|NaN|&amp;(lt|gt);|\{\{|\$\{/.test(h), `${f}: broken text`);
  assert.equal(h.match(/<h1/g).length, f === '404.html' ? 1 : 1, `${f}: one h1`);
  for (const [, to] of h.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const [address, hash] = to.split('#'), path = address.split('?')[0];
    const target = path === '/' ? 'index.html' : path.slice(1);
    assert.ok(existsSync(join(dist, /\.\w+$/.test(target) ? target : `${target}.html`)), `${f}: ${to} leads nowhere`);
    if (hash) assert.ok(html.get(target)?.includes(`id="${hash}"`), `${f}: ${to} leads nowhere`);
  }
}
console.log(`${files.length} pages and ${questions.length} questions are fine`);
