/** Reads the plain-text notes in content/. README.md explains the marks at the start of each line. */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'content');
export const units = [], questions = [], cards = [];
for (const file of readdirSync(dir).filter((f) => /^\d+-/.test(f)).sort((a, b) => parseInt(a) - parseInt(b))) {
  const [, number, slug] = /^(\d+)-(.*)\.txt$/.exec(file);
  const unit = { n: Number(number), slug, name: '', about: '', topics: [] };
  units.push(unit);
  let topic = null, question = null;
  readFileSync(join(dir, file), 'utf8').split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const mark = line[0], rest = line.slice(2).trim();
    const bad = (why) => { throw new Error(`${file}:${i + 1}: ${why}`); };
    if (!topic && mark !== '@') { if (mark === '%') unit.name = rest; else unit.about = line; return; }
    if (mark === '@') {
      if (rest === 'cards') { topic = { cards: true }; return; }
      const [s, name] = rest.split(' | ');
      topic = { slug: s, name, id: `${number}.${s}`, lead: [], points: [], formulas: [], steps: [], examples: [], questions: [] };
      unit.topics.push(topic);
      return;
    }
    if (topic.cards) { const [front, back] = rest.split(' :: '); cards.push({ unit: unit.n, front, back: back ?? bad('a card needs two sides') }); return; }
    if (mark === '>') topic.lead.push(rest);
    else if (mark === '&') topic.demo = rest;
    else if (mark === '-') topic.points.push(rest);
    else if (mark === '=') { const [name, f, note] = rest.split(' :: '); topic.formulas.push({ name, f: f ?? bad('a formula needs a name and a formula'), note }); }
    else if (mark === '#') topic.steps.push(rest);
    else if (mark === '!') topic.examples.push({ q: rest, steps: [] });
    else if (mark === '~') topic.examples.at(-1).steps.push(rest);
    else if (mark === '?') { const [, id, q] = /^(\S+) (.*)$/.exec(rest); question = { id, part: id[0], unit: unit.n, topic: topic.id, q, options: [], answer: -1, why: '' }; questions.push(question); topic.questions.push(question); }
    else if (mark === '*' || mark === 'x') { if (mark === '*') question.answer = question.options.length; question.options.push(rest); }
    else if (mark === '.') question.why = rest;
    else bad(`unknown mark ${mark}`);
  });
}

/** content/links.txt: free material elsewhere, by unit and sometimes by topic. */
export const links = readFileSync(join(dir, 'links.txt'), 'utf8').split('\n').filter((l) => l.trim() && l[0] !== '#').map((l) => { const [where, kind, title, by, url] = l.split(' | '); return { where: where.split(',').map((w) => w.trim()), kind, title, by, url }; });
