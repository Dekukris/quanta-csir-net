import { load, save } from './store.js';

const all = (s, from = document) => [...from.querySelectorAll(s)];

function paint() {
  const done = load('topics', []);
  for (const a of all('[data-topic]')) { const yes = done.includes(a.dataset.topic); a.classList.toggle('done', yes); if (yes) a.title = 'Done'; else a.removeAttribute('title'); }
  for (const s of all('[data-unit][data-of]')) { const n = done.filter((id) => id.split('.')[0] === s.dataset.unit).length; if (n) s.textContent = `${n} of ${s.dataset.of} topics done`; }
  for (const b of all('[data-done]')) { const yes = done.includes(b.dataset.done); b.setAttribute('aria-pressed', yes); b.textContent = yes ? 'Done. Undo?' : 'Mark as done'; b.classList.toggle('quiet', yes); }
}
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

// The hydrogen lines on the front page.
for (const line of all('.line')) line.addEventListener('click', () => {
  const { n, nm, ev, colour } = line.dataset;
  for (const l of all('.line')) l.setAttribute('aria-pressed', l === line);
  document.getElementById('jump').innerHTML = `<i>n</i> = ${Number(n)} → 2`;
  document.getElementById('photon').textContent = `An electron falls from level ${n} to level 2 and hydrogen gives out a ${colour} photon: ${nm} nm, ${ev} eV.`;
});
