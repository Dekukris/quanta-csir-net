/* ═══════ Quanta — Core App: nav, dashboard, study hub, PYQ, flashcards ═══════ */

/* ── tiny helpers ── */
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];
const LS = {
  get(k, d) { try { const v = localStorage.getItem("cnp_"+k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem("cnp_"+k, JSON.stringify(v)); }
};
const esc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const unitName = id => (THEORY.find(u => u.id === id) || {}).name || "—";
const unitIcon = id => (THEORY.find(u => u.id === id) || {}).icon || "•";

/* ── seeded RNG (weekly paper) ── */
function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function isoWeek(d=new Date()){
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (date.getUTCDay()+6)%7;
  date.setUTCDate(date.getUTCDate()-dayNum+3);
  const firstThu = new Date(Date.UTC(date.getUTCFullYear(),0,4));
  const week = 1+Math.round(((date-firstThu)/86400000-3+((firstThu.getUTCDay()+6)%7))/7);
  return { year: date.getUTCFullYear(), week };
}
function weekSeed(){ const w = isoWeek(); return w.year*100 + w.week; }

/* ── navigation ── */
function showView(name){
  $$(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.view === name));
  $$(".view").forEach(v => v.classList.toggle("active", v.id === "view-"+name));
  if (name === "home") renderDashboard();
  if (name === "tracker") { renderCoverage(); renderCountdown(); }
  window.scrollTo({top:0});
}
$$(".nav-btn").forEach(b => b.onclick = () => showView(b.dataset.view));
$$("[data-goto]").forEach(el => el.addEventListener("click", () => {
  showView(el.dataset.goto);
  if (el.dataset.tab) activateTab(el.dataset.goto === "practice" ? "practiceTabs" : "trackerTabs", el.dataset.tab);
}));

/* ── tabs ── */
function activateTab(tabsId, tab){
  const tabs = $("#"+tabsId);
  $$(".tab", tabs).forEach(t => t.classList.toggle("active", t.dataset.tab === tab));
  const paneRoot = tabs.parentElement;
  $$(".tab-pane", paneRoot).forEach(p => p.classList.toggle("active", p.id === "pane-"+tab));
}
$$("#practiceTabs .tab").forEach(t => t.onclick = () => activateTab("practiceTabs", t.dataset.tab));
$$("#trackerTabs .tab").forEach(t => t.onclick = () => activateTab("trackerTabs", t.dataset.tab));

/* ── theme ── */
function applyTheme(){ document.body.classList.toggle("light", LS.get("theme","dark") === "light");
  $("#themeToggle").textContent = LS.get("theme","dark") === "light" ? "🌙 Dark mode" : "☀️ Light mode"; }
$("#themeToggle").onclick = () => { LS.set("theme", LS.get("theme","dark") === "light" ? "dark" : "light"); applyTheme(); };
applyTheme();

/* ── streak ── */
(function trackStreak(){
  const today = new Date().toISOString().slice(0,10);
  const last = LS.get("lastOpen", null);
  let streak = LS.get("streak", 0);
  if (last !== today) {
    const y = new Date(Date.now()-86400000).toISOString().slice(0,10);
    streak = (last === y) ? streak+1 : 1;
    LS.set("streak", streak); LS.set("lastOpen", today);
  }
  $("#streakCount").textContent = streak;
})();

/* ═══════════ DASHBOARD ═══════════ */
function coveragePct(){
  const done = LS.get("coverage", {});
  let total = 0, ok = 0;
  THEORY.forEach(u => u.topics.forEach((t,i) => { total++; if (done[u.id+"_"+i]) ok++; }));
  return total ? Math.round(ok/total*100) : 0;
}
function daysToExam(){
  const d = LS.get("examDate", null);
  if (!d) return null;
  return Math.ceil((new Date(d) - new Date().setHours(0,0,0,0)) / 86400000);
}
function unitAccuracy(){       // from all test attempts
  const hist = LS.get("tests", []);
  const agg = {};
  hist.forEach(h => Object.entries(h.unitStats || {}).forEach(([u,s]) => {
    agg[u] = agg[u] || {c:0,t:0}; agg[u].c += s.c; agg[u].t += s.t;
  }));
  return agg;
}
function renderDashboard(){
  const name = LS.get("userName","");
  $("#greeting").textContent = name ? `Hello, ${name}! 👋` : "Hello, Aspirant! 👋";
  $("#todayLine").textContent = new Date().toLocaleDateString("en-IN",{weekday:"long", day:"numeric", month:"long", year:"numeric"}) + " · Every day counts.";

  const days = daysToExam();
  $("#dashDays").textContent = days === null ? "—" : Math.max(days,0);
  $("#dashExamDate").textContent = days === null ? "Set your exam date in the Tracker →" :
    "Exam: " + new Date(LS.get("examDate")).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
  const ringMax = 365, off = days === null ? 326.7 : 326.7 * Math.min(Math.max(days,0),ringMax)/ringMax;
  $("#dashRing").style.strokeDashoffset = off;

  const pct = coveragePct();
  $("#dashCoverBar").style.width = pct+"%";
  $("#dashCoverText").textContent = `Syllabus coverage: ${pct}%`;

  const qi = Math.floor(Date.now()/86400000) % QUOTES.length;
  $("#dashQuote").textContent = QUOTES[qi].q;
  $("#dashQuoteBy").textContent = "— " + QUOTES[qi].by;

  const hist = LS.get("tests", []);
  $("#dashTests").textContent = hist.length;
  $("#dashBest").textContent = hist.length ? "Best: " + Math.max(...hist.map(h=>h.score)).toFixed(1) + "/200" : "Best: —";

  const known = LS.get("knownCards", {});
  $("#dashCards").textContent = Object.values(known).filter(Boolean).length;
  $("#dashCardsTotal").textContent = "of " + FLASHCARDS.length + " total";

  const acc = unitAccuracy();
  const rows = Object.entries(acc).filter(([,s])=>s.t>=2)
    .map(([u,s]) => ({u:+u, pct: Math.round(s.c/s.t*100)}))
    .sort((a,b)=>a.pct-b.pct).slice(0,4);
  $("#dashWeak").innerHTML = rows.length ? rows.map(r =>
    `<div class="weak-item"><span>${unitIcon(r.u)} ${esc(unitName(r.u)).split("(")[0]}</span>
     <div class="mini-bar"><div class="mini-bar-fill" style="width:${r.pct}%"></div></div><b>${r.pct}%</b></div>`).join("")
    : `<p class="muted small">Take a mock test to discover your weak units.</p>`;
}

/* ═══════════ STUDY HUB ═══════════ */
function renderUnitGrid(filter=""){
  const grid = $("#unitGrid");
  const f = filter.trim().toLowerCase();
  grid.innerHTML = THEORY.map(u => {
    if (f) {
      const hay = JSON.stringify(u).toLowerCase();
      if (!hay.includes(f)) return "";
    }
    const nf = u.topics.reduce((n,t)=>n+(t.formulas||[]).length,0);
    return `<div class="unit-card" data-unit="${u.id}" style="--uc:${u.color}">
      <span class="unit-ico">${u.icon}</span>
      <h3>Unit ${u.code} · ${esc(u.name)}</h3>
      <p>${esc(u.about.slice(0,110))}…</p>
      <div class="unit-meta"><span>📖 ${u.topics.length} topics</span><span>🧮 ${nf} formulas</span></div>
    </div>`;
  }).join("");
  $$(".unit-card", grid).forEach(c => c.onclick = () => openUnit(+c.dataset.unit));
}
function openUnit(id){
  const u = THEORY.find(x => x.id === id);
  $("#unitGrid").classList.add("hidden");
  const det = $("#unitDetail");
  det.classList.remove("hidden");
  det.innerHTML = `
    <div class="back-row"><button class="btn btn-soft" id="backUnits">← All units</button></div>
    <h2 style="margin-bottom:6px">${u.icon} Unit ${u.code} — ${esc(u.name)}</h2>
    <p class="muted" style="margin-bottom:20px">${esc(u.about)}</p>
    ${u.topics.map((t,i) => `
      <div class="topic-block ${i===0?"open":""}">
        <button class="topic-head">${esc(t.t)} <span class="topic-caret">▶</span></button>
        <div class="topic-body">
          <ul class="concept-list">${t.pts.map(p=>`<li>${esc(p)}</li>`).join("")}</ul>
          ${(t.formulas||[]).length ? `<div class="formula-grid">${t.formulas.map(fm=>`
            <div class="formula-card"><div class="f-name">${esc(fm.n)}</div>
            <div class="f-expr">${esc(fm.f)}</div>${fm.note?`<div class="f-note">${esc(fm.note)}</div>`:""}</div>`).join("")}</div>` : ""}
        </div>
      </div>`).join("")}
    ${(u.graphs||[]).length ? `<h3 class="section-title">📈 Key Graphs</h3>
      <div class="graph-row">${u.graphs.map(g=>`<div class="graph-card">${g.svg}<div class="g-cap">${esc(g.cap)}</div></div>`).join("")}</div>` : ""}
  `;
  $("#backUnits").onclick = () => { det.classList.add("hidden"); $("#unitGrid").classList.remove("hidden"); };
  $$(".topic-head", det).forEach(h => h.onclick = () => h.parentElement.classList.toggle("open"));
  window.scrollTo({top:0});
}
$("#studySearch").addEventListener("input", e => {
  $("#unitDetail").classList.add("hidden"); $("#unitGrid").classList.remove("hidden");
  renderUnitGrid(e.target.value);
});
renderUnitGrid();

/* ═══════════ PYQ BANK ═══════════ */
function initPyqFilters(){
  const years = [...new Set(QBANK.map(q=>q.year))].sort((a,b)=>b-a);
  $("#pyqYear").innerHTML = `<option value="all">All Years (2021–2025)</option>` +
    years.map(y=>`<option value="${y}">${y}</option>`).join("");
  $("#pyqUnit").innerHTML = `<option value="all">All Units</option>` +
    THEORY.map(u=>`<option value="${u.id}">${u.icon} ${esc(u.name)}</option>`).join("");
  ["pyqYear","pyqUnit","pyqSec"].forEach(id => $("#"+id).onchange = renderPyq);
}
function renderPyq(){
  const y = $("#pyqYear").value, u = $("#pyqUnit").value, s = $("#pyqSec").value;
  const list = QBANK.filter(q =>
    (y==="all" || q.year===+y) && (u==="all" || q.unit===+u) && (s==="all" || q.sec===s));
  $("#pyqCount").textContent = list.length + " questions";
  $("#pyqList").innerHTML = list.map(q => `
    <div class="card pyq-item" data-qid="${q.id}">
      <div class="pyq-top">
        <span class="chip sec-${q.sec}">Part ${q.sec}</span>
        <span class="chip">${q.year}</span>
        <span class="chip">${unitIcon(q.unit)} ${esc(unitName(q.unit).split("(")[0].trim())}</span>
      </div>
      <p class="pyq-q">${esc(q.q)}</p>
      <div class="opt-list">${q.opts.map((o,i)=>`<button class="opt" data-i="${i}">${String.fromCharCode(65+i)}. ${esc(o)}</button>`).join("")}</div>
      <div class="pyq-exp hidden"><b>✔ Answer: ${String.fromCharCode(65+q.ans)}.</b> ${esc(q.exp)}</div>
    </div>`).join("");
  $$(".pyq-item").forEach(item => {
    const q = QBANK.find(x => x.id === item.dataset.qid);
    $$(".opt", item).forEach(btn => btn.onclick = () => {
      if (item.dataset.done) return;
      item.dataset.done = "1";
      const i = +btn.dataset.i;
      btn.classList.add(i === q.ans ? "correct" : "wrong");
      if (i !== q.ans) $$(".opt", item)[q.ans].classList.add("reveal");
      $(".pyq-exp", item).classList.remove("hidden");
    });
  });
}
initPyqFilters();
renderPyq();

/* ═══════════ FLASHCARDS ═══════════ */
let deck = [], deckPos = 0;
function initFlash(){
  $("#flashUnit").innerHTML = `<option value="all">All Units</option>` +
    THEORY.filter(u=>FLASHCARDS.some(c=>c.u===u.id))
      .map(u=>`<option value="${u.id}">${u.icon} ${esc(u.name)}</option>`).join("");
  $("#flashUnit").onchange = buildDeck;
  $("#flashcard").onclick = () => $("#flashcard").classList.toggle("flipped");
  $("#flashPrev").onclick = () => moveCard(-1);
  $("#flashNext").onclick = () => moveCard(1);
  $("#flashShuffle").onclick = () => { buildDeck(true); };
  $("#flashKnow").onclick = () => markCard(true);
  $("#flashDont").onclick = () => markCard(false);
  buildDeck();
}
function cardKey(c){ return c.u + "|" + c.f; }
function buildDeck(shuffle=false){
  const u = $("#flashUnit").value;
  deck = FLASHCARDS.filter(c => u==="all" || c.u===+u);
  if (shuffle) for (let i=deck.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [deck[i],deck[j]]=[deck[j],deck[i]]; }
  deckPos = 0; showCard();
}
function showCard(){
  if (!deck.length) return;
  const c = deck[deckPos];
  const known = LS.get("knownCards", {});
  $("#flashcard").classList.remove("flipped");
  $("#flashcard").classList.toggle("known", !!known[cardKey(c)]);
  setTimeout(() => {
    $("#flashFront").textContent = c.f;
    $("#flashBack").textContent = c.b;
    $("#flashTagF").textContent = $("#flashTagB").textContent =
      unitIcon(c.u) + " " + unitName(c.u).split("(")[0].trim() + (known[cardKey(c)] ? "  ·  ✓ known" : "");
  }, $("#flashcard").classList.contains("flipped") ? 200 : 0);
  $("#flashBar").style.width = ((deckPos+1)/deck.length*100) + "%";
  const kn = deck.filter(c=>known[cardKey(c)]).length;
  $("#flashMeta").textContent = `Card ${deckPos+1} of ${deck.length} · ${kn} mastered in this deck`;
}
function moveCard(d){ if(!deck.length) return; deckPos = (deckPos + d + deck.length) % deck.length; showCard(); }
function markCard(know){
  const known = LS.get("knownCards", {});
  known[cardKey(deck[deckPos])] = know;
  LS.set("knownCards", known);
  moveCard(1);
}
initFlash();

/* keyboard shortcuts for flashcards */
document.addEventListener("keydown", e => {
  if (!$("#view-flash").classList.contains("active")) return;
  if (e.target.tagName === "INPUT") return;
  if (e.key === "ArrowRight") moveCard(1);
  if (e.key === "ArrowLeft") moveCard(-1);
  if (e.key === " ") { e.preventDefault(); $("#flashcard").classList.toggle("flipped"); }
});

renderDashboard();
