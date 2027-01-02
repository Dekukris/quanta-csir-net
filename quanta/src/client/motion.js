/** The moving pictures in the coloured bands: one for the front page and one for each unit. Same shape as demos.js, without words or sliders.
 *  Colours: 'ink', 'soft', 'line', 'bg', the accent 'u' and a second accent 'v'. */
const { sin, cos, PI, exp, sqrt, abs, min, max, floor, hypot, atan2, random } = Math;
const TAU = 2 * PI;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const ease = (x) => { const q = clamp(x); return q * q * (3 - 2 * q); };
const neon = (p, pts, k, w, a = 1) => { p.path(pts, k, w * 4, null, a * 0.22); p.path(pts, k, w, null, a); };

/* Front page: a collision seen end on, with a magnetic field through the detector. Opposite charges curl opposite ways. */
const KINDS = ['u', 'v', 'u', 'v', 'ink'];
function collision() {
  const n = 15 + floor(random() * 8), turn = random() * TAU;
  return { t: 0, tracks: Array.from({ length: n }, (_, i) => {
    const k = KINDS[floor(random() * 5)], way = k === 'u' ? 1 : -1, slow = random() < 0.3;
    let a = turn + (i / n) * TAU + random() * 0.5, x = 0, y = 0, r = slow ? 0.09 + random() * 0.13 : 0.5 + random() * 1.8;
    const pts = [[0, 0]];
    for (let s = 0; s < (slow ? 170 : 110); s++) { if (k !== 'ink') a += (way * 0.012) / r; if (slow) r *= 0.988; x += 0.012 * cos(a); y += 0.012 * sin(a); if (hypot(x, y) > 1) break; pts.push([x, y]); }
    const [ex, ey] = pts.at(-1);
    return { k, pts, speed: 75 + random() * 45, hit: hypot(ex, ey) > 0.97 ? { a: atan2(ey, ex), h: 0.06 + random() * 0.16 } : null };
  }) };
}
const hero = {
  make: () => ({ t: 0, wait: 0, events: [] }),
  hit: (s) => { s.wait = 0; },
  step(s, dt) { s.t += dt; if ((s.wait -= dt) <= 0) { s.events.push(collision()); s.wait = 3.4; } for (const e of s.events) e.t += dt; s.events = s.events.filter((e) => e.t < 6); },
  draw(p, s) {
    const wide = p.W > 820, cx = p.W * (wide ? 0.73 : 0.5), cy = p.H * 0.5, R = min(p.H * 0.37, p.W * (wide ? 0.205 : 0.375));
    const at = (r, a) => [cx + R * r * cos(a), cy + R * r * sin(a)];
    for (const r of [0.25, 0.5, 0.75]) p.ring(cx, cy, R * r, 'line', 1.2);
    for (let i = 0; i < 48; i++) { const a = ((i + 0.08) / 48) * TAU, b = ((i + 0.92) / 48) * TAU, turn = s.t * 0.04; p.path([at(1.03, a + turn), at(1.03, b + turn)], 'soft', 3); }
    const come = clamp(1 - s.wait / 0.7); if (come > 0) for (const q of [-1, 1]) { const x = cx + q * R * 1.35 * (1 - come); neon(p, [[x + q * 46, cy], [x, cy]], 'ink', 2.5, come); p.dot(x, cy, 4, 'ink'); }
    for (const e of s.events) {
      const fade = clamp((6 - e.t) / 2);
      if (e.t < 0.5) p.dot(cx, cy, R * (0.06 + e.t * 0.5), 'ink', 0.8 * (1 - e.t * 2));
      for (const q of e.tracks) {
        const n = max(2, floor(e.t * q.speed)), pts = q.pts.slice(0, n).map(([x, y]) => [cx + x * R, cy + y * R]), there = n >= q.pts.length;
        if (q.k === 'ink') p.path(pts, 'ink', 1.6, [2, 7], fade); else neon(p, pts, q.k, 2.4, fade);
        if (!there) p.dot(...pts.at(-1), 3.5, 'ink', fade);
        else if (q.hit) { const g = ease((n - q.pts.length) / 20); neon(p, [at(1.08, q.hit.a), at(1.08 + q.hit.h * g, q.hit.a)], q.k, 5, fade); }
      }
    }
  },
};

/* Part A: odd numbers add up to squares. */
const aptitude = {
  make: () => ({ t: 0 }), step(s, dt) { s.t = (s.t + dt) % 9.4; },
  draw(p, s) {
    const N = 6, d = min((p.H - 64) / N, (p.W - 30) / N), x0 = (p.W - d * N) / 2 + d / 2, y0 = p.H - 50 - d / 2, out = clamp((9.4 - s.t) / 0.7);
    for (let i = 0; i < N * N; i++) p.dot(x0 + (i % N) * d, y0 - floor(i / N) * d, 2.5, 'soft', 0.7);
    for (let k = 0; k < N; k++) { const q = ease((s.t - k * 1.15) / 0.8); if (!q) continue; const far = (1 - q) * d * 2; for (let i = 0; i < 2 * k + 1; i++) { const x = i <= k ? i : k, y = i <= k ? k : 2 * k - i; p.dot(x0 + x * d + far, y0 - y * d - far, d * 0.36, ['ink', 'u', 'v'][k % 3], q * out); } }
    const n = clamp(floor(s.t / 1.15 + 0.5), 1, N); p.text(`${Array.from({ length: n }, (_, i) => 2 * i + 1).join(' + ')} = ${n * n}`, p.W / 2, p.H - 12, 'ink', 'center', 20, out);
  },
};

/* Mathematical physics: circles on circles draw a square wave. */
const mathematics = {
  make: () => ({ t: 2 }), step(s, dt) { s.t += dt; },
  draw(p, s) {
    const R = min(p.W * 0.17, p.H * 0.27), y0 = p.H / 2, cx = R * 1.5 + 8, w = 1.25, x1 = cx + R * 1.75, terms = [1, 3, 5, 7, 9];
    const f = (t) => terms.reduce((y, n) => y + sin(n * w * t) / n, 0);
    let x = cx, y = y0; for (const n of terms) { p.ring(x, y, R / n, 'soft', 1.5); const a = n * w * s.t, X = x + (R / n) * cos(a), Y = y - (R / n) * sin(a); p.line(x, y, X, Y, 'ink', 2); x = X; y = Y; }
    p.line(x, y, x1, y, 'soft', 1.5, [3, 5]);
    const pts = []; for (let X = x1; X <= p.W + 2; X += 2) pts.push([X, y0 - R * f(s.t - (X - x1) / 62)]);
    neon(p, pts, 'u', 3.5); p.dot(x, y, 6, 'v'); p.dot(x1, y, 6, 'v');
  },
};

/* Classical mechanics: two double pendulums that start almost together. */
const swing = ([a, b, u, v]) => { const g = 9.8, d = a - b, k = 3 - cos(2 * d); return [u, v, (-3 * g * sin(a) - g * sin(a - 2 * b) - 2 * sin(d) * (v * v + u * u * cos(d))) / k, (2 * sin(d) * (2 * u * u + 2 * g * cos(a) + v * v * cos(d))) / k]; };
const rk = (y, h) => { const add = (q, k, m) => q.map((x, i) => x + k[i] * m), a = swing(y), b = swing(add(y, a, h / 2)), c = swing(add(y, b, h / 2)), d = swing(add(y, c, h)); return y.map((x, i) => x + (h / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i])); };
const mechanics = {
  make: () => ({ t: 0, arms: [0, 0.004].map((e) => ({ y: [2.1 + e, 2.5, 0, 0], trail: [] })) }),
  step(s, dt) { if ((s.t += dt) > 34) Object.assign(s, mechanics.make()); for (const q of s.arms) { for (let i = 0; i < 4; i++) q.y = rk(q.y, (dt * 0.9) / 4); const [a, b] = q.y; q.trail.push([sin(a) + sin(b), cos(a) + cos(b)]); if (q.trail.length > 190) q.trail.shift(); } },
  draw(p, s) {
    const L = min(p.H * 0.225, p.W * 0.22), cx = p.W / 2, cy = p.H * 0.5, at = ([x, y]) => [cx + x * L, cy + y * L];
    s.arms.forEach((q, i) => { const k = i ? 'v' : 'u'; for (let j = 0; j < q.trail.length - 1; j += 19) neon(p, q.trail.slice(j, j + 20).map(at), k, 3, (j + 19) / 190); });
    s.arms.forEach((q, i) => { const [a, b] = q.y, A = at([sin(a), cos(a)]), B = at([sin(a) + sin(b), cos(a) + cos(b)]); p.path([[cx, cy], A, B], 'ink', 2.5); p.dot(...A, 8, 'ink'); p.dot(...B, 11, i ? 'v' : 'u'); });
    p.dot(cx, cy, 5, 'ink');
  },
};

/* Electromagnetic theory: needles follow the field of two moving charges. */
const electromagnetism = {
  make: () => ({ t: 0 }), step(s, dt) { s.t += dt; },
  draw(p, s) {
    const a = s.t * 0.55, rx = p.W * 0.25, ry = p.H * 0.22, cx = p.W / 2, cy = p.H / 2, c = [[cx + rx * cos(a), cy + ry * sin(a * 1.3), 1], [cx - rx * cos(a), cy - ry * sin(a * 1.3), -1]], d = p.W > 560 ? 34 : 27;
    for (let x = (p.W % d) / 2; x < p.W; x += d) for (let y = (p.H % d) / 2; y < p.H; y += d) {
      let ex = 0, ey = 0; for (const [X, Y, q] of c) { const dx = x - X, dy = y - Y, r = hypot(dx, dy) + 6; ex += (q * dx) / r ** 3; ey += (q * dy) / r ** 3; }
      const E = hypot(ex, ey) || 1e-9, g = clamp(E * 2600), l = d * (0.2 + 0.24 * g), ux = ex / E, uy = ey / E; p.line(x - ux * l, y - uy * l, x + ux * l, y + uy * l, g > 0.3 ? 'u' : 'soft', 1.6 + 2 * g, null, 0.45 + 0.55 * g); p.dot(x + ux * l, y + uy * l, 1.6 + 1.6 * g, 'ink', 0.45 + 0.55 * g);
    }
    for (const [x, y, q] of c) { p.dot(x, y, 27, q > 0 ? 'v' : 'ink', 0.3); p.dot(x, y, 17, q > 0 ? 'v' : 'ink'); p.line(x - 7, y, x + 7, y, q > 0 ? 'ink' : 'bg', 3); if (q > 0) p.line(x, y - 7, x, y + 7, 'ink', 3); }
  },
};

/* Quantum mechanics: a packet in a harmonic well. The wave has a real and an imaginary part, so it winds round the axis. */
const quantum = {
  make: () => ({ t: 0.6 }), step(s, dt) { s.t += dt * 1.1; },
  draw(p, s) {
    const X = (x) => p.W / 2 + (x * p.W) / 11, y0 = p.H * 0.56, A = p.H * 0.34, x0 = 2.9 * cos(s.t), k = -2.9 * 1.9 * sin(s.t);
    const psi = (x) => { const r = exp(-((x - x0) ** 2) / 2.1), f = k * (x - x0) - 2.2 * s.t; return [r * cos(f), r * sin(f), r]; };
    const at = (x) => { const [re, im] = psi(x); return [X(x) + re * A * 0.42, y0 - im * A + re * A * 0.3]; };
    p.plot((x) => p.H * 0.93 - ((p.H * 0.8) * (x / p.W - 0.5) ** 2) / 0.25, 0, p.W, 'soft', 1.5, 4, [3, 6]); p.line(0, y0, p.W, y0, 'soft', 1.5);
    const pts = []; for (let x = -5.5; x <= 5.5; x += 0.045) pts.push([x, ...at(x)]);
    pts.forEach(([x, a, b], i) => { if (i % 3 === 0 && psi(x)[2] > 0.03) p.line(X(x), y0, a, b, 'u', 1.5, null, 0.5); });
    neon(p, pts.filter(([x]) => abs(x - x0) < 3.4).map(([, a, b]) => [a, b]), 'u', 3.2); p.dot(X(x0), y0, 6, 'v');
  },
};

/* Thermodynamics: a piston squeezes a gas. Squeezed gas is hotter, so its particles are faster. */
const thermodynamics = {
  make: () => ({ t: 0, L: 1, n: Array.from({ length: 74 }, () => { const a = random() * TAU, v = 0.16 + random() * 0.3; return { x: 0.03 + random() * 0.94, y: 0.04 + random() * 0.92, vx: v * cos(a), vy: v * sin(a) }; }) }),
  step(s, dt) {
    const was = s.L; s.t += dt; s.L = 0.69 + 0.31 * cos(s.t * 0.85); const V = (s.L - was) / dt;
    for (const q of s.n) { q.x += q.vx * dt; q.y += q.vy * dt; if (q.x < 0.02) { q.x = 0.02; q.vx = abs(q.vx); } if (q.x > s.L - 0.02) { q.x = s.L - 0.02; if (q.vx > V) q.vx = 2 * V - q.vx; } if (q.y < 0.03) { q.y = 0.03; q.vy = abs(q.vy); } if (q.y > 0.97) { q.y = 0.97; q.vy = -abs(q.vy); } }
    if (s.L > 0.9) { const m = sqrt(s.n.reduce((e, q) => e + q.vx ** 2 + q.vy ** 2, 0) / s.n.length), k = 1 + (0.32 / m - 1) * min(1, dt * 2); for (const q of s.n) { q.vx *= k; q.vy *= k; } }
  },
  draw(p, s) {
    const w = min(p.W - 76, p.H * 1.7), x0 = (p.W - w - 46) / 2, h = min(p.H - 40, w * 0.72), y0 = (p.H - h) / 2, X = (x) => x0 + x * w;
    p.path([[X(1) + 6, y0], [x0, y0], [x0, y0 + h], [X(1) + 6, y0 + h]], 'ink', 4);
    for (const q of s.n) { const v = hypot(q.vx, q.vy), hot = clamp((v - 0.3) / 0.35), x = X(q.x), y = y0 + q.y * h, k = hot > 0.45 ? 'u' : 'ink'; p.line(x, y, clamp(x - q.vx * w * 0.09, x0 + 4, X(s.L)), clamp(y - q.vy * w * 0.09, y0 + 4, y0 + h - 4), k, 3, null, 0.45); p.dot(x, y, 5.5, k); }
    p.box(X(s.L), y0 + 3, 15, h - 6, 'ink'); p.box(X(s.L) + 15, y0 + h / 2 - 6, X(1) + 46 - X(s.L) - 15, 12, 'ink');
  },
};

/* Electronics: a four-bit counter. Each line changes half as often as the one above. */
const electronics = {
  make: () => ({ t: 803.3 }), step(s, dt) { s.t = (s.t + dt * 1.6) % 1600 || 800; },
  draw(p, s) {
    const rows = 4, h = p.H / (rows + 0.6), x1 = p.W - 62, unit = p.W > 560 ? 46 : 34, now = floor(s.t);
    for (let r = 0; r < rows; r++) {
      const y = h * (r + 0.95), up = (T) => floor(T / 2 ** r) & 1, pts = [], k = ['u', 'ink', 'v', 'u'][r]; let last = up(now); pts.push([x1, y - last * h * 0.6]);
      for (let T = now; T > s.t - x1 / unit - 1; T--) { const x = x1 - (s.t - T) * unit, b = up(T), c = up(max(0, T - 1)); pts.push([x, y - b * h * 0.6]); if (b !== c) pts.push([x, y - c * h * 0.6]); }
      p.line(0, y + 9, x1, y + 9, 'line', 1.2); neon(p, pts, k, 3.4); p.dot(...pts[0], 6, 'ink'); p.text(String(last), x1 + 22, y - 2, 'ink', 'left', 34);
    }
  },
};

/* Atomic physics: an electron falls to level 2 and its photon lands on one of hydrogen's four visible lines. */
const LINES = { 3: [656, '#ff5468'], 4: [486, '#35f5ff'], 5: [434, '#9fb0ff'], 6: [410, '#dca6ff'] };
const atomic = {
  make: () => ({ t: 0, n: 3, a: 0, lit: {} }),
  step(s, dt) { s.t += dt; const n = s.t < 1.3 ? s.n : 2; s.a += (dt * 22) / n ** 1.6; if (s.t > 2.6 && !s.done) { s.lit[s.n] = 1; s.done = true; } for (const k in s.lit) s.lit[k] = max(0, s.lit[k] - dt * 0.14); if (s.t > 3.1) { s.t = 0; s.done = false; s.n = s.n === 6 ? 3 : s.n + 1; } },
  draw(p, s) {
    const R = min(p.H * 0.45, p.W * 0.3), cx = R + 10, cy = p.H / 2, r = (n) => R * (0.2 + 0.16 * (n - 1)), x1 = p.W - 62, Y = (nm) => p.H * 0.12 + ((nm - 400) / 266) * p.H * 0.76, [nm, k] = LINES[s.n];
    for (let n = 1; n < 7; n++) p.ring(cx, cy, r(n), n === 2 ? 'soft' : 'line', n === 2 ? 2 : 1.5);
    p.dot(cx, cy, 15, 'v', 0.35); p.dot(cx, cy, 9, 'v');
    const q = ease((s.t - 1.3) / 0.3), d = r(s.n) + (r(2) - r(s.n)) * q; p.dot(cx + d * cos(s.a), cy + d * sin(s.a), 15, 'u', 0.3); p.dot(cx + d * cos(s.a), cy + d * sin(s.a), 8, 'u');
    for (const [n, [l, c]] of Object.entries(LINES)) { const b = s.lit[n] ?? 0; p.line(x1 - 34, Y(l), x1 + 14, Y(l), c, 4 + b * 7, null, 0.75 + 0.25 * b); p.text(String(l), x1 + 24, Y(l) + 5, 'ink', 'left', 15); }
    const f = (s.t - 1.5) / 1.1; if (f > 0 && f < 1) { const sx = cx + r(2), L = x1 - 36 - sx, head = sx + L * f, pts = []; for (let x = max(sx, head - 84); x <= head; x += 2) { const e = (x - sx) / L, g = sin((clamp((head - x) / 84)) * PI); pts.push([x, cy + (Y(nm) - cy) * ease(e) + 11 * g * sin((x * TAU * 480) / nm / 17)]); } if (pts.length > 1) neon(p, pts, k, 3.4); }
  },
};

/* Condensed matter: a wave runs through a honeycomb sheet. */
const SHEET = (() => { const a = [], b = [], find = new Map(), key = (x, y) => `${Math.round(x * 20)},${Math.round(y * 20)}`; for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) for (const o of [0, 1]) { const x = sqrt(3) * (i + j / 2), y = 1.5 * j + o; if (hypot(x, y) < 7.2) { find.set(key(x, y), a.length); a.push([x, y, o]); } } a.forEach(([x, y, o], i) => { if (!o) for (const [dx, dy] of [[0, 1], [sqrt(3) / 2, -0.5], [-sqrt(3) / 2, -0.5]]) { const k = find.get(key(x + dx, y + dy)); if (k !== undefined) b.push([i, k]); } }); return { a, b }; })();
const condensed = {
  make: () => ({ t: 0 }), step(s, dt) { s.t += dt; },
  draw(p, s) {
    const g = s.t * 0.12, S = min(p.W / 15.5, p.H / 11), at = SHEET.a.map(([x, y]) => { const X = x * cos(g) - y * sin(g), Y = x * sin(g) + y * cos(g), z = 0.95 * sin(x * 0.8 - s.t * 2.4), m = 1 / (1 - Y * 0.035); return [p.W / 2 + X * S * m, p.H * 0.5 + (Y * 0.56 - z) * S * m, z, m]; });
    for (const [i, j] of SHEET.b) p.line(at[i][0], at[i][1], at[j][0], at[j][1], 'ink', 2, null, 0.6);
    at.forEach(([x, y, z, m], i) => p.dot(x, y, S * 0.24 * m * (1 + z * 0.25), z > 0.45 ? 'v' : SHEET.a[i][2] ? 'u' : 'ink'));
  },
};

/* Nuclear physics: one neutron in, two fragments and three neutrons out. */
const NUCLEUS = Array.from({ length: 54 }, (_, i) => { const r = sqrt((i + 0.5) / 54), a = i * 2.39996; return [r * cos(a), r * sin(a), i % 5 < 2]; });
const nuclear = {
  make: () => ({ t: 0 }), step(s, dt) { s.t = (s.t + dt) % 6; },
  draw(p, s) {
    const R = min(p.H * 0.27, p.W * 0.2), cx = p.W / 2, cy = p.H / 2, t = s.t, grow = ease(t / 0.6), split = clamp((t - 2.7) / 2.6), fade = clamp((5.6 - t) / 0.7), far = split ** 0.8 * p.W * 0.34, wob = t > 1.2 ? sin((t - 1.2) * 9) * 0.16 * clamp((2.7 - t) / 1.2 + 0.3) : 0, neck = ease((t - 2) / 0.9);
    if (split > 0 && split < 0.22) p.dot(cx, cy, R * (1 + split * 6), 'u', 0.45 * (1 - split / 0.22));
    if (fade > 0) for (const [x, y, proton] of NUCLEUS) { const q = x < 0 ? -1 : 1, tight = 1 - 0.28 * neck, X = x * (1 + wob) * (1 - neck) + (q * 0.62 + (x - q * 0.45) * 0.95) * neck, j = 1.6; p.dot(cx + X * R * grow * (neck ? tight + 0.28 : 1) + q * far + sin(t * 17 + x * 40) * j, cy + y * R * grow * (1 - wob) * tight + cos(t * 15 + y * 40) * j, R * 0.135 * grow, proton ? 'u' : 'ink', fade); }
    if (t > 0.5 && t < 1.2) { const x = cx - R - (1.2 - t) * p.W * 0.6; neon(p, [[x - 44, cy], [x, cy]], 'ink', 3, 0.6); p.dot(x, cy, 7, 'ink'); }
    if (split > 0 && fade > 0) for (const a of [-1.25, 1.4, 2.35]) { const d = split * p.W * 0.52, x = cx + d * cos(a), y = cy + d * sin(a); neon(p, [[x - 34 * cos(a), y - 34 * sin(a)], [x, y]], 'ink', 3, 0.6 * fade); p.dot(x, y, 7, 'ink', fade); }
  },
};

export const motions = { hero, aptitude, mathematics, mechanics, electromagnetism, quantum, thermodynamics, electronics, atomic, condensed, nuclear };
/** By unit number. */
export const unitMotion = ['aptitude', 'mathematics', 'mechanics', 'electromagnetism', 'quantum', 'thermodynamics', 'electronics', 'atomic', 'condensed', 'nuclear'];
