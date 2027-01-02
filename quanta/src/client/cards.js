import './site.js';
import { load, save } from './store.js';

const $ = (id) => document.getElementById(id);
const all = [...document.querySelectorAll('#cards > li')];
let queue = [], turned = false;
$('cards').hidden = true;

function deal() {
  const known = load('cards', []), deck = $('deck').value;
  queue = all.filter((c) => (deck === 'all' || c.dataset.unit === deck) && !known.includes(c.dataset.i));
  for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
  show();
}
function show() {
  const card = queue[0];
  turned = false;
  $('card').hidden = !card; $('rate').hidden = true; $('empty').hidden = !!card;
  $('left').textContent = card ? `${queue.length} ${queue.length === 1 ? 'card' : 'cards'} left. Tap the card to turn it.` : '';
  if (card) { $('card').className = card.className; $('card').innerHTML = `<span>${card.children[0].innerHTML}</span>`; }
}
function turn() {
  if (!queue[0]) return;
  turned = !turned;
  $('card').innerHTML = turned ? `<span class="m">${queue[0].children[1].innerHTML}</span>` : `<span>${queue[0].children[0].innerHTML}</span>`;
  $('rate').hidden = !turned;
}
const knew = () => { const card = queue.shift(); save('cards', [...new Set([...load('cards', []), card.dataset.i])]); show(); $('card').focus(); };
const again = () => { queue.push(queue.shift()); show(); $('card').focus(); };
$('card').addEventListener('click', turn);
$('knew').addEventListener('click', knew);
$('again').addEventListener('click', again);
$('deck').addEventListener('change', deal);
$('reset').addEventListener('click', () => { const here = all.filter((c) => $('deck').value === 'all' || c.dataset.unit === $('deck').value).map((c) => c.dataset.i); save('cards', load('cards', []).filter((i) => !here.includes(i))); deal(); });
deal();
