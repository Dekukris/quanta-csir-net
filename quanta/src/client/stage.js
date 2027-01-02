// Runs the demonstrations and the moving bands on a page: pen, sliders, pause button. They stop when out of view and wait for Play if you prefer less motion.
import { demos } from './demos.js';
import { motions } from './motion.js';
import { load, save } from './store.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

function pen(canvas, fill) {
  const c = canvas.getContext('2d');
  const css = getComputedStyle(canvas), colours = Object.fromEntries(Object.entries({ ink: 'fi', soft: 'fs', line: 'fl', bg: 'f', u: 'fa', v: 'fv' }).map(([k, name]) => [k, css.getPropertyValue(`--${name}`).trim()]));
  const p = { W: 640, H: 330 };
  const col = (k) => colours[k] ?? k;
  const trace = (pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); };
  const stroke = (k, w, dash, alpha = 1) => { c.strokeStyle = col(k); c.lineWidth = w; c.setLineDash(dash ?? []); c.globalAlpha = alpha; c.stroke(); c.globalAlpha = 1; };
  Object.assign(p, {
    fit() {
      const w = canvas.clientWidth || 640, dpr = Math.min(2, devicePixelRatio || 1);
      p.W = Math.max(fill ? 280 : 330, w); p.H = fill ? Math.round(((canvas.parentElement.clientHeight || 300) * p.W) / w) : Math.round(Math.min(380, Math.max(270, p.W * 0.5)));
      const k = w / p.W; canvas.width = Math.round(w * dpr); canvas.height = Math.round(p.H * k * dpr); p.scale = k * dpr; canvas.style.height = `${p.H * k}px`;
    },
    clear() { c.setTransform(p.scale, 0, 0, p.scale, 0, 0); c.clearRect(0, 0, p.W, p.H); c.lineJoin = c.lineCap = 'round'; },
    path(pts, k, w = 2, dash, a) { if (pts.length < 2) return; trace(pts); stroke(k, w, dash, a); },
    line(x1, y1, x2, y2, k, w = 1, dash, a) { trace([[x1, y1], [x2, y2]]); stroke(k, w, dash, a); },
    plot(f, x0, x1, k, w = 2, by = 2, dash, a) { c.beginPath(); let on = false; for (let x = x0; ; x = Math.min(x + by, x1)) { const y = f(x); if (Number.isFinite(y)) { if (on) c.lineTo(x, y); else c.moveTo(x, y); on = true; } else on = false; if (x >= x1) break; } stroke(k, w, dash, a); },
    fill(pts, k, a = 1) { trace(pts); c.closePath(); c.globalAlpha = a; c.fillStyle = col(k); c.fill(); c.globalAlpha = 1; },
    box(x, y, w, h, k, a = 1) { c.globalAlpha = a; c.fillStyle = col(k); c.fillRect(x, y, w, h); c.globalAlpha = 1; },
    dot(x, y, r, k, a = 1) { c.globalAlpha = a; c.fillStyle = col(k); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.globalAlpha = 1; },
    ring(x, y, r, k, w = 2) { c.beginPath(); c.arc(x, y, r, 0, 7); stroke(k, w); },
    oval(x, y, rx, ry, k, w = 2) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); stroke(k, w); },
    glow(x, y, r, k) { c.shadowColor = col(k); c.shadowBlur = r * 3 * p.scale; p.dot(x, y, r, k); c.shadowBlur = 0; },
    arrow(x1, y1, x2, y2, k) { const a = Math.atan2(y2 - y1, x2 - x1), h = 7; p.line(x1, y1, x2, y2, k, 1.8); p.path([[x2 - h * Math.cos(a - 0.5), y2 - h * Math.sin(a - 0.5)], [x2, y2], [x2 - h * Math.cos(a + 0.5), y2 - h * Math.sin(a + 0.5)]], k, 1.8); },
    spring(x1, y1, x2, y2, k) { const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, n = 12; p.path([...Array(n + 1).keys()].map((i) => { const q = i / n, s = i && i < n ? (i % 2 ? 5 : -5) : 0; return [x1 + ux * L * q - uy * s, y1 + uy * L * q + ux * s]; }), k, 1.5); },
    text(s, x, y, k = 'ink', align = 'left', size = 14, a = 1) { c.globalAlpha = a; c.font = `${size > 14 ? '600 ' : ''}${size}px Onest, Stix, sans-serif`; c.textAlign = align; c.fillStyle = col(k); const m = /^(.*)_(.)$/.exec(s); if (!m) { c.fillText(s, x, y); c.globalAlpha = 1; return; } c.textAlign = 'left'; c.fillText(m[1], x - 5, y); c.font = '10px Onest'; c.fillText(m[2], x + 1, y + 4); },
    tag(s) { c.font = '14px Onest, sans-serif'; const w = c.measureText(s).width; p.box(8, p.H - 36, w + 20, 28, 'bg', 0.85); p.text(s, 18, p.H - 17); },
    clip() { c.save(); c.beginPath(); c.rect(0, 0, p.W, p.H); c.clip(); }, unclip() { c.restore(); },
  });
  return p;
}

let quiet = load('quiet', calm.matches);
const stages = [...document.querySelectorAll('[data-demo], [data-motion]')].map((box) => {
  const band = box.dataset.motion, demo = band ? motions[band] : demos[box.dataset.demo], canvas = box.querySelector('canvas'), p = pen(canvas, Boolean(band)), s = {};
  const sliders = [...box.querySelectorAll('input[type=range]')], radios = [...box.querySelectorAll('input[type=radio]')], button = box.querySelector('[data-play]');
  for (const [key, , , , , start] of demo.set ?? []) s[key] = start;
  if (demo.pick) s[demo.pick[0]] = 0;
  Object.assign(s, demo.make?.(s));
  const me = { band, playing: !demo.still && (band ? !quiet : !calm.matches), seen: false, last: 0, owed: 0 };
  const draw = () => { p.clear(); demo.draw(p, s); };
  const advance = (dt) => demo.step?.(s, dt, p);
  const gap = demo.rate ? 1 / demo.rate : 1 / 60;
  me.frame = (now) => {
    const dt = Math.min(0.05, (now - me.last) / 1000 || 0); me.last = now;
    if (!me.playing || !me.seen || demo.still) return;
    me.owed += dt; let n = 0; while (me.owed >= gap && n++ < 4) { advance(gap); me.owed -= gap; } if (n) draw();
  };
  me.warm = () => { if (demo.still) return; for (let i = 0; i < (demo.rate ? 40 : 110); i++) advance(gap); }; // so a paused picture shows something
  me.play = (on) => { me.playing = on; me.owed = 0; if (button) { button.textContent = on ? 'Pause' : 'Play'; } wake(); };
  me.size = () => { p.fit(); draw(); };
  const say = (input) => { const key = input.name.split('-')[1], row = demo.set.find((r) => r[0] === key), v = Number(input.value), t = (demo.show?.[key]?.(v) ?? String(Number(v.toFixed(2))).replace('-', '−')) + (row[6] ? `${row[6] === '°' ? '' : ' '}${row[6]}` : ''); input.nextElementSibling.textContent = t; input.setAttribute('aria-valuetext', t); };
  for (const r of sliders) { say(r); r.addEventListener('input', () => { s[r.name.split('-')[1]] = Number(r.value); say(r); draw(); }); }
  for (const r of radios) r.addEventListener('change', () => { s[demo.pick[0]] = Number(r.value); if ('t' in s) s.t = 0; draw(); });
  button?.addEventListener('click', () => me.play(!me.playing));
  box.querySelector('[data-again]')?.addEventListener('click', () => { Object.assign(s, demo.make(s)); draw(); if (!me.playing) me.play(true); });
  if (demo.hit) canvas.addEventListener('pointerdown', () => { demo.hit(s); if (!me.playing) { me.warm(); draw(); } });
  box.hidden = false;
  p.fit(); if (band || calm.matches) me.warm(); if (button) button.textContent = me.playing ? 'Pause' : 'Play'; draw();
  me.box = box; me.demo = demo; me.state = s;
  return me;
});

let raf = 0;
const moving = () => stages.some((m) => m.playing && m.seen && !m.demo.still);
function loop(now) { raf = 0; for (const m of stages) m.frame(now); wake(); }
function wake() { if (!raf && moving() && !document.hidden) raf = requestAnimationFrame(loop); }
const look = new IntersectionObserver((list) => { for (const e of list) { const m = stages.find((x) => x.box === e.target); m.seen = e.isIntersecting; m.last = performance.now(); } wake(); }, { rootMargin: '40px' });
for (const m of stages) look.observe(m.box);
addEventListener('visibilitychange', () => { for (const m of stages) m.last = performance.now(); wake(); });
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; for (const m of stages) m.size(); } });
// A band takes its height from the text beside it, which settles when the fonts arrive.
const fits = new ResizeObserver((list) => { for (const e of list) stages.find((m) => m.box === e.target).size(); });
for (const m of stages) if (m.band) fits.observe(m.box);
document.fonts?.ready.then(() => { for (const m of stages) if (!m.playing || m.demo.still) m.size(); });
const everything = document.getElementById('all-motion');
if (everything) { const own = stages.filter((m) => !m.band && !m.demo.still), label = () => { everything.textContent = own.some((m) => m.playing) ? 'Pause them all' : 'Play them all'; }; everything.hidden = false; label(); everything.addEventListener('click', () => { const on = !own.some((m) => m.playing); for (const m of own) m.play(on); label(); }); }
// One button stops the moving bands on every page, and the choice is remembered.
const hush = document.getElementById('hush');
if (hush) { const label = () => { hush.textContent = quiet ? 'Play motion' : 'Pause motion'; }; hush.hidden = false; label(); hush.addEventListener('click', () => { quiet = !quiet; save('quiet', quiet); for (const m of stages) if (m.band) m.play(!quiet); label(); }); }
