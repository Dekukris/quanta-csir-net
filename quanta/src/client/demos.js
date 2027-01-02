/** The moving demonstrations. Each one is data and two functions, so the build can read the words and the browser can draw.
 *  set: sliders [key, label, min, max, step, start, unit]. make(s): starting state. step(s, dt): move on. draw(p, s, t): one frame.
 *  p is the pen in stage.js: p.W and p.H are the size, and colours are 'u' (the accent on the unit's field), 'ink', 'soft' and 'line'. */
const { sin, cos, tan, PI, exp, sqrt, abs, min, max, floor, round, hypot, atan2, log, random, tanh, pow } = Math;
const TAU = 2 * PI;
const mod = (a, n) => ((a % n) + n) % n;
const normal = () => sqrt(-2 * log(1 - random())) * cos(TAU * random());
const fix = (x, n = 2) => (abs(x) < 0.5 * 10 ** -n ? 0 : x).toFixed(n).replace('-', '−');

export const demos = {
  fourier: {
    title: 'A square wave from sines', tip: 'Add terms one by one. The corners sharpen, but the overshoot at each jump stays.', still: true,
    set: [['n', 'Number of sines', 1, 40, 1, 3]],
    draw(p, s) {
      const X = (x) => (x / (2 * TAU)) * p.W, Y = (y) => p.H * 0.5 - y * p.H * 0.33;
      p.path([[0, 1], [PI, 1], [PI, -1], [TAU, -1], [TAU, 1], [3 * PI, 1], [3 * PI, -1], [4 * PI, -1]].map(([x, y]) => [X(x), Y(y)]), 'soft', 1.5, [3, 5]);
      for (let k = 1; k <= min(s.n, 5); k++) p.plot((x) => Y((4 / PI / (2 * k - 1)) * sin(((2 * k - 1) * x * 2 * TAU) / p.W)), 0, p.W, 'line', 1.5);
      p.plot((px) => { const x = (px / p.W) * 2 * TAU; let y = 0; for (let k = 0; k < s.n; k++) y += sin((2 * k + 1) * x) / (2 * k + 1); return Y((4 / PI) * y); }, 0, p.W, 'u', 3, 0.5);
    },
  },
  slices: {
    title: 'Area from strips', tip: 'The trapezoid rule on a curve. Double the strips and the error falls by four.', still: true,
    set: [['n', 'Strips', 1, 24, 1, 4]],
    draw(p, s) {
      const f = (x) => 0.35 + 0.5 * sin(2.6 * x) + 0.28 * x, F = (x) => 0.35 * x - (0.5 / 2.6) * cos(2.6 * x) + 0.14 * x * x;
      const m = 26, X = (x) => m + (x / 2) * (p.W - 2 * m), Y = (y) => p.H - 30 - y * (p.H - 90), h = 2 / s.n; let sum = 0;
      for (let i = 0; i < s.n; i++) { const a = i * h, b = a + h; sum += (h * (f(a) + f(b))) / 2; p.fill([[X(a), Y(0)], [X(a), Y(f(a))], [X(b), Y(f(b))], [X(b), Y(0)]], 'u', 0.28); p.path([[X(a), Y(0)], [X(a), Y(f(a))], [X(b), Y(f(b))], [X(b), Y(0)]], 'u', 1.2); }
      p.plot((x) => Y(f(((x - m) / (p.W - 2 * m)) * 2)), m, p.W - m, 'ink', 2.5);
      const exact = F(2) - F(0);
      p.text(`strips ${fix(sum, 5)}`, m, 24, 'u'); p.text(`exact ${fix(exact, 5)}`, m, 44, 'soft'); p.text(`error ${fix(abs(sum - exact), 5)}`, p.W - m, 24, 'ink', 'right');
    },
  },
  rutherford: {
    title: 'Scattering from a nucleus', tip: 'Particles come in at different heights. Those that pass closest turn furthest. Raise the energy and they bend less.',
    set: [['e', 'Energy', 1, 6, 0.1, 2]],
    make: () => ({ shots: [], wait: 0, k: 0 }),
    step(s, dt) {
      if ((s.wait -= dt) < 0) { s.wait = 0.28; const b = [-3, 1, -1, 5, 2, -5, 0.3, -2, 3, 8, -8][s.k++ % 11] * 9; s.shots.push({ x: -330, y: b, vx: sqrt(s.e) * 90, vy: 0, trail: [] }); }
      const n = 12, h = dt / n;
      for (const q of s.shots) { for (let i = 0; i < n; i++) { const r = hypot(q.x, q.y) + 0.5, a = 3.6e5 / r ** 3; q.vx += a * q.x * h; q.vy += a * q.y * h; q.x += q.vx * h; q.y += q.vy * h; } q.trail.push([q.x, q.y]); }
      s.shots = s.shots.filter((q) => abs(q.x) < 430 && abs(q.y) < 260);
    },
    draw(p, s) { const cx = p.W / 2, cy = p.H / 2; for (const q of s.shots) { p.path(q.trail.map(([x, y]) => [cx + x, cy + y]), 'u', 1.4, null, 0.55); p.dot(cx + q.x, cy + q.y, 3.5, 'ink'); } p.glow(cx, cy, 7, 'u'); },
  },
  coriolis: {
    title: 'The same throw, seen twice', tip: 'On the left you stand outside. On the right you turn with the disc, and the straight throw looks curved.',
    set: [['w', 'Turning rate', 0, 2, 0.1, 1]],
    make: () => ({ t: 0 }), step(s, dt) { s.t = (s.t + dt) % 3; },
    draw(p, s) {
      const R = min(p.W * 0.22, p.H * 0.38), y0 = p.H / 2 + 4, k = s.t / 2.4, T = 2.4;
      const at = (q) => [-R + 2 * R * q, 0.12 * R];
      for (const [cx, frame] of [[p.W * 0.25, 0], [p.W * 0.75, 1]]) {
        p.ring(cx, y0, R, 'soft', 1.5);
        for (let i = 0; i < 6; i++) { const a = (i * PI) / 3 + (frame ? 0 : -s.w * s.t); p.line(cx, y0, cx + R * cos(a), y0 + R * sin(a), 'line', 1.5); }
        const a0 = frame ? 0 : -s.w * s.t; p.dot(cx + R * cos(a0), y0 + R * sin(a0), 5, 'soft');
        const pts = []; for (let q = 0; q <= min(k, 1) + 1e-6; q += 0.01) { const [x, y] = at(q), a = frame ? s.w * q * T : 0; pts.push([cx + x * cos(a) - y * sin(a), y0 + x * sin(a) + y * cos(a)]); }
        if (pts.length > 1) p.path(pts, 'u', 2.5); if (pts.length) p.glow(...pts.at(-1), 5, 'u');
        p.text(frame ? 'on the disc' : 'from outside', cx, 22, 'soft', 'center');
      }
    },
  },
  orbit: {
    title: 'An orbit and its equal areas', tip: 'Each coloured wedge takes the same time. Close to the focus the wedge is short, so the planet must move fast.',
    set: [['e', 'Eccentricity', 0, 0.85, 0.01, 0.6]],
    make: () => ({ m: 0 }), step(s, dt) { s.m = mod(s.m + dt * 0.9, TAU); },
    draw(p, s) {
      const a = p.W * 0.42, b = a * sqrt(1 - s.e ** 2), cx = p.W / 2, cy = p.H / 2;
      const k = min(1, (p.H * 0.44) / b), A = a * k, B = b * k, fx = cx + A * s.e;
      const pos = (M) => { let E = M; for (let i = 0; i < 12; i++) E -= (E - s.e * sin(E) - M) / (1 - s.e * cos(E)); return [cx + A * cos(E), cy - B * sin(E)]; };
      for (let w = 0; w < 6; w++) { const pts = [[fx, cy]]; for (let i = 0; i <= 14; i++) pts.push(pos(((w + (i / 14) * 0.5) * TAU) / 6)); p.fill(pts, 'u', w % 2 ? 0.34 : 0.2); }
      p.path([...Array(121).keys()].map((i) => pos((i / 120) * TAU)), 'soft', 1.5);
      const [x, y] = pos(s.m); p.line(fx, cy, x, y, 'ink', 1.2); p.glow(fx, cy, 9, 'u'); p.dot(x, y, 6, 'ink');
    },
  },
  pendulums: {
    title: 'Two pendulums and a spring', tip: 'Start one and the energy crosses to the other and back. The two pure modes never share.',
    pick: ['start', 'Start', ['One pendulum', 'Together', 'Opposite']], set: [['k', 'Spring', 0.05, 1, 0.01, 0.25]],
    make: () => ({ t: 0 }), step(s, dt) { s.t += dt; },
    draw(p, s) {
      const w1 = 2.4, w2 = sqrt(w1 * w1 + 2 * s.k * 4), c1 = s.start === 2 ? 0 : s.start === 1 ? 1 : 0.5, c2 = s.start === 1 ? 0 : s.start === 2 ? 1 : 0.5;
      const at = (t) => { const a = c1 * cos(w1 * t), b = c2 * cos(w2 * t); return [0.36 * (a + b), 0.36 * (a - b)]; };
      const [a, b] = at(s.t), L = p.H * 0.44, y = 18, x1 = p.W * 0.36, x2 = p.W * 0.64;
      p.line(x1 - 60, y, x2 + 60, y, 'soft', 2);
      const P = [[x1 + L * sin(a), y + L * cos(a)], [x2 + L * sin(b), y + L * cos(b)]];
      p.spring(...P[0], ...P[1], 'soft'); p.line(x1, y, ...P[0], 'ink', 1.5); p.line(x2, y, ...P[1], 'ink', 1.5); p.glow(...P[0], 11, 'u'); p.dot(...P[1], 11, 'ink');
      const base = p.H * 0.8; p.line(0, base, p.W, base, 'line', 1);
      p.plot((x) => base - at(s.t - (p.W - x) / 42)[0] * 62, 0, p.W, 'u', 2); p.plot((x) => base - at(s.t - (p.W - x) / 42)[1] * 62, 0, p.W, 'ink', 1.5);
    },
  },
  phase: {
    title: 'The phase portrait of a pendulum', tip: 'Angle runs across and speed runs up. Turn on friction and every path spirals to rest at the bottom.',
    set: [['g', 'Friction', 0, 0.6, 0.02, 0]],
    make: () => ({ pts: [...Array(46)].map((_, i) => ({ x: (random() - 0.5) * 6, v: ((i % 23) / 22 - 0.5) * 5.4, old: [] })) }),
    step(s, dt) { for (const q of s.pts) { for (let i = 0; i < 4; i++) { q.v += (-sin(q.x) - s.g * q.v) * dt / 3; q.x += q.v * dt / 3; } if (abs(q.x) > PI) { q.x = mod(q.x + PI, TAU) - PI; q.old = []; } q.old.push([q.x, q.v]); if (q.old.length > 26) q.old.shift(); if (s.g && abs(q.v) + abs(q.x) < 0.03) { q.x = (random() - 0.5) * 6; q.v = (random() - 0.5) * 5.4; q.old = []; } } },
    draw(p, s) {
      const X = (x) => p.W * (0.5 + x / TAU), Y = (v) => p.H * (0.5 - v / 6.4);
      for (const E of [-0.5, 0.2, 1, 1.8, 3]) for (const k of [1, -1]) { const edge = E < 1 ? Math.acos(-E) : PI, pts = [...Array(121).keys()].map((i) => { const x = edge * sin((i / 120 - 0.5) * PI); return [X(x), Y(k * sqrt(max(0, 2 * (E + cos(x)))))]; }); p.path(pts, E === 1 ? 'soft' : 'line', E === 1 ? 1.6 : 1.2, E === 1 ? [4, 4] : null); }
      for (const q of s.pts) { p.path(q.old.map(([x, v]) => [X(x), Y(v)]), 'u', 1.6, null, 0.7); p.dot(X(q.x), Y(q.v), 2.6, 'ink'); }
      p.text('over the top', 12, 22, 'soft'); p.text('swinging', p.W / 2, p.H / 2 + 5, 'soft', 'center');
    },
  },
  spacetime: {
    title: 'Two sets of axes for one world', tip: 'Time runs up and space runs across. Move the slider: the other observer’s axes close in on the line of light, and events that were simultaneous no longer are.', still: true,
    set: [['b', 'Speed, v/c', -0.9, 0.9, 0.01, 0.5]],
    draw(p, s) {
      const cx = p.W / 2, cy = p.H - 34, u = min(p.W / 7.4, p.H / 4.6), g = 1 / sqrt(1 - s.b ** 2);
      const P = (x, t) => [cx + x * u, cy - t * u], Q = (x, t) => P(g * (x + s.b * t), g * (t + s.b * x));
      p.clip();
      for (let i = -6; i <= 6; i++) { p.line(...Q(i, -6), ...Q(i, 6), 'u', 1, null, 0.32); p.line(...Q(-6, i), ...Q(6, i), 'u', 1, null, 0.32); }
      p.line(...P(0, -1), ...P(0, 5), 'soft', 1.4); p.line(...P(-5, 0), ...P(5, 0), 'soft', 1.4);
      p.line(...P(-5, 5), ...P(1, -1), 'ink', 1.2, [4, 5]); p.line(...P(-1, -1), ...P(5, 5), 'ink', 1.2, [4, 5]);
      p.line(...Q(0, -1), ...Q(0, 6), 'u', 3); p.line(...Q(-6, 0), ...Q(6, 0), 'u', 3);
      const [A, B] = [P(-1.5, 2), P(1.5, 2)]; p.line(...A, ...B, 'line', 1.5, [2, 4]); p.dot(...A, 6, 'ink'); p.dot(...B, 6, 'ink');
      p.text(`Δt = 0, Δt′ = ${fix(-g * s.b * 3)}`, cx + 10, 20, 'ink'); p.unclip();
    },
  },
  exb: {
    title: 'Drift in crossed fields', tip: 'B points out of the screen and E points up. Both charges drift the same way, although they circle in opposite senses.',
    set: [['e', 'Electric field', 0, 1, 0.02, 0.4]],
    make: () => ({ t: 0 }), step(s, dt, p) { s.t += dt; if (s.t > 18 || 60 + s.e * 70 * s.t > p.W - 40) s.t = 0; },
    draw(p, s) {
      for (let x = 24; x < p.W; x += 48) for (let y = 24; y < p.H; y += 48) p.dot(x, y, 1.6, 'line');
      const one = (q, m, y0, r, c) => { const w = (-q * 2.6) / m, v = s.e * 70, pt = (t) => [60 + v * t + r * sin(w * t), y0 + r * cos(w * t)]; const pts = []; for (let t = max(0, s.t - 9); t <= s.t; t += 0.02) pts.push(pt(t)); p.path(pts, c, 2); p.glow(...pt(s.t), 6, c); p.text(q > 0 ? '+' : '−', pt(s.t)[0] + 11, pt(s.t)[1] - 9, c); };
      one(1, 2.4, p.H * 0.3, 42, 'u'); one(-1, 1, p.H * 0.74, 20, 'ink');
      p.arrow(p.W - 26, 62, p.W - 26, 22, 'soft'); p.text('E', p.W - 44, 46, 'soft'); p.arrow(p.W / 2 - 30, p.H - 16, p.W / 2 + 30, p.H - 16, 'soft'); p.text('drift', p.W / 2 + 38, p.H - 11, 'soft');
    },
  },
  magnet: {
    title: 'A magnet through a coil', tip: 'The flux makes one smooth bump. The voltage is its slope, so it goes one way and then the other.',
    set: [['v', 'Speed', 0.4, 2, 0.05, 1]],
    make: () => ({ x: -3.2 }), step(s, dt) { s.x += dt * s.v * 1.5; if (s.x > 3.6) s.x = -3.2; },
    draw(p, s) {
      const cx = p.W / 2, sc = p.W / 7.4, y = p.H * 0.3, flux = (x) => pow(1 + x * x * 1.6, -1.5), emf = (x) => 4.8 * x * pow(1 + x * x * 1.6, -2.5) * s.v;
      for (let i = -3; i <= 3; i++) p.oval(cx + i * 9, y, 11, 46, abs(emf(s.x)) > 0.25 ? 'u' : 'soft', 2.2);
      const x = cx + s.x * sc; p.box(x - 36, y - 13, 36, 26, 'u'); p.box(x, y - 13, 36, 26, 'ink'); p.text('S', x - 18, y + 5, 'bg', 'center'); p.text('N', x + 18, y + 5, 'bg', 'center');
      const base = p.H * 0.8; p.line(0, base, p.W, base, 'line', 1);
      p.plot((q) => base - 52 * flux((q - cx) / sc), 0, min(p.W, max(1, x)), 'soft', 2); p.plot((q) => base - 32 * emf((q - cx) / sc), 0, min(p.W, max(1, x)), 'u', 2.6);
      p.text('flux', 12, base - 40, 'soft'); p.text('voltage', 12, base - 58, 'u');
    },
  },
  emwave: {
    title: 'An electromagnetic wave', tip: 'The electric field (colour) and the magnetic field (white) rise and fall together, at right angles to each other and to the direction of travel.',
    set: [['l', 'Wavelength', 0.5, 2, 0.05, 1]],
    make: () => ({ t: 0 }), step(s, dt) { s.t += dt; },
    draw(p, s) {
      const k = TAU / (190 * s.l), y = p.H / 2, A = p.H * 0.36, f = (x) => sin(k * x - s.t * 2.6 / s.l);
      const E = (x) => [x, y - A * f(x)], B = (x) => [x - 0.42 * A * f(x), y + 0.42 * A * f(x)];
      for (let x = 24; x < p.W - 24; x += 13) { p.line(x, y, ...B(x), 'ink', 1, null, 0.35); p.line(x, y, ...E(x), 'u', 1.2, null, 0.55); }
      const curve = (g) => [...Array(200).keys()].map((i) => g(24 + (i / 199) * (p.W - 48)));
      p.path(curve(B), 'ink', 2); p.path(curve(E), 'u', 2.8); p.arrow(12, y, p.W - 8, y, 'soft'); p.text('E', 28, 26, 'u'); p.text('B', 50, 26, 'ink');
    },
  },
  slits: {
    title: 'Light through slits', tip: 'Change the number of slits and their spacing. More slits give sharper lines in the same places.', still: true,
    set: [['n', 'Slits', 1, 8, 1, 2], ['d', 'Spacing, in slit widths', 2, 8, 1, 4]],
    draw(p, s) {
      const I = (x) => { const b = ((x - p.W / 2) / p.W) * 3.2 * PI, g = b * s.d, e = abs(b) < 1e-6 ? 1 : (sin(b) / b) ** 2, m = s.n === 1 ? 1 : abs(sin(g)) < 1e-6 ? 1 : (sin(s.n * g) / (s.n * sin(g))) ** 2; return [e, e * m]; };
      for (let x = 0; x < p.W; x += 1) p.line(x + 0.5, 14, x + 0.5, 92, 'u', 1.2, null, min(1, pow(I(x)[1], 0.6)));
      p.plot((x) => p.H - 24 - I(x)[0] * (p.H - 140), 0, p.W, 'soft', 1.3, 1, [3, 5]); p.plot((x) => p.H - 24 - I(x)[1] * (p.H - 140), 0, p.W, 'u', 2.4, 0.5);
      p.line(0, p.H - 24, p.W, p.H - 24, 'line', 1);
    },
  },
  line: {
    title: 'Echoes on a cable', tip: 'A wave runs into a load. At the cable’s own 50 Ω nothing comes back. Anything else makes a standing wave.',
    set: [['r', 'Load', 0, 300, 5, 150, 'Ω']],
    make: () => ({ t: 0 }), step(s, dt) { s.t += dt; },
    draw(p, s) {
      const G = (s.r - 50) / (s.r + 50), x1 = p.W - 46, y = p.H * 0.52, A = p.H * 0.19, k = TAU / 150;
      const V = (x) => cos(k * (x1 - x) + s.t * 3) + G * cos(k * (x1 - x) - s.t * 3);
      const env = (x) => sqrt(1 + G * G + 2 * G * cos(2 * k * (x1 - x)));
      for (const q of [1, -1]) p.plot((x) => y - q * A * env(x), 10, x1, 'soft', 1.3, 1, [3, 5]); p.line(10, y, x1, y, 'line', 1);
      p.plot((x) => y - A * V(x), 10, x1, 'u', 2.8); p.box(x1, y - 30, 20, 60, 'ink');
      p.text(`reflected voltage ${fix(G * 100, 0)}%`, 12, 24, 'ink'); p.text(s.r === 50 ? 'matched' : `VSWR ${abs(G) > 0.999 ? '∞' : fix((1 + abs(G)) / (1 - abs(G)), 1)}`, x1, 24, 'soft', 'right');
    },
  },
  slosh: {
    title: 'A state that moves', tip: 'Mix two energy states of a box. Each alone stands still. Together the probability swings from side to side.',
    set: [['w', 'Share of the second state', 0, 1, 0.05, 0.5], ['m', 'Second state, n', 2, 5, 1, 2]],
    make: () => ({ t: 0 }), step(s, dt) { s.t += dt; },
    draw(p, s) {
      const m = 30, L = p.W - 2 * m, y = p.H - 34, a = sqrt(1 - s.w), b = sqrt(s.w), n = s.m, w = (n * n - 1) * 0.55;
      const P = (x) => { const u = (x - m) / L, f = sin(PI * u), g = sin(n * PI * u); return a * a * f * f + b * b * g * g + 2 * a * b * f * g * cos(w * s.t); };
      const pts = [[m, y]]; for (let i = 0; i <= 240; i++) { const x = m + (i / 240) * L; pts.push([x, y - P(x) * (p.H - 80) * 0.5]); } pts.push([m + L, y]); p.fill(pts, 'u', 0.3); p.path(pts, 'u', 2.6);
      p.line(m, 20, m, y, 'soft', 3); p.line(m + L, 20, m + L, y, 'soft', 3); p.line(m, y, m + L, y, 'soft', 1.5);
      let c = 0, N = 0; for (let i = 1; i < 120; i++) { const x = m + (i / 120) * L, q = P(x); c += x * q; N += q; } p.line(c / N, y, c / N, y + 12, 'ink', 3); p.text('⟨x⟩', c / N, y + 28, 'ink', 'center');
    },
  },
  tunnel: {
    title: 'A packet meets a barrier', tip: 'Solved step by step from the Schrödinger equation. Part goes through even when the barrier is higher than the energy.',
    set: [['v', 'Barrier height, V/E', 0, 2.5, 0.05, 1.2], ['a', 'Width', 1, 10, 1, 4]],
    reset: true,
    make(s) { const N = 560, re = new Float64Array(N), im = new Float64Array(N), k = 0.55; let sum = 0; for (let i = 0; i < N; i++) { const g = exp(-(((i - 150) / 34) ** 2) / 2); re[i] = g * cos(k * i); im[i] = g * sin(k * i); sum += g * g; } return { N, re, im, sum, k, t: 0, V: null }; },
    step(s) {
      const { N, re, im, k } = s, E = 1 - cos(k), V0 = s.v * E, x0 = 290, h = 0.45; // staggered (Visscher) steps keep the total fixed
      for (let q = 0; q < 9; q++) {
        for (let i = 1; i < N - 1; i++) re[i] += h * (im[i] - (im[i + 1] + im[i - 1]) / 2 + (i >= x0 && i < x0 + s.a ? V0 : 0) * im[i]);
        for (let i = 1; i < N - 1; i++) im[i] -= h * (re[i] - (re[i + 1] + re[i - 1]) / 2 + (i >= x0 && i < x0 + s.a ? V0 : 0) * re[i]);
      }
      s.t++; if (s.t > 125) Object.assign(s, demos.tunnel.make(s));
    },
    draw(p, s) {
      const X = (i) => ((i - 20) / (s.N - 40)) * p.W, y = p.H - 40, A = p.H * 0.62; let T = 0;
      p.box(X(290), y - 42 * s.v * 1.6, max(3, X(290 + s.a) - X(290)), 42 * s.v * 1.6, 'soft', 0.75); p.line(0, y - 42 * 1.6, p.W, y - 42 * 1.6, 'line', 1.2, [3, 5]); p.text('E', p.W - 18, y - 74, 'soft');
      const pts = []; for (let i = 20; i < s.N - 20; i++) { const q = s.re[i] ** 2 + s.im[i] ** 2; pts.push([X(i), y - q * A * 0.46]); if (i >= 290 + s.a) T += q; } p.fill([[0, y], ...pts, [p.W, y]], 'u', 0.3); p.path(pts, 'u', 2.4);
      p.line(0, y, p.W, y, 'soft', 1); p.text(`through: ${fix((T / s.sum) * 100, 1)}%`, p.W - 12, 24, 'ink', 'right');
    },
  },
  rabi: {
    title: 'An atom driven by light', tip: 'On resonance the atom goes fully up and down. Off resonance it goes faster and never gets all the way.',
    set: [['d', 'Detuning, Δ/Ω', -3, 3, 0.1, 0]],
    make: () => ({ t: 0 }), step(s, dt) { s.t = (s.t + dt) % 16; },
    draw(p, s) {
      const W = sqrt(1 + s.d ** 2) * 1.25, P = (t) => sin((W * t) / 2) ** 2 / (1 + s.d ** 2), q = P(s.t), x0 = 118, y0 = p.H - 34, H = p.H - 84, X = (t) => x0 + (t / 16) * (p.W - x0 - 14);
      p.line(20, 56, 84, 56, 'soft', 3); p.line(20, y0, 84, y0, 'soft', 3); p.glow(52, 56, 3 + 11 * sqrt(q), 'u'); p.dot(52, y0, 3 + 11 * sqrt(1 - q), 'ink');
      p.line(x0, 50, x0 + 0, y0, 'line', 1); p.line(x0, y0, p.W - 14, y0, 'line', 1); p.line(x0, y0 - H, p.W - 14, y0 - H, 'line', 1, [3, 5]);
      p.plot((x) => y0 - H * P(((x - x0) / (p.W - x0 - 14)) * 16), x0, X(s.t) + 0.1, 'u', 2.8); p.dot(X(s.t), y0 - H * q, 5, 'ink');
      p.text('chance of being up', x0, 26, 'soft'); p.text(`${fix(q * 100, 0)}%`, p.W - 14, 26, 'ink', 'right');
    },
  },
  carnot: {
    title: 'The Carnot cycle', tip: 'Two steps at fixed temperature and two with no heat flow. The area inside the loop is the work.',
    set: [['r', 'Cold over hot, T₂/T₁', 0.45, 0.9, 0.01, 0.65]],
    make: () => ({ t: 0 }), step(s, dt) { s.t = (s.t + dt * 0.7) % 4; },
    draw(p, s) {
      const g = 5 / 3, c = pow(1 / s.r, 1 / (g - 1)), V = [1, 2.6, 2.6 * c, c], Th = 1, Tc = s.r, vmax = V[2] * 1.06, x0 = 150, y0 = p.H - 32;
      const Xv = (v) => x0 + (v / vmax) * (p.W - x0 - 16), Yp = (q) => y0 - q * (p.H - 74);
      const at = (t) => { const i = floor(t), f = t - i, a = V[i], b = V[(i + 1) % 4], v = a * pow(b / a, f); const T = i === 0 ? Th : i === 2 ? Tc : i === 1 ? Th * pow(a / v, g - 1) : Tc * pow(a / v, g - 1); return [v, T / v, T, i]; };
      const pts = [...Array(201).keys()].map((i) => { const [v, q] = at((i / 200) * 3.99999); return [Xv(v), Yp(q)]; });
      p.fill(pts, 'u', 0.2); p.path([...pts, pts[0]], 'u', 2.6); p.line(x0, 16, x0, y0, 'soft', 1.2); p.line(x0, y0, p.W - 10, y0, 'soft', 1.2); p.text('P', x0 + 8, 26, 'soft'); p.text('V', p.W - 14, y0 + 20, 'soft', 'right');
      const [v, q, T, i] = at(s.t), h = 18 + (v / vmax) * (p.H - 150); p.glow(Xv(v), Yp(q), 6, 'ink');
      const by = p.H - 58; p.path([[34, 40], [34, by], [106, by], [106, 40]], 'soft', 2.5); p.box(36, by - h, 68, h - 2, 'u', 0.15 + 0.65 * max(0, (T - 0.25) / 0.75)); p.box(36, by - h - 9, 68, 9, 'ink'); if (i % 2 === 0) for (let k = 0; k < 3; k++) { const x = 50 + 20 * k; i ? p.arrow(x, by + 6, x, by + 26, 'soft') : p.arrow(x, by + 26, x, by + 6, 'u'); }
      p.text(['heat in at T₁', 'no heat flow', 'heat out at T₂', 'no heat flow'][i], 70, p.H - 12, 'ink', 'center'); p.text(`efficiency ${fix((1 - s.r) * 100, 0)}%`, p.W - 14, 26, 'ink', 'right');
    },
  },
  gas: {
    title: 'How molecules share their speed', tip: 'All the discs start at the same speed. Collisions alone turn that into the Maxwell curve, here in two dimensions.',
    set: [['n', 'Molecules', 60, 240, 20, 160]], reset: true,
    make: (s) => ({ q: [...Array(s.n)].map(() => { const a = random() * TAU; return { x: random(), y: random(), vx: cos(a), vy: sin(a) }; }), hist: new Array(18).fill(0), c: 0 }),
    step(s, dt, p) {
      if (!s.q || s.q.length !== s.n) Object.assign(s, demos.gas.make(s));
      const W = p.W * 0.5 - 14, H = p.H - 28, r = 4.2, q = s.q;
      for (const a of q) { a.x += (a.vx * 95 * dt) / W; a.y += (a.vy * 95 * dt) / H; if (a.x < 0) { a.x = 0; a.vx = abs(a.vx); } if (a.x > 1) { a.x = 1; a.vx = -abs(a.vx); } if (a.y < 0) { a.y = 0; a.vy = abs(a.vy); } if (a.y > 1) { a.y = 1; a.vy = -abs(a.vy); } }
      for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) { const a = q[i], b = q[j], dx = (b.x - a.x) * W, dy = (b.y - a.y) * H, d = dx * dx + dy * dy; if (d < 4 * r * r && d > 0) { const u = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / d; if (u > 0) { a.vx -= u * dx; a.vy -= u * dy; b.vx += u * dx; b.vy += u * dy; } } }
      const now = new Array(18).fill(0); for (const a of q) now[min(17, floor(hypot(a.vx, a.vy) / 0.17))]++; s.hist = s.hist.map((h, i) => h * 0.975 + (now[i] / q.length) * 0.025); s.c = s.c * 0.975 + 0.025;
    },
    draw(p, s) {
      const W = p.W * 0.5 - 14, H = p.H - 28; p.path([[10, 10], [18 + W, 10], [18 + W, 18 + H], [10, 18 + H], [10, 10]], 'soft', 1.5);
      for (const a of s.q) { const v = hypot(a.vx, a.vy); p.dot(14 + a.x * W, 14 + a.y * H, 4.2, v > 1.25 ? 'u' : v < 0.6 ? 'soft' : 'ink'); }
      const x0 = W + 40, w = (p.W - x0 - 12) / 18, y = p.H - 30, k = (p.H - 80) / 0.17; s.hist.forEach((h, i) => p.box(x0 + i * w + 1, y - min(1, h / (s.c || 1) / 0.17) * (p.H - 80), w - 2, min(1, h / (s.c || 1) / 0.17) * (p.H - 80), 'u', 0.75));
      p.plot((x) => { const v = ((x - x0) / w) * 0.17; return y - 2 * v * exp(-v * v) * 0.17 * k; }, x0, p.W - 12, 'ink', 2); p.line(x0, y, p.W - 12, y, 'soft', 1); p.text('speed', p.W - 12, y + 20, 'soft', 'right');
    },
  },
  occupation: {
    title: 'How many in each state?', tip: 'The same temperature, three rules of counting. Far above μ they all agree.', still: true,
    set: [['t', 'Temperature, kT', 0.05, 1.5, 0.05, 0.4]],
    draw(p, s) {
      const x0 = 30, y0 = p.H - 34, X = (e) => x0 + ((e + 2) / 5) * (p.W - x0 - 12), Y = (n) => y0 - (n / 2.5) * (y0 - 16), e = (x) => ((x - x0) / (p.W - x0 - 12)) * 5 - 2;
      p.line(x0, y0, p.W - 12, y0, 'soft', 1.2); p.line(X(0), 12, X(0), y0, 'line', 1.2, [3, 5]); p.line(x0, Y(1), p.W - 12, Y(1), 'line', 1, [3, 5]); p.text('1', x0 - 14, Y(1) + 5, 'soft'); p.text('μ', X(0), y0 + 22, 'soft', 'center'); p.text('energy', p.W - 12, y0 + 22, 'soft', 'right');
      const lim = (f) => (x) => { const v = f(e(x)); return v < 0 || v > 2.6 ? NaN : Y(v); };
      p.plot(lim((q) => exp(-q / s.t)), x0, p.W - 12, 'soft', 2, 1, [6, 5]); p.plot(lim((q) => (q > 0 ? 1 / (exp(q / s.t) - 1) : -1)), x0, p.W - 12, 'ink', 2.4, 0.5); p.plot(lim((q) => 1 / (exp(q / s.t) + 1)), x0, p.W - 12, 'u', 3);
      p.text('bosons', p.W - 12, 26, 'ink', 'right'); p.text('classical', p.W - 12, 46, 'soft', 'right'); p.text('fermions', p.W - 12, 66, 'u', 'right');
    },
  },
  ising: {
    title: 'The Ising magnet', tip: 'Each square points up or down and likes to match its neighbours. Cross kT = 2.27 J and watch the patches.',
    set: [['t', 'Temperature, kT/J', 1, 4, 0.01, 2.27]], rate: 30,
    make: () => { const n = 96, h = 46; return { n, h, a: Int8Array.from({ length: n * h }, () => (random() < 0.5 ? 1 : -1)) }; },
    step(s) { const { n, h, a } = s, e4 = exp(-4 / s.t), e8 = exp(-8 / s.t); for (let q = 0; q < n * h * 2; q++) { const x = floor(random() * n), y = floor(random() * h), i = y * n + x, d = a[i] * (a[y * n + ((x + 1) % n)] + a[y * n + ((x + n - 1) % n)] + a[((y + 1) % h) * n + x] + a[((y + h - 1) % h) * n + x]); if (d <= 0 || random() < (d === 2 ? e4 : e8)) a[i] = -a[i]; } },
    draw(p, s) { const w = p.W / s.n, q = p.H / s.h; let m = 0; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.n; x++) { const v = s.a[y * s.n + x]; m += v; if (v > 0) { let e = x; while (e + 1 < s.n && s.a[y * s.n + e + 1] > 0) { e++; m++; } const top = round(y * q * p.scale) / p.scale, left = round(x * w * p.scale) / p.scale; p.box(left, top, round((e + 1) * w * p.scale) / p.scale - left, round((y + 1) * q * p.scale) / p.scale - top, 'u'); x = e; } } p.tag(`magnetisation ${fix(abs(m) / (s.n * s.h))}`); },
  },
  walkers: {
    title: 'A crowd of random walkers', tip: 'All start in the middle and step left or right by chance. Their spread grows as the square root of time.',
    set: [['p', 'Chance of a step right', 0.35, 0.65, 0.01, 0.5]], reset: true, rate: 20,
    make: () => ({ x: new Array(700).fill(0), y: [...Array(700)].map(() => random()), n: 0 }),
    step(s) { if (s.n >= 300) Object.assign(s, demos.walkers.make()); for (let i = 0; i < 700; i++) s.x[i] += random() < s.p ? 1 : -1; s.n++; },
    draw(p, s) {
      const c = p.W / 2, k = p.W / 130, y0 = p.H - 26, H = p.H * 0.44; s.x.forEach((x, i) => p.dot(c + x * k, 14 + s.y[i] * p.H * 0.34, 1.9, 'u', 0.7));
      const b = new Map(); for (const x of s.x) { const q = floor(x / 4); b.set(q, (b.get(q) ?? 0) + 1); } const top = max(...b.values()); for (const [q, n] of b) p.box(c + q * 4 * k + 1, y0 - (n / top) * H, 4 * k - 2, (n / top) * H, 'u', 0.6);
      const mean = s.x.reduce((a, x) => a + x, 0) / 700, sd = sqrt(s.x.reduce((a, x) => a + (x - mean) ** 2, 0) / 700); p.line(0, y0, p.W, y0, 'soft', 1); p.text(`${s.n} steps`, 12, p.H - 7, 'soft'); p.text(`spread ${fix(sd, 1)}, √N = ${fix(sqrt(s.n), 1)}`, p.W - 12, p.H - 7, 'ink', 'right');
    },
  },
  junction: {
    title: 'A p–n junction under voltage', tip: 'Slide to forward bias. The empty layer shrinks, the barrier drops and carriers pour across.',
    set: [['v', 'Voltage', -2, 0.65, 0.05, 0, 'V']],
    make: () => ({ q: [...Array(54)].map((_, i) => ({ n: i % 2, x: (i % 2) * 0.5 + random() * 0.5, y: random(), a: random() * TAU })) }),
    step(s, dt) { const go = s.v > 0.35 ? (s.v - 0.35) * 1.3 : 0; for (const c of s.q) { c.a += (random() - 0.5) * 3 * dt * 4; c.x += (cos(c.a) * 0.045 + (c.n ? -go : go)) * dt; c.y = mod(c.y + sin(c.a) * 0.09 * dt, 1); const w = 0.07 * sqrt(max(0.05, 0.75 - s.v) / 0.75); if (go) { if (c.x > 1) c.x = 0; if (c.x < 0) c.x = 1; } else if (c.n) { if (c.x < 0.5 + w) { c.x = 0.5 + w; c.a = 0; } if (c.x > 1) { c.x = 1; c.a = PI; } } else { if (c.x > 0.5 - w) { c.x = 0.5 - w; c.a = PI; } if (c.x < 0) { c.x = 0; c.a = 0; } } } },
    draw(p, s) {
      const h = p.H * 0.46, m = 14, W = p.W - 2 * m, w = 0.07 * sqrt(max(0.05, 0.75 - s.v) / 0.75) * W, c = p.W / 2;
      p.box(m, m, W / 2, h, 'u', 0.16); p.box(c, m, W / 2, h, 'ink', 0.1); p.box(c - w, m, 2 * w, h, 'bg');
      for (let y = m + 16; y < m + h - 6; y += 26) { p.text('−', c - w / 2, y + 6, 'soft', 'center'); p.text('+', c + w / 2, y + 6, 'soft', 'center'); }
      for (const q of s.q) { const x = m + 6 + q.x * (W - 12), y = m + 8 + q.y * (h - 16); q.n ? p.dot(x, y, 4, 'ink') : p.ring(x, y, 4, 'u', 2); }
      const y = p.H - 24, H = (0.75 - s.v) * (p.H * 0.3 / 2.75) + 4, E = (x) => { const u = (x - c) / w; return u < -1 ? 1 : u > 1 ? 0 : u < 0 ? 1 - (u + 1) ** 2 / 2 : (1 - u) ** 2 / 2; }; p.plot((x) => y - 12 - H * E(x), m, p.W - m, 'u', 2.6);
      p.text('p side: holes', m, y + 16, 'soft'); p.text('n side: electrons', p.W - m, y + 16, 'soft', 'right'); p.text('energy of an electron', p.W - m, m + h + 24, 'soft', 'right');
    },
  },
  sampler: {
    title: 'From a smooth signal to numbers', tip: 'Few bits give tall steps. Few samples let a fast wave pass for a slow one (dashed).', still: true,
    set: [['b', 'Bits', 1, 6, 1, 3], ['f', 'Samples for 5 cycles', 4, 40, 1, 24]],
    draw(p, s) {
      const y = p.H / 2, A = p.H * 0.38, L = 2 ** s.b, f = (x) => sin((x / p.W) * 5 * TAU + 0.5), q = (v) => (min(L - 1, floor(((v + 1) / 2) * L)) + 0.5) / L * 2 - 1;
      for (let i = 0; i <= L && L <= 16; i++) p.line(0, y - A + (2 * A * i) / L, p.W, y - A + (2 * A * i) / L, 'line', 1);
      p.plot((x) => y - A * f(x), 0, p.W, 'soft', 1.5); const pts = []; for (let i = 0; i < s.f; i++) { const x = ((i + 0.5) / s.f) * p.W, v = y - A * q(f(x)); pts.push([(i / s.f) * p.W, v], [((i + 1) / s.f) * p.W, v]); } p.path(pts, 'u', 2.6);
      if (s.f < 10) { const k = s.f - 5; p.plot((x) => { const u = x / p.W - 0.5 / s.f; return y - A * sin(0.5 + (5 * TAU * 0.5) / s.f - k * TAU * u); }, 0, p.W, 'ink', 1.6, 1, [5, 5]); }
      for (let i = 0; i < s.f; i++) { const x = ((i + 0.5) / s.f) * p.W; p.dot(x, y - A * f(x), 3.4, 'ink'); } p.tag(s.f <= 10 ? 'too few samples' : `${L} levels`);
    },
  },
  filter: {
    title: 'A low-pass filter', tip: 'White goes in, colour comes out. Raise the frequency and the output shrinks and falls behind.',
    set: [['f', 'Frequency, f/f_c (log scale)', -1, 1.5, 0.05, 0]], show: { f: (v) => fix(10 ** v, v < 0 ? 2 : 1) },
    make: () => ({ t: 0 }), step(s, dt) { s.t += dt; },
    draw(p, s) {
      const r = 10 ** s.f, g = 1 / sqrt(1 + r * r), ph = Math.atan(r), y = p.H * 0.3, A = p.H * 0.22, k = TAU / (230 - 60 * s.f);
      p.line(0, y, p.W, y, 'line', 1); p.plot((x) => y - A * sin(k * x - 2 * s.t), 0, p.W, 'ink', 1.8); p.plot((x) => y - A * g * sin(k * x - 2 * s.t + ph), 0, p.W, 'u', 3);
      const y0 = p.H - 26, H = p.H * 0.32, X = (q) => 14 + ((q + 1) / 2.5) * (p.W - 28), G = (q) => 20 * log(1 / sqrt(1 + 100 ** q)) / Math.LN10; p.line(14, y0, p.W - 14, y0, 'soft', 1); p.plot((x) => y0 - H * (1 + G(((x - 14) / (p.W - 28)) * 2.5 - 1) / 32), 14, p.W - 14, 'soft', 2); p.glow(X(s.f), y0 - H * (1 + G(s.f) / 32), 6, 'u'); p.line(X(0), y0, X(0), y0 - H, 'line', 1, [3, 4]); p.text('f_c', X(0), y0 + 18, 'soft', 'center');
      p.text(`gain ${fix(g)} (${fix(G(s.f), 1)} dB)`, p.W - 14, y0 - H + 4, 'ink', 'right'); p.text(`lag ${fix((ph * 180) / PI, 0)}°`, p.W - 14, y0 - H + 24, 'soft', 'right');
    },
  },
  averaging: {
    title: 'Digging a signal out of noise', tip: 'The same small peak, hidden in fresh noise each time. Average more sweeps and it comes up as √N.',
    set: [['m', 'Average up to', 1, 400, 1, 200, 'sweeps']], reset: true, rate: 24,
    make: () => ({ a: new Float64Array(200), n: 0, last: new Float64Array(200) }),
    step(s) { if (s.n >= s.m) { if (s.n > s.m) Object.assign(s, demos.averaging.make()); return; } for (let i = 0; i < 200; i++) { s.last[i] = 0.55 * exp(-(((i - 120) / 9) ** 2)) + 0.35 * exp(-(((i - 62) / 7) ** 2)) + normal() * 1.1; s.a[i] += s.last[i]; } s.n++; },
    draw(p, s) { const X = (i) => (i / 199) * p.W, a = p.H * 0.27, b = p.H * 0.82; p.path([...s.last].map((v, i) => [X(i), a - v * 22]), 'soft', 1); p.path([...s.a].map((v, i) => [X(i), b - (v / (s.n || 1)) * 110]), 'u', 2.4); p.text('one sweep', 12, 22, 'soft'); p.text(`average of ${s.n}`, 12, p.H * 0.55, 'ink'); p.text(`noise down ${fix(sqrt(s.n || 1), 1)}×`, p.W - 12, p.H * 0.55, 'ink', 'right'); },
  },
  zeeman: {
    title: 'A level splits in a field', tip: 'Like cadmium’s red line, where the spins cancel: one line becomes three. The jump with no change of m stays where it was.', still: true,
    set: [['b', 'Magnetic field', 0, 1, 0.02, 0.6]],
    draw(p, s) {
      const x0 = p.W * 0.1, x1 = p.W * 0.3, x2 = p.W * 0.72, yu = p.H * 0.24, yl = p.H * 0.66, d = 26 * s.b, lev = (y, n) => { p.line(x0, y, x1 - 30, y, 'soft', 2); for (let m = -n; m <= n; m++) { p.line(x1 - 30, y, x1, y - m * d, 'line', 1.2); p.line(x1, y - m * d, x2, y - m * d, 'ink', 2); if (d > 9) p.text(`m = ${m > 0 ? '+' : ''}${String(m).replace('-', '−')}`, x2 + 10, y - m * d + 5, 'soft'); } };
      lev(yu, 2); lev(yl, 1); let i = 0; for (const dm of [-1, 0, 1]) for (let m = -1; m <= 1; m++) { const x = x1 + 26 + (i++ * (x2 - x1 - 44)) / 8; p.arrow(x, yu - (m + dm) * d, x, yl - m * d, dm ? 'u' : 'ink'); }
      const y = p.H - 22; for (const dm of [-1, 0, 1]) p.line(p.W / 2 + dm * d * 2.4, y - 26, p.W / 2 + dm * d * 2.4, y, dm ? 'u' : 'ink', 4); p.line(p.W * 0.2, y, p.W * 0.8, y, 'soft', 1); p.text('the light', 12, y, 'soft');
    },
  },
  precession: {
    title: 'A spin tipped by radio waves', tip: 'The spin circles the field. A small field turning at the same rate tips it over. Off resonance it barely moves.',
    set: [['d', 'Distance from resonance', -2, 2, 0.05, 0]],
    make: () => ({ t: 0, tr: [] }), step(s, dt) { s.t += dt; },
    draw(p, s) {
      const r = min(p.H * 0.4, p.W * 0.3), cx = p.W * 0.4, cy = p.H * 0.52, W = sqrt(0.36 + s.d ** 2 * 0.36);
      const spin = (t) => { const a = W * t, nx = 0.6 / W, nz = (s.d * 0.6) / W, c = cos(a), q = sin(a), x = nx * nz * (1 - c), y = -nx * q, z = c + nz * nz * (1 - c), w = 4 * t; return [x * cos(w) - y * sin(w), x * sin(w) + y * cos(w), z]; };
      const P = ([x, y, z]) => [cx + r * (0.96 * x - 0.28 * y), cy - r * (0.94 * z - 0.2 * x * 0.3 - 0.32 * y * 1)];
      p.ring(cx, cy, r, 'line', 1.5); p.path([...Array(61).keys()].map((i) => P([cos((i / 60) * TAU), sin((i / 60) * TAU), 0])), 'line', 1.3); p.arrow(cx, cy + r + 8, cx, cy - r - 14, 'soft'); p.text('B', cx + 10, cy - r - 2, 'soft');
      const pts = []; for (let t = max(0, s.t - 7); t <= s.t; t += 0.02) pts.push(P(spin(t))); p.path(pts, 'u', 1.8, null, 0.75); const e = P(spin(s.t)); p.line(cx, cy, ...e, 'ink', 3); p.glow(...e, 6, 'u');
      const z = spin(s.t)[2], x = min(p.W - 70, cx + r + 70), h = r * 1.5, y = cy - h / 2; p.box(x, y, 16, h, 'line'); p.box(x, y + (h * (1 - z)) / 2, 16, (h * (1 + z)) / 2, 'u'); p.text('up', x + 24, y + 12, 'soft'); p.text('down', x + 24, y + h, 'soft');
    },
  },
  franck: {
    title: 'Jumping between two curves', tip: 'Slide the upper curve sideways. The jump stays vertical, so the strongest line moves to a higher vibration.', still: true,
    set: [['d', 'Shift of the bond length', 0, 3.2, 0.1, 1.8]],
    draw(p, s) {
      const k = 30, cx = p.W * 0.24, yl = p.H - 24, yu = p.H * 0.56, e = 15, X = (q) => cx + q * k * (p.W < 500 ? 0.72 : 1); const S = s.d ** 2 / 2, f = (n) => { let v = exp(-S); for (let i = 1; i <= n; i++) v *= S / i; return v; };
      for (const [q0, y] of [[0, yl], [s.d, yu]]) p.path([...Array(81).keys()].map((i) => { const q = -3.6 + (i / 80) * 7.2; return [X(q + q0), y - (q * q * e) / 2]; }), q0 || y === yu ? 'u' : 'ink', 2.4);
      for (let n = 0; n < 7; n++) { const a = sqrt(2 * n + 1); p.line(X(s.d - a), yu - (n + 0.5) * e, X(s.d + a), yu - (n + 0.5) * e, 'u', 1.1, null, 0.6); }
      p.path([...Array(81).keys()].map((i) => { const q = -3 + (i / 80) * 6; return [X(q), yl - 0.5 * e - 24 * exp(-q * q / 2)]; }), 'ink', 1.4, null, 0.7); p.arrow(X(0), yl - 30, X(0), max(20, yu - (s.d ** 2 * e) / 2 + 2), 'soft');
      const x0 = p.W * 0.6, w = (p.W - x0 - 12) / 9, y0 = p.H - 40; for (let n = 0; n < 9; n++) { const h = f(n) * (p.H - 90); p.box(x0 + n * w + 3, y0 - h, w - 6, h, 'u'); p.text(String(n), x0 + (n + 0.5) * w, y0 + 18, 'soft', 'center'); } p.line(x0, y0, p.W - 12, y0, 'soft', 1); p.text('upper vibration', p.W - 12, y0 + 34, 'soft', 'right'); p.text('strength', x0, 22, 'soft');
    },
  },
  laser: {
    title: 'Pumping a laser', tip: 'Pump harder. Nothing much happens until more atoms are up than down. Then the light builds and holds the gain steady.',
    set: [['p', 'Pump', 0, 3, 0.05, 0.6]],
    make: () => ({ n: 0, l: 0.002, q: [...Array(42)].map((_, i) => ({ x: (i % 14 + 0.5) / 14, y: (floor(i / 14) + 0.5) / 3, k: random() })), t: 0 }),
    step(s, dt) { for (let i = 0; i < 20; i++) { const h = dt / 20; s.n += h * 2 * (s.p - s.n - s.n * s.l); s.l += h * 6 * (s.l * (s.n - 1) + 0.002 * s.n); } s.t += dt; },
    draw(p, s) {
      const m = 26, W = p.W - 2 * m - 30, y0 = 30, h = p.H * 0.46, up = s.n / (s.n + 0.9), g = min(1, s.l / 2); p.box(m - 8, y0 - 8, 7, h + 16, 'ink'); p.box(m + W + 2, y0 - 8, 4, h + 16, 'soft'); p.box(m, y0 + h * 0.18, W, h * 0.64, 'u', 0.05 + 0.3 * g);
      if (g > 0.01) { for (const r of [0.3, 0.5, 0.7]) p.plot((x) => y0 + h * r + 7 * sin(x / 7 - s.t * 9), m, m + W, 'u', 1.6, 1, null, min(1, 0.2 + g)); p.box(m + W + 6, y0 + h * 0.42, 30, h * 0.16, 'u', min(1, 0.25 + g)); }
      for (const a of s.q) { const e = a.k < up; (e ? p.glow : p.dot).call(p, m + a.x * W, y0 + a.y * h, e ? 5 : 4, e ? 'u' : 'soft'); }
      const x = m, w = W, y = p.H - 74; p.text('atoms up', x, y, 'soft'); p.box(x, y + 8, w, 8, 'line'); p.box(x, y + 8, up * w, 8, 'ink'); p.line(x + w / 1.9, y + 3, x + w / 1.9, y + 21, 'u', 2); p.text('threshold, just over half', x + w, y, 'u', 'right'); p.text('light', x, y + 38, 'soft'); p.box(x, y + 46, w, 8, 'line'); p.box(x, y + 46, min(w, (s.l / 2.2) * w), 8, 'u');
    },
  },
  bragg: {
    title: 'X-rays on a crystal', tip: 'Turn the crystal. When the extra path is a whole number of wavelengths, the two rays leave in step.', still: true,
    set: [['a', 'Angle θ', 10, 60, 0.5, 21, '°'], ['l', 'Wavelength, λ/d', 0.4, 1.2, 0.01, 0.8]],
    draw(p, s) {
      const th = (s.a * PI) / 180, d = 64, cx = p.W / 2, y1 = p.H * 0.42, lam = s.l * d, ex = 2 * d * sin(th), n = ex / lam, off = abs(n - round(n)), A = abs(cos(PI * n)), L = p.W * 0.6;
      for (let r = 0; r < 2; r++) for (let x = cx % 52 - 52; x < p.W + 20; x += 52) p.dot(x, y1 + r * d, 5, 'soft'); for (let r = 0; r < 2; r++) p.line(0, y1 + r * d, p.W, y1 + r * d, 'line', 1);
      p.clip(); for (const [oy, c] of [[0, 'u'], [d, 'ink']]) { const wave = (sgn) => { const pts = []; for (let q = 0; q < L; q += 1.5) { const phase = (TAU / lam) * (sgn < 0 ? -q : q) + (oy ? (TAU / lam) * d * sin(th) * (sgn < 0 ? 1 : 1) : 0), w = 6 * sin(phase); pts.push([cx + sgn * q * cos(th) + w * sin(th) * sgn, y1 + oy - q * sin(th) + w * cos(th)]); } return pts; }; p.path(wave(-1), c, 1.6); p.path(wave(1), c, 2.2); } p.unclip();
      p.text(`extra path ${fix(n)} λ`, 12, p.H - 12, 'ink'); p.text(off < 0.04 ? `bright: order ${round(n)}` : 'not in step', p.W - 12, p.H - 12, off < 0.04 ? 'u' : 'soft', 'right'); p.box(p.W - 130, p.H - 42, 118, 8, 'line'); p.box(p.W - 130, p.H - 42, 118 * A ** 8, 8, 'u');
    },
  },
  chain: {
    title: 'Waves on a row of atoms', tip: 'Shorten the wave until neighbours move oppositely. There the curve is flat, and the wave goes nowhere.',
    set: [['k', 'Wavevector, ka/π', 0.05, 1, 0.01, 0.25]],
    make: () => ({ t: 0 }), step(s, dt) { s.t += dt; },
    draw(p, s) {
      const k = s.k * PI, w = sin(k / 2), a = 34, y = p.H * 0.22, n = floor(p.W / a) + 2, u = (i) => 11 * cos(k * i - w * 4.2 * s.t);
      for (let i = 0; i < n; i++) { const x = i * a + u(i); p.line(x, y, (i + 1) * a + u(i + 1), y, 'soft', 1.5); } for (let i = 0; i < n; i++) p.dot(i * a + u(i), y, 7, i % 6 === 3 ? 'ink' : 'u'); p.plot((x) => y + 52 - 1.5 * 11 * cos((k * x) / a - w * 4.2 * s.t), 0, p.W, 'soft', 1.4);
      const x0 = 30, y0 = p.H - 30, H = p.H * 0.4, X = (q) => x0 + q * (p.W - x0 - 20); p.line(x0, y0, p.W - 20, y0, 'soft', 1); p.plot((x) => y0 - H * sin((((x - x0) / (p.W - x0 - 20)) * PI) / 2), x0, p.W - 20, 'u', 2.6); p.glow(X(s.k), y0 - H * w, 6, 'ink'); p.text('ω', 10, y0 - H + 12, 'soft'); p.text('π/a', p.W - 20, y0 + 20, 'soft', 'right'); p.text('0', x0, y0 + 20, 'soft', 'center');
    },
  },
  bands: {
    title: 'How gaps open', tip: 'With no lattice the curve is a plain parabola, folded back. Strengthen the lattice and gaps open at the zone edges.', still: true,
    set: [['v', 'Strength of the lattice', 0, 1, 0.02, 0.35]],
    draw(p, s) {
      // Free waves mixed by V cos(2πx/a): a 7×7 symmetric matrix, solved by Jacobi rotations.
      const E = (k) => { const N = 7, A = [...Array(N)].map((_, i) => [...Array(N)].map((_, j) => (i === j ? (k + 2 * (i - 3)) ** 2 : abs(i - j) === 1 ? s.v * 0.9 : abs(i - j) === 2 ? s.v * 0.45 : 0))); for (let q = 0; q < 7; q++) for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { if (abs(A[i][j]) < 1e-9) continue; const t = 0.5 * atan2(2 * A[i][j], A[j][j] - A[i][i]), c = cos(t), n = sin(t); for (let m = 0; m < N; m++) { const x = A[m][i], y = A[m][j]; A[m][i] = c * x - n * y; A[m][j] = n * x + c * y; } for (let m = 0; m < N; m++) { const x = A[i][m], y = A[j][m]; A[i][m] = c * x - n * y; A[j][m] = n * x + c * y; } } return A.map((r, i) => r[i]).sort((a, b) => a - b).slice(0, 3); };
      const m = 26, W = p.W - 2 * m, Y = (e) => p.H - 34 - (e + 0.6) * ((p.H - 54) / 10.4), rows = [...Array(81).keys()].map((i) => E(-1 + i / 40)); p.clip();
      for (let b = 0; b < 2; b++) { const top = max(...rows.map((r) => r[b])), bot = min(...rows.map((r) => r[b + 1])); if (bot - top > 0.05) { p.box(m, Y(bot), W, Y(top) - Y(bot), 'ink', 0.09); if (Y(top) - Y(bot) > 15) p.text('gap', p.W - m - 6, (Y(bot) + Y(top)) / 2 + 5, 'soft', 'right'); } }
      for (let b = 0; b < 3; b++) p.path(rows.map((r, i) => [m + (i / 80) * W, Y(r[b])]), b % 2 ? 'ink' : 'u', 2.6); p.unclip(); for (const q of [0, 0.5, 1]) p.line(m + q * W, 14, m + q * W, p.H - 30, 'line', 1); p.text('−π/a', m, p.H - 10, 'soft', 'center'); p.text('0', p.W / 2, p.H - 10, 'soft', 'center'); p.text('π/a', p.W - m, p.H - 10, 'soft', 'center'); p.text('E', p.W / 2 + 8, 26, 'soft');
    },
  },
  decay: {
    title: 'Decay by chance', tip: 'Each dot has the same chance of going in every second. Nobody can say which is next, yet the curve is smooth.',
    set: [['h', 'Half-life', 1, 6, 0.5, 2.5, 's']], reset: true,
    make: () => ({ a: new Uint8Array(600).fill(1), t: 0, log: [[0, 600]], hot: new Float32Array(600) }),
    step(s, dt) { const q = 1 - 2 ** (-dt / s.h); let n = 0; for (let i = 0; i < 600; i++) { if (s.a[i] && random() < q) { s.a[i] = 0; s.hot[i] = 1; } s.hot[i] = max(0, s.hot[i] - dt * 2.5); n += s.a[i]; } s.t += dt; s.log.push([s.t, n]); if (s.t > s.h * 5.2) Object.assign(s, demos.decay.make()); },
    draw(p, s) {
      const c = 20, W = p.W * 0.44, w = W / c, h = (p.H - 24) / 30; let n = 0; for (let i = 0; i < 600; i++) { const x = 14 + ((i % c) + 0.5) * w, y = 12 + (floor(i / c) + 0.5) * h; n += s.a[i]; s.hot[i] > 0 ? p.dot(x, y, 2.6 + 3 * s.hot[i], 'ink', s.hot[i]) : p.dot(x, y, s.a[i] ? 3 : 1.2, s.a[i] ? 'u' : 'line'); }
      const x0 = W + 48, y0 = p.H - 30, X = (t) => x0 + (t / (s.h * 5.2)) * (p.W - x0 - 12), Y = (q) => y0 - (q / 600) * (p.H - 62); p.line(x0, y0, p.W - 12, y0, 'soft', 1); for (let k = 1; k <= 4; k++) { p.line(X(k * s.h), y0, X(k * s.h), Y(600 / 2 ** k), 'line', 1); p.text(String(k), X(k * s.h), y0 + 19, 'soft', 'center'); }
      p.plot((x) => Y(600 * 2 ** (-((x - x0) / (p.W - x0 - 12)) * 5.2)), x0, p.W - 12, 'soft', 1.4, 1, [4, 4]); p.path(s.log.map(([t, q]) => [X(t), Y(q)]), 'u', 2.6); p.text(`${n} left`, p.W - 12, 26, 'ink', 'right'); p.text('half-lives', p.W - 12, 46, 'soft', 'right');
    },
  },
};
