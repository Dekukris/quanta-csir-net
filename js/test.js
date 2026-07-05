/* ═══════ Quanta — Weekly Mock Test Engine (CSIR-NET format) ═══════
   Part A: 20 Qs, best 15, +2 / −0.5
   Part B: 25 Qs, best 20, +3.5 / −0.875
   Part C: 30 Qs, best 20, +5 / −1.25          Total 200 marks, 3 hours */

const TEST_CFG = {
  A: { count: 20, attempt: 15, plus: 2,   minus: 0.5   },
  B: { count: 25, attempt: 20, plus: 3.5, minus: 0.875 },
  C: { count: 30, attempt: 20, plus: 5,   minus: 1.25  }
};
const TEST_SECONDS = 3 * 60 * 60;

let T = null; // active test state

/* ── weekly paper generation (seeded by ISO week) ── */
function generatePaper(){
  const rng = mulberry32(weekSeed());
  const pick = (sec, n) => {
    const pool = QBANK.filter(q => q.sec === sec);
    // seeded shuffle
    const arr = [...pool];
    for (let i = arr.length-1; i > 0; i--) { const j = Math.floor(rng()*(i+1)); [arr[i],arr[j]] = [arr[j],arr[i]]; }
    // if bank smaller than needed, cycle (keeps app functional as bank grows)
    const out = [];
    for (let i = 0; i < n; i++) out.push(arr[i % arr.length]);
    return out;
  };
  return [ ...pick("A", TEST_CFG.A.count), ...pick("B", TEST_CFG.B.count), ...pick("C", TEST_CFG.C.count) ];
}

/* ── lobby ── */
function renderTestLobby(){
  const w = isoWeek();
  $("#weekLabel").textContent = `Week ${w.week}, ${w.year} — paper refreshes every Monday. Same paper all week: compare with friends!`;
  const hist = LS.get("tests", []);
  $("#testHistory").innerHTML = hist.length
    ? hist.slice().reverse().map(h => `
        <div class="hist-item">
          <span>${esc(h.name)} · <span class="muted">${h.date}</span></span>
          <b class="${h.score >= 100 ? "good" : ""}">${h.score.toFixed(1)} / 200</b>
        </div>`).join("")
    : `<p class="muted small">No attempts yet. Your scores will appear here and feed the AI routine maker.</p>`;
}
$("#startTestBtn").onclick = () => {
  const name = $("#testName").value.trim();
  if (!name) { $("#testName").focus(); $("#testName").placeholder = "⚠ Please enter your name first!"; return; }
  LS.set("userName", name);
  startTest(name);
};

/* ── test lifecycle ── */
function startTest(name){
  const paper = generatePaper();
  T = {
    name, paper,
    answers: new Array(paper.length).fill(null),
    marked: new Array(paper.length).fill(false),
    seen: new Array(paper.length).fill(false),
    cur: 0,
    endAt: Date.now() + TEST_SECONDS*1000
  };
  $("#tCandidate").textContent = name;
  const w = isoWeek();
  $("#tPaper").textContent = `CSIR-NET Physical Science · Mock Paper W${w.week}-${w.year}`;
  $("#testOverlay").classList.remove("hidden");
  document.body.style.overflow = "hidden";
  buildSections(); buildPalette(); gotoQ(0);
  T.timer = setInterval(tickTimer, 500);
  tickTimer();
}
function secOf(i){ return i < 20 ? "A" : i < 45 ? "B" : "C"; }
function secStart(s){ return s === "A" ? 0 : s === "B" ? 20 : 45; }

function tickTimer(){
  const left = Math.max(0, Math.round((T.endAt - Date.now())/1000));
  const h = String(Math.floor(left/3600)).padStart(2,"0"),
        m = String(Math.floor(left%3600/60)).padStart(2,"0"),
        s = String(left%60).padStart(2,"0");
  const el = $("#tTimer");
  el.textContent = `${h}:${m}:${s}`;
  el.classList.toggle("danger", left < 600);
  if (left <= 0) submitTest(true);
}

function buildSections(){
  $("#tSections").innerHTML = ["A","B","C"].map(s =>
    `<button class="sec-btn" data-sec="${s}">Part ${s} <span class="muted">(${TEST_CFG[s].count})</span></button>`).join("");
  $$("#tSections .sec-btn").forEach(b => b.onclick = () => gotoQ(secStart(b.dataset.sec)));
}
function buildPalette(){
  let html = "";
  [["A",0,20],["B",20,45],["C",45,75]].forEach(([s,from,to]) => {
    html += `<div class="pal-sec-label">Part ${s}</div><div class="pal-grid">`;
    for (let i = from; i < to; i++)
      html += `<button class="pal-btn" data-q="${i}">${i-from+1}</button>`;
    html += `</div>`;
  });
  $("#tPalette").innerHTML = html;
  $$(".pal-btn").forEach(b => b.onclick = () => gotoQ(+b.dataset.q));
}
function paintPalette(){
  $$(".pal-btn").forEach(b => {
    const i = +b.dataset.q;
    b.className = "pal-btn" +
      (T.answers[i] !== null ? " ans" : T.marked[i] ? "" : T.seen[i] ? " seen" : "") +
      (T.marked[i] ? " mark" : "") + (i === T.cur ? " cur" : "");
  });
  $$("#tSections .sec-btn").forEach(b => b.classList.toggle("active", b.dataset.sec === secOf(T.cur)));
}

function gotoQ(i){
  T.cur = i; T.seen[i] = true;
  const q = T.paper[i];
  const s = secOf(i), cfg = TEST_CFG[s];
  const attempted = T.answers.filter((a,j) => a !== null && secOf(j) === s).length;
  $("#tQuestion").innerHTML = `
    <div class="tq-meta">
      <span>Part ${s} · Question ${i - secStart(s) + 1} of ${cfg.count} · +${cfg.plus} / −${cfg.minus}</span>
      <span>${attempted}/${cfg.attempt} attempted in Part ${s}${attempted > cfg.attempt ? " ⚠ only best "+cfg.attempt+" count" : ""}</span>
    </div>
    <p class="tq-text">${esc(q.q)}</p>
    <div class="opt-list">${q.opts.map((o,k) =>
      `<button class="opt ${T.answers[i]===k ? "sel" : ""}" data-k="${k}">${String.fromCharCode(65+k)}. ${esc(o)}</button>`).join("")}
    </div>`;
  $$("#tQuestion .opt").forEach(b => b.onclick = () => {
    T.answers[i] = (T.answers[i] === +b.dataset.k) ? null : +b.dataset.k;   // click again to deselect
    gotoQ(i);
  });
  paintPalette();
}
$("#tPrevQ").onclick = () => gotoQ(Math.max(0, T.cur-1));
$("#tNextQ").onclick = () => gotoQ(Math.min(T.paper.length-1, T.cur+1));
$("#tMark").onclick = () => { T.marked[T.cur] = !T.marked[T.cur]; paintPalette(); };
$("#tClear").onclick = () => { T.answers[T.cur] = null; gotoQ(T.cur); };
$("#tSubmit").onclick = () => {
  const un = T.answers.filter(a => a === null).length;
  if (confirm(`Submit test? ${T.paper.length - un} answered, ${un} unanswered.`)) submitTest(false);
};

/* ── scoring: per section, take the BEST `attempt` answered questions ── */
function submitTest(auto){
  clearInterval(T.timer);
  const perSec = {}, unitStats = {};
  let total = 0;
  ["A","B","C"].forEach(s => {
    const cfg = TEST_CFG[s];
    const marks = [];
    let correct = 0, wrong = 0;
    T.paper.forEach((q,i) => {
      if (secOf(i) !== s || T.answers[i] === null) return;
      const ok = T.answers[i] === q.ans;
      marks.push(ok ? cfg.plus : -cfg.minus);
      ok ? correct++ : wrong++;
      const u = q.unit;
      unitStats[u] = unitStats[u] || {c:0,t:0};
      unitStats[u].t++; if (ok) unitStats[u].c++;
    });
    marks.sort((a,b) => b-a);
    const counted = marks.slice(0, cfg.attempt);
    const secScore = counted.reduce((x,y) => x+y, 0);
    perSec[s] = { score: secScore, max: cfg.attempt*cfg.plus, correct, wrong, attempted: marks.length };
    total += secScore;
  });
  total = Math.max(0, Math.round(total*100)/100);

  const w = isoWeek();
  const rec = {
    name: T.name, date: new Date().toLocaleDateString("en-IN"),
    week: `W${w.week}-${w.year}`, score: total, perSec, unitStats
  };
  const hist = LS.get("tests", []);
  hist.push(rec); LS.set("tests", hist);

  $("#testOverlay").classList.add("hidden");
  showResult(rec, auto);
}

function showResult(r, auto){
  const pctBar = (u) => {
    const s = r.unitStats[u];
    return s && s.t ? Math.round(s.c/s.t*100) : null;
  };
  const unitRows = Object.keys(r.unitStats).map(u => {
    const p = pctBar(u), s = r.unitStats[u];
    return `<div class="unit-acc-row"><span style="width:220px">${unitIcon(+u)} ${esc(unitName(+u).split("(")[0].trim())}</span>
      <div class="mini-bar"><div class="mini-bar-fill" style="width:${p}%"></div></div>
      <b style="width:90px;text-align:right">${s.c}/${s.t} (${p}%)</b></div>`;
  }).join("");
  const verdict = r.score >= 120 ? "🏆 JRF territory — outstanding!"
                : r.score >= 95  ? "🎉 Above typical NET cut-off. Keep pushing!"
                : r.score >= 70  ? "💪 Solid base — target your weak units next week."
                : "🌱 Every expert was once here. Review, revise, retake.";
  $("#resultWrap").innerHTML = `
    <div class="card result-hero">
      ${auto ? '<p class="muted small">⏰ Time up — auto-submitted</p>' : ""}
      <h1>${esc(r.name)}, your score</h1>
      <div class="result-score">${r.score.toFixed(1)} / 200</div>
      <p class="muted">${verdict}</p>
    </div>
    <div class="result-grid">
      ${["A","B","C"].map(s => `<div class="card">
        <span class="muted small">Part ${s}</span>
        <b>${r.perSec[s].score.toFixed(1)}</b>
        <span class="muted small">of ${r.perSec[s].max} · ✓${r.perSec[s].correct} ✗${r.perSec[s].wrong}</span>
      </div>`).join("")}
    </div>
    <div class="card">
      <h3>📊 Unit-wise accuracy <span class="muted small">(feeds your AI routine)</span></h3>
      ${unitRows || '<p class="muted small">No questions attempted.</p>'}
    </div>
    <div class="result-actions">
      <button class="btn btn-grad" id="resClose">Back to Practice Arena</button>
      <button class="btn btn-soft" id="resRoutine">Update my routine →</button>
    </div>`;
  $("#resultOverlay").classList.remove("hidden");
  const close = () => { $("#resultOverlay").classList.add("hidden"); document.body.style.overflow = ""; renderTestLobby(); renderDashboard(); };
  $("#resClose").onclick = close;
  $("#resRoutine").onclick = () => { close(); showView("tracker"); activateTab("trackerTabs","routine"); generateRoutine(); };
}

renderTestLobby();
