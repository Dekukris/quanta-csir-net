import './site.js';

const find = document.getElementById('find');
find.parentElement.hidden = false;
const plain = (s) => s.toLowerCase().replace(/[–-]/g, ' ');
const groups = [...document.querySelectorAll('.group')].map((g) => ({ g, title: plain(g.querySelector('h3').textContent), rows: [...g.querySelectorAll('.f')].map((f) => ({ f, text: plain(f.textContent) })) }));
function filter() {
  const words = plain(find.value).split(/\s+/).filter(Boolean);
  for (const { g, title, rows } of groups) { let any = false; for (const { f, text } of rows) { const hit = words.every((w) => text.includes(w) || title.includes(w)); f.hidden = !hit; any ||= hit; } g.hidden = !any; }
  let some = false;
  for (const s of document.querySelectorAll('.sheet > section')) { s.hidden = !s.querySelector('.group:not([hidden])'); some ||= !s.hidden; }
  document.getElementById('none').hidden = some;
}
find.addEventListener('input', filter);
if (find.value) filter();
