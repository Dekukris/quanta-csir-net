// Builds the Quanta site into dist/. Needs only Node: node build.mjs
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { math, prose } from './src/math.mjs';
import { plots } from './src/plots.mjs';
import { cards, links as free, questions, units } from './src/content.mjs';
import { demos } from './src/client/demos.js';
import { unitMotion } from './src/client/motion.js';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, 'dist');
const site = { name: 'Quanta', url: 'https://quanta.zeromoonlabs.in', email: 'zeromoonlabs@gmail.com', updated: '2 January 2027' };
/** Every exam gets its own folder. CSIR-NET Physical Sciences is the first. */
const exam = '/csir-net-physics';
units.forEach((u) => { u.path = `${exam}/${u.slug}`; u.topics.forEach((t) => { t.path = `${u.path}/${t.slug}`; }); });
const count = units.reduce((n, u) => n + u.topics.length, 0);
const formulaCount = units.reduce((n, u) => n + u.topics.reduce((m, t) => m + t.formulas.length, 0), 0);
const demoCount = Object.keys(demos).length;
const text = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const ICON = { home: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', demos: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 8.5l5.5 3.5-5.500 3.500z', formulas: 'M17.500 7V4.500h-11l6 7.500-6 7.500h11V17', cards: 'M8 3.500h9a3 3 0 0 1 3 3V16M4 10a2.500 2.500 0 0 1 2.500-2.500h7A2.500 2.500 0 0 1 16 10v8a2.500 2.500 0 0 1-2.500 2.500h-7A2.500 2.500 0 0 1 4 18z', test: 'M19.500 11.500V18a2.500 2.500 0 0 1-2.500 2.500H6.500A2.500 2.500 0 0 1 4 18V7.500A2.500 2.500 0 0 1 6.500 5H13M10 14.500l.5-3L18 4l2.500 2.500L13 14z', plan: 'M6.500 5.500h11A2.500 2.500 0 0 1 20 8v10a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 18V8a2.500 2.500 0 0 1 2.500-2.500zM8 3v4.500M16 3v4.500M4 11h16' };
const icon24 = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k].replace(/\.500/g, '.5')}"/></svg>`;
const nav = [['/', 'Home', 'home'], [`${exam}/demos`, 'Demos', 'demos'], [`${exam}/formulas`, 'Formulas', 'formulas'], [`${exam}/cards`, 'Cards', 'cards'], [`${exam}/mock-test`, 'Test', 'test'], [`${exam}/plan`, 'Plan', 'plan']];
const rail = (path, unit) => `<nav class="rail" aria-label="Main">${nav.map(([to, label, k]) => `<a href="${to}"${to === path ? ' aria-current="page"' : k === 'home' && unit !== undefined ? ' class="in"' : ''}>${icon24(k)}<span>${label}</span></a>`).join('')}</nav>`;
const links = (list, path) => list.map(([to, label]) => `<a href="${to}"${to === path ? ' aria-current="page"' : ''}>${label}</a>`).join('');
const pages = [];
function page({ path, title, description, unit, body, script, index = true }) {
  const moves = /data-(demo|motion)/.test(body);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${text(title)}</title>
<meta name="description" content="${text(description)}">
${index ? `<link rel="canonical" href="${site.url}${path}">
<meta property="og:title" content="${text(title)}">
<meta property="og:description" content="${text(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${site.url}${path}">
<meta property="og:image" content="${site.url}/share.png">
<meta name="twitter:card" content="summary_large_image">` : '<meta name="robots" content="noindex">'}
<meta name="theme-color" content="#2b2780">
<link rel="icon" href="${icon}" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="preload" href="/fonts/fredoka.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/stix.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${files}/style.css">
<script type="module" src="${files}/${script ?? 'site'}.js"></script>${moves ? `\n<script type="module" src="${files}/stage.js"></script>` : ''}
</head>
<body${unit === undefined ? '' : ` class="u${unit}"`}>
<a class="skip" href="#main">Skip to content</a>
${rail(path, unit)}
<div class="panel">
<header class="wrap top"><a class="brand" href="/"><img src="${icon}" alt="" width="40" height="40">${site.name}</a><div class="find" hidden><input id="search" type="search" autocomplete="off" aria-label="Search the topics" placeholder="Search ${count} topics"><ul id="hits" hidden></ul></div></header>
<main id="main" tabindex="-1">
${body}
</main>
<footer class="wrap"><p>${site.name} is made by <a href="https://zeromoonlabs.in">ZeroMoon Labs</a>. It is not connected with CSIR, UGC or NTA.</p><nav aria-label="Footer">${links([['/about', 'About and contact'], ['/privacy', 'Privacy'], [`${exam}/exam-pattern`, 'Exam pattern'], [`${exam}/free-resources`, 'Free resources']], path)}</nav></footer>
</div>
</body>
</html>
`;
  const file = join(dist, path === '/' ? 'index.html' : `${path}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  if (index) pages.push(path);
}

const question = (q, i) => `<li class="q" data-answer="${q.answer}"><p class="ask">${prose(q.q)}</p><ol class="options">${q.options.map((o) => `<li><span>${prose(o)}</span></li>`).join('')}</ol><details><summary>Show the answer</summary><p><strong>${'ABCD'[q.answer]}.</strong> ${prose(q.why)}</p></details></li>`;
const formula = (f) => `<div class="f"><dt>${prose(f.name)}</dt><dd class="m">${math(f.f)}</dd>${f.note ? `<dd class="note">${prose(f.note)}</dd>` : ''}</div>`;
/** A moving picture with its sliders. It stays hidden without JavaScript. `full` adds the controls. */
function demo(key, { full = true, link } = {}) {
  const d = demos[key], id = (k) => `${key}-${k}`;
  const controls = [
    d.pick ? `<fieldset><legend>${d.pick[1]}</legend>${d.pick[2].map((o, i) => `<label class="pick"><input type="radio" name="${id(d.pick[0])}" value="${i}"${i ? '' : ' checked'}><span>${o}</span></label>`).join('')}</fieldset>` : '',
    ...(d.set ?? []).map(([k, label, lo, hi, step, start]) => `<label class="slide"><span>${label.replace('f_c', 'f<sub>c</sub>')}</span><input type="range" name="${id(k)}" min="${lo}" max="${hi}" step="${step}" value="${start}"><output></output></label>`),
    d.still ? '' : `<p class="go"><button type="button" class="button quiet" data-play>Pause</button>${d.reset ? '<button type="button" class="text" data-again>Start again</button>' : ''}</p>`,
  ].join('');
  return `<figure class="demo" data-demo="${key}" hidden><canvas role="img" aria-label="${text(d.title)}. ${text(d.tip)}"></canvas>${full ? `<div class="controls">${controls}</div>` : ''}<figcaption>${link ? `<h3><a href="${link}">${d.title}</a></h3>` : `<strong>${d.title}.</strong> `}${full ? prose(d.tip) : ''}</figcaption></figure>`;
}
/** A moving picture for a coloured band. It says nothing the words don't, so screen readers skip it. */
const motion = (key) => `<div class="motion" data-motion="${key}"><canvas aria-hidden="true"></canvas></div>`;
const hush = '<button type="button" class="text hush" id="hush" hidden>Pause motion</button>';
const outside = (where) => { const seen = new Set(); return where.flatMap((w) => free.filter((l) => l.where.includes(w) && !seen.has(l.url) && seen.add(l.url))); };
const linkList = (list) => `<ul class="links">${list.map((l) => `<li><span class="soft">${l.kind}</span><a href="${text(l.url)}" rel="noopener">${text(l.title)}</a><span class="soft">${text(l.by)}</span></li>`).join('')}</ul>`;
const crumbs = (...list) => `<p class="crumbs">${list.map(([to, label]) => `<a href="${to}">${label}</a>`).join('<span aria-hidden="true">/</span>')}</p>`;

rmSync(dist, { recursive: true, force: true });
cpSync(join(here, 'public'), dist, { recursive: true });
const fresh = join(dist, 'fresh');
cpSync(join(here, 'src', 'client'), fresh, { recursive: true });
renameSync(join(dist, 'style.css'), join(fresh, 'style.css'));
const q4 = (q) => ({ id: q.id, part: q.part, unit: q.unit, q: prose(q.q), options: q.options.map((o) => `<span>${prose(o)}</span>`), answer: q.answer, why: prose(q.why) });
const has = (t) => `${plural(t.formulas.length, 'formula')}, ${plural(t.questions.length, 'question')}${t.demo ? ', demonstration' : ''}`;
writeFileSync(join(fresh, 'topics.js'), `export const topics = ${JSON.stringify([...units.slice(1), units[0]].flatMap((u) => u.topics.map((t) => ({ id: t.id, name: t.name, path: t.path, unit: u.name, has: has(t) }))))};\n`);
writeFileSync(join(fresh, 'bank.js'), `export const units = ${JSON.stringify(units.map((u) => ({ name: u.name, path: u.path, topics: u.topics.map((t) => t.id) })))};\nexport const questions = ${JSON.stringify(questions.map(q4))};\n`);
// Browsers keep styles and scripts for hours. Their folder is named after what is in them, so a new page never meets an old file.
const mark = (...list) => { const h = createHash('sha256'); for (const f of list) h.update(readFileSync(f)); return h.digest('hex').slice(0, 10); };
const files = `/files-${mark(...readdirSync(fresh).sort().map((f) => join(fresh, f)))}`, icon = `/icon.svg?${mark(join(dist, 'icon.svg'))}`;
renameSync(fresh, join(dist, files));

/* Home */
page({
  path: '/', title: 'CSIR-NET Physics: notes, demonstrations, questions and mock test | Quanta', description: `CSIR-NET Physical Sciences in ${count} topics, each with a clear explanation, formulas, a solved example and practice questions. ${demoCount} moving demonstrations and a mock test. Free, no account.`,
  body: `<div class="wrap home">
<section class="hero band u6"><div class="words"><h1>CSIR-NET Physics, one topic at a time</h1><p>${count} topics in plain words, with moving demonstrations, solved examples and questions. Free, with no account.</p><p class="go"><a class="button" href="#units">Choose a unit</a><a href="${exam}/mock-test">Take a mock test</a></p></div>${motion('hero')}${hush}</section>
<section class="upnext" id="next"><p id="next-say">Start here</p><p class="tag" id="next-unit">${units[1].name}</p><h2><a id="next-topic" href="${units[1].topics[0].path}">${text(units[1].topics[0].name)}</a></h2><a class="button" id="next-go" href="${units[1].topics[0].path}">Open the topic</a></section>
</div>
<section class="wrap" id="units"><h2>Ten units</h2><ol class="units">${[...units.slice(1), units[0]].map((u) => `<li class="card band u${u.n}">${motion(unitMotion[u.n])}<p class="tag">${u.n ? `Unit ${u.n}` : 'Part A'}</p><h3><a href="${u.path}">${text(u.name)}</a></h3><p class="soft" data-unit="${u.n}" data-of="${u.topics.length}">${plural(u.topics.length, 'topic')}</p><progress max="${u.topics.length}" value="0" data-bar="${u.n}" aria-label="Topics done in ${text(u.name)}"></progress></li>`).join('')}<li class="card paper-card"><h3><a href="${exam}/mock-test">Sit a full mock test</a></h3><p>75 questions in three hours, with the exam’s own marking. Everyone gets the same paper all week, and a new one comes every Monday.</p><dl><div><dt>Part A</dt><dd>answer 15 of 20</dd></div><div><dt>Part B</dt><dd>answer 20 of 25</dd></div><div><dt>Part C</dt><dd>answer 20 of 30</dd></div></dl><p><a class="button" href="${exam}/mock-test">See the rules and start</a></p></li></ol></section>
<div class="wrap home low"><section class="lessons"><h2>Your next topics</h2><ol id="next-list">${units[1].topics.slice(1, 6).map((t) => `<li class="u1"><a href="${t.path}">${text(t.name)}</a><span class="soft">${units[1].name}</span><span class="soft has">${has(t)}</span></li>`).join('')}</ol></section>
<section class="tools"><h2>Quick revision</h2><ul><li class="u7"><a href="${exam}/cards">${icon24('cards')}<span><strong>Formula cards</strong>${cards.length} cards to turn over</span></a></li><li class="u5"><a href="${exam}/formulas">${icon24('formulas')}<span><strong>Formula sheet</strong>${formulaCount} formulas with search</span></a></li><li class="u4"><a href="${exam}/demos">${icon24('demos')}<span><strong>Demonstrations</strong>${demoCount} you can change</span></a></li><li class="u6"><a href="${exam}/plan">${icon24('plan')}<span><strong>Week’s plan</strong>More time for weak units</span></a></li></ul></section></div>`,
});

/* Units and topics */
const all = units.flatMap((u) => u.topics.map((t) => ({ u, t })));
for (const u of units) {
  page({ path: u.path, unit: u.n, title: `${u.name} for CSIR-NET: notes and questions | Quanta`, description: u.about,
    body: `<section class="head band moving tall"><div class="words">${crumbs(['/', 'CSIR-NET Physics'])}<h1>${text(u.name)}</h1><p class="lead">${u.about}</p><p class="done-so-far"><span data-unit="${u.n}" data-of="${u.topics.length}">${plural(u.topics.length, 'topic')}</span><progress max="${u.topics.length}" value="0" data-bar="${u.n}" aria-label="Topics done"></progress></p></div>${motion(unitMotion[u.n])}${hush}</section>
<section class="wrap"><ol class="topics">${u.topics.map((t) => `<li><a href="${t.path}" data-topic="${t.id}">${text(t.name)}</a><span class="soft">${has(t)}</span></li>`).join('')}</ol></section>
<section class="wrap elsewhere"><h2>Free elsewhere</h2><p class="soft">Lectures, notes and books for this unit, on other websites.</p>${linkList(outside([String(u.n), 'all']))}</section>` });
}
all.forEach(({ u, t }, i) => {
  const near = [all[i - 1], all[i + 1]];
  page({ path: t.path, unit: u.n, title: `${t.name}: notes and questions for CSIR-NET | Quanta`, description: `${t.name} for CSIR-NET Physical Sciences, explained: ${plural(t.formulas.length, 'formula')}, a solved example${t.demo ? ', a demonstration' : ''} and ${plural(t.questions.length, 'practice question')} with worked answers.`,
    body: `<section class="wrap title">${crumbs(['/', 'CSIR-NET Physics'], [u.path, text(u.name)])}<h1>${text(t.name)}</h1></section>
<div class="wrap study"><article>
${t.demo ? demo(t.demo) : `<div class="stage band">${motion(unitMotion[u.n])}${hush}</div>`}
<nav class="chips" aria-label="On this page">${[['explain', 'Explanation'], ['ideas', 'Key ideas'], ['formulas', 'Formulas'], ['method', 'Method'], ['example', 'Example'], ['try', 'Questions']].map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')}</nav>
<section class="explain" id="explain">${t.lead.map((x) => `<p>${prose(x)}</p>`).join('')}</section>
<section id="ideas"><h2>Key ideas</h2><ul class="ideas">${t.points.map((p) => `<li>${prose(p)}</li>`).join('')}</ul></section>
${(plots[t.slug] ?? []).map(([svg, caption]) => `<figure>${svg}<figcaption>${caption.includes('<') ? caption : prose(caption)}</figcaption></figure>`).join('\n')}
<section id="formulas"><h2>Formulas</h2><dl class="formulas">${t.formulas.map(formula).join('')}</dl></section>
<section id="method"><h2>How to work a problem</h2><ol class="flow">${t.steps.map((x) => `<li><span>${prose(x)}</span></li>`).join('')}</ol></section>
${t.examples.map((e, k) => `<section class="example band"${k ? '' : ' id="example"'}><h2>A solved example</h2><p class="ask">${prose(e.q)}</p><ol>${e.steps.map((x) => `<li>${prose(x)}</li>`).join('')}</ol></section>`).join('')}
<section id="try"><h2>Try ${t.questions.length === 1 ? 'a question' : `${t.questions.length} questions`}</h2><ol class="questions">${t.questions.map(question).join('')}</ol></section>
${outside([t.slug, String(u.n)]).length ? `<section><h2>Free elsewhere</h2>${linkList(outside([t.slug, String(u.n)]).slice(0, 4))}<p class="more"><a href="${exam}/free-resources">All free resources</a></p></section>` : ''}
<p class="finish" hidden><button type="button" class="button" data-done="${t.id}" aria-pressed="false">Mark as done</button></p>
<nav class="near" aria-label="More topics">${near.map((x, k) => (x ? `<a href="${x.t.path}"${k ? ' class="next"' : ''}><span class="soft">${k ? 'Next' : 'Previous'}</span>${text(x.t.name)}</a>` : '<span></span>')).join('')}</nav></article>
<aside><p><a href="${u.path}">${text(u.name)}</a></p><ol>${u.topics.map((x) => `<li><a href="${x.path}" data-topic="${x.id}"${x === t ? ' aria-current="page"' : ''}>${text(x.name)}</a></li>`).join('')}</ol></aside></div>` });
});

/* Formulas, cards, mock test, plan, pattern */
page({ path: `${exam}/formulas`, script: 'formulas', title: 'CSIR-NET Physics formula sheet | Quanta', description: `${formulaCount} formulas for CSIR-NET Physical Sciences on one page, sorted by unit and topic, with search.`,
  body: `<section class="head band moving"><div class="words">${crumbs(['/', 'CSIR-NET Physics'])}<h1>Formula sheet</h1><p class="lead">Every formula on the site, by unit. Print it, or search for one.</p><p class="field" hidden><label for="find">Find a formula</label><input id="find" type="search" autocomplete="off" placeholder="Bragg, entropy, skin depth"></p><p id="none" hidden>Nothing matches that. Try a shorter word.</p></div>${motion('mathematics')}${hush}</section>
<div class="wrap sheet">${units.map((u) => `<section class="u${u.n}"><h2>${text(u.name)}</h2>${u.topics.map((t) => `<div class="group"><h3><a href="${t.path}">${text(t.name)}</a></h3><dl class="formulas">${t.formulas.map(formula).join('')}</dl></div>`).join('')}</section>`).join('')}</div>` });
page({ path: `${exam}/cards`, script: 'cards', title: 'CSIR-NET Physics formula cards | Quanta', description: `${cards.length} flash cards for the formulas and facts CSIR-NET Physical Sciences asks for. Your progress stays on your device.`,
  body: `<section class="head band moving"><div class="words">${crumbs(['/', 'CSIR-NET Physics'])}<h1>Formula cards</h1><p class="lead">Say the answer in your head, then turn the card.</p><p class="field"><label for="deck">Cards from</label><select id="deck"><option value="all">All units</option>${units.filter((u) => cards.some((c) => c.unit === u.n)).map((u) => `<option value="${u.n}">${text(u.name)}</option>`).join('')}</select></p></div>${motion('aptitude')}${hush}</section>
<section class="wrap deck"><button type="button" id="card" hidden aria-live="polite"></button><p class="go" id="rate" hidden><button type="button" class="button" id="knew">I knew it</button><button type="button" class="button quiet" id="again">Show it again</button></p><p id="left" class="soft"></p><p id="empty" hidden>You have put away every card here. <button type="button" class="text" id="reset">Bring them all back</button></p>
<ul id="cards" class="plain-cards">${cards.map((c) => `<li class="u${c.unit}" data-i="${text(c.front)}" data-unit="${c.unit}"><p>${prose(c.front)}</p><p class="m">${math(c.back)}</p></li>`).join('')}</ul></section>` });
page({ path: `${exam}/mock-test`, script: 'mock', title: 'Free CSIR-NET Physics mock test: 75 questions, 3 hours | Quanta', description: 'A full-length CSIR-NET Physical Sciences mock test in your browser, with negative marking, a timer and worked answers. A new paper every Monday.',
  body: `<div id="lobby"><section class="head band moving"><div class="words">${crumbs(['/', 'CSIR-NET Physics'])}<h1>Mock test</h1><p class="lead">A full paper: 75 questions, three hours, 200 marks. Everyone gets the same paper all week, so you can compare scores with friends.</p><p class="go" id="start-row" hidden><button type="button" class="button" id="start">Start the test</button><button type="button" class="button quiet" id="resume" hidden>Go on with your test</button></p><noscript><p>The test needs JavaScript. The questions are also on every topic page.</p></noscript></div>${motion('electronics')}${hush}</section>
<section class="wrap"><h2>Marking</h2>${pattern()}<p class="text-col">You can answer up to the limit in each part. To answer a different question after that, clear one first. The papers are drawn from the ${questions.length} questions on this site, so you may meet some of them again.</p></section>
<section class="wrap" id="past" hidden><h2>Your results</h2><ul id="history"></ul></section></div>
<div id="exam" hidden></div><div id="result" hidden></div>` });
function pattern() { return `<div class="table"><table><thead><tr><th scope="col">Part</th><th scope="col">Questions</th><th scope="col">Answer up to</th><th scope="col">Right</th><th scope="col">Wrong</th><th scope="col">Most marks</th></tr></thead><tbody><tr><th scope="row">A, general aptitude</th><td>20</td><td>15</td><td>+2</td><td>−0.5</td><td>30</td></tr><tr><th scope="row">B, core physics</th><td>25</td><td>20</td><td>+3.5</td><td>−0.875</td><td>70</td></tr><tr><th scope="row">C, advanced physics</th><td>30</td><td>20</td><td>+5</td><td>−1.25</td><td>100</td></tr></tbody></table></div>`; }
page({ path: `${exam}/plan`, script: 'plan', title: 'CSIR-NET Physics study plan maker | Quanta', description: 'Make a weekly CSIR-NET Physics plan from your study hours, weak units and mock test results.',
  body: `<section class="head band moving"><div class="words">${crumbs(['/', 'CSIR-NET Physics'])}<h1>Your week</h1><p class="lead">More time goes to your weak units, to topics you haven’t done and to what you got wrong in mock tests.</p><noscript><p>The planner needs JavaScript.</p></noscript></div>${motion('mechanics')}${hush}</section>
<form class="wrap planner" id="form" hidden><p class="field"><label for="date">Exam date, if you know it</label><input id="date" type="date"></p><p class="field"><label for="hours">Hours a day</label><input id="hours" type="number" min="1" max="14" step="0.5" value="4" inputmode="decimal"></p><fieldset><legend>Weak units</legend>${units.slice(1).map((u) => `<label class="pick u${u.n}"><input type="checkbox" value="${u.n}"><span>${text(u.name)}</span></label>`).join('')}</fieldset></form>
<section class="wrap" id="week" aria-live="polite"></section>` });
page({ path: `${exam}/exam-pattern`, title: 'CSIR-NET Physical Sciences exam pattern and marking | Quanta', description: 'How many questions are in each part of CSIR-NET Physical Sciences, how many to answer, and what a guess is worth.',
  body: `<article class="wrap text-page">${crumbs(['/', 'CSIR-NET Physics'])}<h1>Exam pattern</h1><p class="lead">One paper, three hours, 200 marks. You don’t answer everything: each part sets a limit.</p>${pattern()}<p>Check the information bulletin for your session at <a href="https://csirnet.nta.nic.in">csirnet.nta.nic.in</a> before the exam, because the rules and dates are NTA’s to change.</p>
<h2>What a guess is worth</h2><p>A wrong answer costs a quarter of a right one. With four options, a blind guess gains ${math('1/16')} of a question on average: almost nothing, with plenty of luck either way. Rule out one option and the average rises to ${math('1/6')}. Rule out two and it is ${math('3/8')}. So eliminate first, then decide.</p>
<h2>Habits that save time</h2><ul><li><strong>Go round three times.</strong> Take the instant ones first, then the two-minute ones, then whatever is left.</li><li><strong>Check the units of every option.</strong> Wrong dimensions rule an option out before you calculate anything.</li><li><strong>Try the limits.</strong> Let ${math('m')} → 0, ${math('T')} → ∞ or ${math('v')} → ${math('c')}, and drop the options that misbehave.</li><li><strong>Look for symmetry before integrating.</strong> An odd function over an even range gives zero.</li><li><strong>Keep two numbers ready.</strong> ${math('ħc')} = 197 MeV fm for nuclear estimates, and 1240/λ in nm for a photon’s energy in eV.</li><li><strong>Use kelvin.</strong> The Celsius answer is often sitting among the options.</li></ul></article>` });
const byDemo = Object.fromEntries(units.flatMap((u) => u.topics.filter((t) => t.demo).map((t) => [t.demo, { u, t }])));
page({ path: `${exam}/demos`, title: `${demoCount} physics demonstrations you can move | Quanta`, description: 'Orbits, tunnelling, the Ising magnet, double slits, phonons and more, moving in your browser. Each one opens into a topic with sliders.',
  body: `<section class="wrap head">${crumbs(['/', 'CSIR-NET Physics'])}<h1>Demonstrations</h1><p class="lead">They run live in your browser. Open one to change it with sliders.</p><p><button type="button" class="button quiet" id="all-motion" hidden>Pause them all</button></p><noscript><p>The demonstrations need JavaScript.</p></noscript></section>
<div class="wrap gallery">${units.flatMap((u) => u.topics.filter((t) => t.demo).map((t) => `<div class="u${u.n}">${demo(t.demo, { full: false, link: t.path })}</div>`)).join('')}</div>` });
const named = units.filter((u) => outside([String(u.n)]).length);
page({ path: `${exam}/free-resources`, title: 'Free CSIR-NET Physics resources: lectures, books and papers | Quanta', description: 'Free lectures, textbooks, simulations and official question papers for CSIR-NET Physical Sciences, sorted by unit.',
  body: `<section class="wrap head">${crumbs(['/', 'CSIR-NET Physics'])}<h1>Free resources</h1><p class="lead">Lectures, books and data that cost nothing. They belong to other people, and each link opens their website.</p></section>
<div class="wrap resources"><section><h2>Official papers and syllabus</h2>${linkList(outside(['all']))}</section>${named.map((u) => `<section class="u${u.n}"><h2><a href="${u.path}">${text(u.name)}</a></h2>${linkList(outside([String(u.n), ...u.topics.map((t) => t.slug)]))}</section>`).join('')}</div>` });
page({ path: '/about', title: 'About Quanta', description: 'What Quanta covers, what it leaves out, and how to report a mistake.',
  body: `<article class="wrap text-page"><h1>About Quanta</h1><p class="lead">Quanta is a study site for people preparing for CSIR-NET Physical Sciences. More exams will follow.</p><p>Each of the ${count} topics has an explanation, the ideas to remember, the formulas, a method, a solved example and some questions with worked answers. ${demoCount} topics have a demonstration you can change. It is for revision and practice, and doesn’t replace a textbook.</p><h2>The syllabus</h2><p>The topics follow the CSIR-NET Physical Sciences syllabus, with the core and advanced parts side by side in nine units, and Part A in a unit of its own. The official list is on the <a href="https://csirhrdg.res.in">CSIR HRDG website</a>. If it has something we don’t, tell us.</p><h2>The questions</h2><p>They are practice questions in the style of the exam. They are not copies of past papers.</p><h2>Found a mistake?</h2><p>Write to <a href="mailto:${site.email}">${site.email}</a> with the page and what is wrong, and we’ll correct it.</p><p>Quanta is made by <a href="https://zeromoonlabs.in">ZeroMoon Labs</a>, an independent maker of apps in India. It is not connected with CSIR, UGC or NTA.</p></article>` });
page({ path: '/privacy', title: 'Privacy | Quanta', description: 'What Quanta keeps, where it is kept and how to clear it.',
  body: `<article class="wrap text-page"><h1>Privacy</h1><p class="soft">Last updated ${site.updated}</p><p class="lead">There is no account, and your progress stays in your own browser.</p><h2>What stays on your device</h2><p>Topics you mark as done, cards you put away, test answers and results, your plan, and whether you paused the moving pictures. They are saved in your browser’s storage and are never sent to us. Clearing the site’s data in your browser removes them.</p><h2>What our host sees</h2><p>The site is served by Cloudflare. As with any website, it receives your IP address, browser type and the page you ask for, to deliver pages and stop abuse. We add no analytics and no tracking cookies.</p><h2>Adverts</h2><p>There are no adverts today. We may add some later to pay for the site. If we do, this page will first explain who provides them, what they collect and what choices you have.</p><h2>Contact</h2><p>${site.name} is run by ZeroMoon Labs. Write to <a href="mailto:${site.email}">${site.email}</a>.</p></article>` });
page({ path: '/404', index: false, title: 'Page not found | Quanta', description: 'This page is not here.', body: `<article class="wrap text-page"><h1>This page isn’t here</h1><p class="lead">The address may have a typing mistake, or the page has moved.</p><p class="go"><a class="button" href="/#units">See all the units</a></p></article>` });

writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map((p) => `<url><loc>${site.url}${p}</loc></url>`).join('')}</urlset>\n`);
console.log(`${pages.length + 1} pages, ${questions.length} questions`);
