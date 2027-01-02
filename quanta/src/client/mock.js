import './site.js';
import { load, save } from './store.js';
import { questions, units } from './bank.js';

const PARTS = { A: { name: 'Part A', count: 20, limit: 15, right: 2, wrong: 0.5 }, B: { name: 'Part B', count: 25, limit: 20, right: 3.5, wrong: 0.875 }, C: { name: 'Part C', count: 30, limit: 20, right: 5, wrong: 1.25 } };
const $ = (id) => document.getElementById(id);
const byId = new Map(questions.map((q) => [q.id, q]));
const marks = (n) => String(Math.round(n * 1000) / 1000).replace('-', '−');

/** Weeks start on Monday, in the reader's own time. Counted from Monday 5 January 1970. */
function week(now = new Date()) { return Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5 - 4) / 7); }
function random(seed) { let a = seed * 2654435761 | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function paper(w) {
  const rnd = random(w);
  const mix = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return Object.entries(PARTS).flatMap(([part, p]) => mix(questions.filter((q) => q.part === part)).slice(0, p.count).map((q) => ({ id: q.id, order: mix([0, 1, 2, 3]) })));
}

let test = null, clock = 0;
const keep = () => save('test', test);
const startOf = (part) => ({ A: 0, B: 20, C: 45 })[part];
const partOf = (i) => (i < 20 ? 'A' : i < 45 ? 'B' : 'C');
const answered = (part) => test.paper.filter((p, i) => partOf(i) === part && test.answers[i] !== null).length;

function begin() {
  const w = week();
  test = { week: w, paper: paper(w), answers: Array(75).fill(null), marked: Array(75).fill(false), at: 0, end: Date.now() + 3 * 3600e3 };
  keep(); open();
}
function open() {
  $('lobby').hidden = true; $('result').hidden = true;
  const box = $('exam');
  box.hidden = false;
  document.body.classList.add('testing');
  box.innerHTML = `<div class="bar wrap"><p id="time" role="timer"></p><p class="parts">${Object.keys(PARTS).map((p) => `<button type="button" data-part="${p}">${PARTS[p].name}<span></span></button>`).join('')}</p><button type="button" class="button quiet" id="finish">Finish</button></div>
<div class="wrap paper"><section id="sheet" tabindex="-1"></section><section class="palette" aria-label="All questions">${Object.keys(PARTS).map((p) => `<h2>${PARTS[p].name}</h2><div>${Array.from({ length: PARTS[p].count }, (_, i) => `<button type="button" data-go="${startOf(p) + i}">${i + 1}</button>`).join('')}</div>`).join('')}</section></div>
<dialog id="sure"><h2>Finish the test?</h2><p id="tally"></p><p class="go"><button type="button" class="button" id="yes">Finish and see my score</button><button type="button" class="button quiet" id="no">Keep going</button></p></dialog>`;
  box.querySelectorAll('[data-part]').forEach((b) => b.addEventListener('click', () => go(startOf(b.dataset.part))));
  box.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.go))));
  $('finish').addEventListener('click', () => { $('tally').textContent = `You have answered ${test.answers.filter((a) => a !== null).length} questions. There is no way back in after this.`; $('sure').showModal(); });
  $('no').addEventListener('click', () => $('sure').close());
  $('yes').addEventListener('click', () => { $('sure').close(); finish(); });
  clearInterval(clock); clock = setInterval(tick, 500);
  go(test.at);
  tick();
}
function tick() {
  const left = Math.max(0, Math.round((test.end - Date.now()) / 1000));
  $('time').textContent = [Math.floor(left / 3600), Math.floor((left % 3600) / 60), left % 60].map((n, i) => (i ? String(n).padStart(2, '0') : n)).join(':');
  $('time').classList.toggle('low', left < 600);
  if (!left) finish();
}
function go(i) {
  test.at = i; keep();
  const part = partOf(i), p = PARTS[part], item = test.paper[i], q = byId.get(item.id);
  $('sheet').innerHTML = `<p class="soft">${p.name}, question ${i - startOf(part) + 1} of ${p.count}. ${marks(p.right)} marks, ${marks(-p.wrong)} if wrong.</p><p class="ask">${q.q}</p><div class="options" role="radiogroup" aria-label="Options">${item.order.map((o) => `<button type="button" role="radio" aria-checked="${test.answers[i] === o}" data-o="${o}">${q.options[o]}</button>`).join('')}</div><p id="full" class="warn" role="status"></p><p class="go steps"><button type="button" class="button quiet" id="back"${i ? '' : ' disabled'}>Back</button><button type="button" class="button" id="next"${i < 74 ? '' : ' disabled'}>Next</button><button type="button" class="text" id="flag" aria-pressed="${test.marked[i]}">${test.marked[i] ? 'Marked for review' : 'Mark for review'}</button><button type="button" class="text" id="clear"${test.answers[i] === null ? ' hidden' : ''}>Clear answer</button></p>`;
  const options = [...$('sheet').querySelectorAll('[data-o]')];
  options.forEach((b) => b.addEventListener('click', () => {
    if (test.answers[i] === null && answered(part) >= p.limit) { $('full').textContent = `You have answered ${p.limit} questions, the limit for ${p.name}. Clear one to answer this instead.`; return; }
    test.answers[i] = Number(b.dataset.o);
    options.forEach((x) => x.setAttribute('aria-checked', x === b)); $('clear').hidden = false; keep(); paint();
  }));
  $('clear').addEventListener('click', () => { test.answers[i] = null; options.forEach((x) => x.setAttribute('aria-checked', false)); $('clear').hidden = true; $('full').textContent = ''; keep(); paint(); });
  $('flag').addEventListener('click', () => { test.marked[i] = !test.marked[i]; $('flag').setAttribute('aria-pressed', test.marked[i]); $('flag').textContent = test.marked[i] ? 'Marked for review' : 'Mark for review'; keep(); paint(); });
  $('back').addEventListener('click', () => go(i - 1));
  $('next').addEventListener('click', () => go(i + 1));
  paint(); scrollTo(0, 0); $('sheet').focus({ preventScroll: true });
}
function paint() {
  for (const b of $('exam').querySelectorAll('[data-go]')) { const i = Number(b.dataset.go), a = test.answers[i] !== null, m = test.marked[i]; b.className = `${a ? 'answered' : ''} ${m ? 'marked' : ''}`; b.setAttribute('aria-label', `Question ${b.textContent}${a ? ', answered' : ''}${m ? ', marked for review' : ''}`); if (i === test.at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
  for (const b of $('exam').querySelectorAll('[data-part]')) { b.setAttribute('aria-pressed', b.dataset.part === partOf(test.at)); b.lastElementChild.textContent = `${answered(b.dataset.part)}/${PARTS[b.dataset.part].limit}`; }
}
function finish() {
  clearInterval(clock);
  const result = { date: Date.now(), week: test.week, score: 0, parts: {}, units: {} };
  for (const k in PARTS) result.parts[k] = { right: 0, wrong: 0, marks: 0 };
  test.paper.forEach((p, i) => {
    if (test.answers[i] === null) return;
    const q = byId.get(p.id), part = result.parts[partOf(i)], unit = (result.units[q.unit] ??= [0, 0]), ok = test.answers[i] === q.answer;
    part[ok ? 'right' : 'wrong']++; part.marks += ok ? PARTS[partOf(i)].right : -PARTS[partOf(i)].wrong; unit[0] += ok; unit[1]++;
  });
  for (const k in result.parts) result.score += result.parts[k].marks;
  save('results', [...load('results', []), result].slice(-30)); save('test', null);
  const taken = test; test = null;
  document.body.classList.remove('testing'); $('exam').hidden = true; $('exam').innerHTML = '';
  const box = $('result'); box.hidden = false;
  const rows = Object.entries(result.units).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]);
  box.innerHTML = `<section class="wrap head"><h1><span class="score">${marks(result.score)}</span> out of 200</h1><p class="go"><a class="button" href="/csir-net-physics/plan">Update my plan</a><a href="/csir-net-physics/mock-test">Back to mock tests</a></p></section>
<section class="wrap"><div class="table"><table><thead><tr><th scope="col">Part</th><th scope="col">Right</th><th scope="col">Wrong</th><th scope="col">Marks</th></tr></thead><tbody>${Object.entries(result.parts).map(([k, p]) => `<tr><th scope="row">${PARTS[k].name}</th><td>${p.right}</td><td>${p.wrong}</td><td>${marks(p.marks)}</td></tr>`).join('')}</tbody></table></div></section>
${rows.length ? `<section class="wrap"><h2>Where to look next</h2><ul class="byunit">${rows.map(([u, [r, n]]) => `<li class="u${u}"><a href="${units[u].path}">${units[u].name}</a><span>${r} of ${n} right</span></li>`).join('')}</ul></section>` : ''}
<section class="wrap"><h2>Every question</h2><ol class="questions review">${taken.paper.map((p, i) => { const q = byId.get(p.id), a = taken.answers[i]; return `<li class="q"><p class="ask">${q.q}</p><ol class="options">${p.order.map((o) => `<li class="${o === q.answer ? 'right' : o === a ? 'wrong' : ''}">${q.options[o]}</li>`).join('')}</ol><p>${a === null ? 'Not answered. ' : a === q.answer ? 'Right. ' : 'Wrong. '}${q.why}</p></li>`; }).join('')}</ol></section>`;
  scrollTo(0, 0);
}

const unfinished = load('test', null);
$('start-row').hidden = false;
if (unfinished?.paper?.every((p) => byId.has(p.id))) { test = unfinished; if (test.end < Date.now()) finish(); else { $('resume').hidden = false; $('start').textContent = 'Start over'; $('start').classList.add('quiet'); $('resume').classList.remove('quiet'); $('resume').parentElement.prepend($('resume')); } }
$('start').addEventListener('click', begin);
$('resume').addEventListener('click', open);
const past = load('results', []);
if (past.length) { $('past').hidden = false; $('history').innerHTML = past.toReversed().map((r) => `<li><span>${new Date(r.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span><strong>${marks(r.score)}</strong></li>`).join(''); }
