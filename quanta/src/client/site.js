import { load, save } from './store.js';
import { topics } from './topics.js';

const all = (s, from = document) => [...from.querySelectorAll(s)];

// The front page starts where you stopped: the topic you last opened, or the next one you haven't done.
function next(done) {
  const box = document.getElementById('next');
  if (!box) return;
  const last = topics.findIndex((t) => t.id === load('last', '')), from = Math.max(0, last);
  const todo = [...topics.slice(from), ...topics.slice(0, from)].filter((t) => !done.includes(t.id));
  const [now, ...rest] = todo.length ? todo : topics;
  document.getElementById('next-say').textContent = !todo.length ? 'You have done every topic. Go round again from' : last >= 0 && now === topics[last] ? 'Carry on with' : last >= 0 || done.length ? 'Up next' : 'Start here';
  document.getElementById('next-unit').textContent = now.unit;
  const a = document.getElementById('next-topic'); a.textContent = now.name; a.href = now.path; document.getElementById('next-go').href = now.path;
  document.getElementById('next-list').innerHTML = rest.slice(0, 5).map((t) => `<li class="u${t.id.split('.')[0]}"><a href="${t.path}">${t.name}</a><span class="soft">${t.unit}</span><span class="soft has">${t.has}</span></li>`).join('');
}

function paint() {
  const done = load('topics', []);
  for (const a of all('[data-topic]')) { const yes = done.includes(a.dataset.topic); a.classList.toggle('done', yes); if (yes) a.title = 'Done'; else a.removeAttribute('title'); }
  for (const s of all('[data-unit][data-of]')) { const n = done.filter((id) => id.split('.')[0] === s.dataset.unit).length; if (n) s.textContent = `${n} of ${s.dataset.of} topics done`; }
  for (const b of all('progress[data-bar]')) b.value = done.filter((id) => id.split('.')[0] === b.dataset.bar).length;
  next(done);
  for (const b of all('[data-done]')) { const yes = done.includes(b.dataset.done); b.setAttribute('aria-pressed', yes); b.textContent = yes ? 'Done. Undo?' : 'Mark as done'; b.classList.toggle('quiet', yes); }
}
const here = document.querySelector('[data-done]');
if (here) save('last', here.dataset.done);
paint();
addEventListener('pageshow', paint);
for (const b of all('[data-done]')) {
  b.parentElement.hidden = false;
  b.addEventListener('click', () => { const done = load('topics', []), id = b.dataset.done; save('topics', done.includes(id) ? done.filter((x) => x !== id) : [...done, id]); paint(); });
}

// Options become buttons, and the answer opens once one is chosen.
for (const q of all('.q')) {
  const details = q.querySelector('details'), answer = Number(q.dataset.answer), items = all('.options > li', q);
  const show = () => { items[answer].classList.add('right'); for (const b of all('button', q)) b.disabled = true; details.open = true; };
  items.forEach((li, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.append(...li.childNodes);
    li.append(b);
    b.addEventListener('click', () => { if (i !== answer) li.classList.add('wrong'); details.querySelector('p').prepend(i === answer ? 'Right. ' : 'Not this one. The answer is '); show(); });
  });
  details.addEventListener('toggle', () => { if (details.open) show(); });
}

// Search by topic or unit name.
const find = document.getElementById('search'), hits = document.getElementById('hits');
if (find) {
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '');
  const look = () => {
    const words = plain(find.value).split(' ').filter(Boolean);
    const found = words.length ? topics.map((t) => [words.every((w) => plain(t.name).includes(w)) ? 0 : words.every((w) => plain(`${t.name} ${t.unit}`).includes(w)) ? 1 : 2, t]).filter(([n]) => n < 2).sort((a, b) => a[0] - b[0]).slice(0, 7) : [];
    hits.hidden = !words.length;
    hits.innerHTML = found.map(([, t]) => `<li class="u${t.id.split('.')[0]}"><a href="${t.path}">${t.name}<span class="soft">${t.unit}</span></a></li>`).join('') || '<li class="soft">No topic matches that. Try a shorter word.</li>';
  };
  find.parentElement.hidden = false;
  find.addEventListener('input', look);
  find.addEventListener('focus', look);
  find.addEventListener('keydown', (e) => { if (e.key === 'Enter') hits.querySelector('a')?.click(); if (e.key === 'Escape') { find.value = ''; look(); } });
  addEventListener('pointerdown', (e) => { if (!find.parentElement.contains(e.target)) hits.hidden = true; });
  find.parentElement.addEventListener('focusout', (e) => { if (!find.parentElement.contains(e.relatedTarget)) setTimeout(() => { hits.hidden = true; }, 150); });
}
