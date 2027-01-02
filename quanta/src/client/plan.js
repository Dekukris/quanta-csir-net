import './site.js';
import { load, save } from './store.js';
import { units } from './bank.js';

const $ = (id) => document.getElementById(id);
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const saved = load('plan', { hours: 4, weak: [], date: '' });
$('form').hidden = false; $('hours').value = saved.hours; $('date').value = saved.date;
const boxes = [...document.querySelectorAll('.pick input')];
for (const b of boxes) b.checked = saved.weak.includes(Number(b.value));
const time = (h) => { const m = Math.max(5, Math.round((h * 60) / 5) * 5), H = Math.floor(m / 60); return [H && `${H} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(' '); };

function make() {
  const hours = Math.min(14, Math.max(1, Number($('hours').value) || 4)), weak = boxes.filter((b) => b.checked).map((b) => Number(b.value)), date = $('date').value;
  save('plan', { hours, weak, date });
  const done = load('topics', []), score = {};
  for (const r of load('results', []).slice(-3)) for (const u in r.units) { score[u] ??= [0, 0]; score[u][0] += r.units[u][0]; score[u][1] += r.units[u][1]; }
  const weight = units.map((u, i) => {
    if (!i) return 0;
    const s = score[i], left = u.topics.filter((t) => !done.includes(t)).length / u.topics.length;
    return Math.max(0.3, 0.5 + left + (weak.includes(i) ? 1.2 : 0) + (s && s[1] > 1 ? 1.5 * (1 - s[0] / s[1]) : 0.5));
  });
  // Hand out 12 study blocks: each goes to the unit furthest behind its share, never the same one twice in a day.
  const total = weight.reduce((a, b) => a + b), got = units.map(() => 0), week = days.map(() => []);
  for (let k = 1; k <= 12; k++) { const day = week[Math.floor((k - 1) / 2)]; const pick = weight.map((w, i) => [i && !day.includes(i) ? (w / total) * k - got[i] : -99, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])[0][1]; got[pick]++; day.push(pick); }
  const apt = Math.min(0.5, hours / 6), rev = Math.min(0.75, hours / 6), block = (hours - apt - rev) / 2;
  const link = (i) => `<a class="u${i} dot" href="${units[i].path}">${units[i].name}</a>`;
  const left = date ? Math.round((new Date(`${date}T00:00`) - new Date().setHours(0, 0, 0, 0)) / 864e5) : null;
  $('week').innerHTML = `${left === null ? '' : `<p class="count">${left > 0 ? `<strong>${left}</strong> ${left === 1 ? 'day' : 'days'} to go` : left === 0 ? 'Your exam is today. Good luck.' : 'That date has passed. Set your next one above.'}</p>`}<ol class="days">${week.map((d, i) => `<li><h2>${days[i]}</h2><ul>${d.map((u) => `<li>${link(u)}<span>${time(block)}</span></li>`).join('')}<li>${link(0)}<span>${time(apt)}</span></li><li><a href="/csir-net-physics/cards">Formula cards</a><span>${time(rev)}</span></li></ul></li>`).join('')}<li><h2>Sunday</h2><ul><li><a href="/csir-net-physics/mock-test">Mock test</a><span>3 h</span></li><li>Write down why each wrong answer was wrong<span>1 h</span></li></ul></li></ol>`;
}
$('form').addEventListener('input', make);
$('form').addEventListener('submit', (e) => e.preventDefault());
make();
