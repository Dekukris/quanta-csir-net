/* ═══════ Quanta — Tracker: countdown, coverage, adaptive routine, motivation ═══════ */

/* ── countdown ── */
function renderCountdown(){
  const saved = LS.get("examDate", null);
  if (saved) $("#examDate").value = saved;
  const days = daysToExam();
  if (days === null) {
    $("#countBig").textContent = "—";
    $("#countSub").textContent = "Pick your exam date above to start the countdown.";
  } else if (days < 0) {
    $("#countBig").innerHTML = "🎓";
    $("#countSub").textContent = "Exam day has passed — set the next attempt's date!";
  } else {
    const weeks = Math.floor(days/7);
    $("#countBig").innerHTML = `${days} <span>days</span>`;
    $("#countSub").textContent = `≈ ${weeks} weeks · ${weeks} weekly mocks still possible · coverage ${coveragePct()}%`;
  }
  const pct = coveragePct();
  $("#coverPct").textContent = pct + "%";
  $("#coverRing").style.strokeDashoffset = 326.7 * (1 - pct/100);
}
$("#examDate").onchange = e => { LS.set("examDate", e.target.value); renderCountdown(); renderDashboard(); };

/* ── syllabus coverage checklist (topics come from THEORY) ── */
function renderCoverage(){
  const done = LS.get("coverage", {});
  $("#coverageList").innerHTML = THEORY.map(u => {
    const ok = u.topics.filter((t,i) => done[u.id+"_"+i]).length;
    const pct = Math.round(ok/u.topics.length*100);
    return `<div class="cover-unit" data-u="${u.id}">
      <button class="cover-unit-head">
        <span>${u.icon} ${esc(u.name)}</span>
        <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%"></div></div>
        <span class="pct">${pct}%</span>
      </button>
      <div class="cover-topics">
        ${u.topics.map((t,i) => `
          <label class="cover-topic ${done[u.id+"_"+i] ? "done":""}">
            <input type="checkbox" data-k="${u.id}_${i}" ${done[u.id+"_"+i] ? "checked":""}> ${esc(t.t)}
          </label>`).join("")}
      </div>
    </div>`;
  }).join("");
  $$(".cover-unit-head").forEach(h => h.onclick = () => h.parentElement.classList.toggle("open"));
  $$(".cover-topic input").forEach(cb => cb.onchange = () => {
    const d = LS.get("coverage", {});
    d[cb.dataset.k] = cb.checked; LS.set("coverage", d);
    renderCoverage(); renderCountdown(); renderDashboard();
    // keep open state of the unit the user is working in
    const unit = cb.closest(".cover-unit");
    if (unit) $(`.cover-unit[data-u="${unit.dataset.u}"]`)?.classList.add("open");
  });
}

/* ── AI routine maker ── */
const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function initRoutineUI(){
  const weak = LS.get("weakUnits", []);
  $("#rWeak").innerHTML = THEORY.filter(u=>u.id!==0).map(u =>
    `<button class="weak-pick ${weak.includes(u.id)?"on":""}" data-u="${u.id}">${u.icon} ${esc(u.name.split("&")[0].trim())}</button>`).join("");
  $$(".weak-pick").forEach(b => b.onclick = () => {
    b.classList.toggle("on");
    LS.set("weakUnits", $$(".weak-pick.on").map(x=>+x.dataset.u));
  });
  $("#rHours").value = LS.get("routineHours", 6);
  $("#genRoutine").onclick = generateRoutine;
  const saved = LS.get("routine", null);
  if (saved) renderRoutine(saved);
}

function generateRoutine(){
  const hours = Math.min(14, Math.max(2, +$("#rHours").value || 6));
  LS.set("routineHours", hours);
  const weak = LS.get("weakUnits", []);
  const acc = unitAccuracy();
  const done = LS.get("coverage", {});
  const adaptations = [];

  // weight every physics unit
  const units = THEORY.filter(u => u.id !== 0).map(u => {
    let w = 1;
    if (weak.includes(u.id)) { w += 1.2; }
    const a = acc[u.id];
    if (a && a.t >= 2) {
      const p = a.c/a.t;
      if (p < 0.4) { w += 1.5; adaptations.push(`${u.icon} low mock accuracy (${Math.round(p*100)}%) → extra slots`); }
      else if (p < 0.6) w += 0.8;
      else if (p > 0.8) { w -= 0.4; adaptations.push(`${u.icon} strong (${Math.round(p*100)}%) → maintenance only`); }
    }
    const covered = u.topics.filter((t,i)=>done[u.id+"_"+i]).length / u.topics.length;
    if (covered < 0.3) w += 0.6;                    // barely started units get priority
    if (covered === 1) { w -= 0.5; }                // finished units → revision weight only
    return { u, w: Math.max(w, 0.3) };
  }).sort((a,b) => b.w - a.w);
  if (weak.length) adaptations.push(`self-marked weak: ${weak.map(unitIcon).join(" ")} → boosted`);

  // fixed daily anchors
  const aptMin = hours >= 5 ? 0.5 : 0.5;            // daily aptitude
  const revMin = hours >= 6 ? 1 : 0.5;              // daily flashcard revision
  const deepHours = Math.max(1, hours - aptMin - revMin);

  // build a queue of unit slots proportional to weight (6 study days × ~2 slots)
  const slotCount = 6 * (deepHours >= 4 ? 2 : deepHours >= 2 ? 2 : 1);
  const totalW = units.reduce((s,x)=>s+x.w, 0);
  const queue = [];
  units.forEach(x => {
    const n = Math.max(1, Math.round(slotCount * x.w / totalW));
    for (let i=0;i<n;i++) queue.push(x.u);
  });
  // interleave: avoid the same unit twice in a day
  const routine = DAYS.map((day, di) => {
    if (day === "Sunday")
      return { day, slots: [
        { cls:"mock", label:"📝 Weekly Mock Test", sub:"3 hrs, full CSIR-NET format (Practice Arena)" },
        { cls:"rev",  label:"🔍 Mock Analysis", sub:"1 hr — every wrong answer gets a written reason" },
        { cls:"rev",  label:"🃏 Weak-formula flashcards", sub:"30 min" }
      ]};
    const slots = [];
    const perSlot = (deepHours / (deepHours >= 2 ? 2 : 1));
    for (let k = 0; k < (deepHours >= 2 ? 2 : 1); k++) {
      const u = queue[(di*2 + k) % queue.length];
      slots.push({ cls:"", label:`${u.icon} ${u.name.split("(")[0].trim()}`, sub:`${perSlot.toFixed(1)} hr deep study — theory + 10 PYQs` });
    }
    slots.push({ cls:"apt", label:"🧠 Part A drill", sub:"30 min speed practice" });
    slots.push({ cls:"rev", label:"🃏 Flashcards", sub:`${revMin*60} min recall` });
    return { day, slots };
  });

  const plan = { hours, made: new Date().toLocaleDateString("en-IN"), adaptations, routine };
  LS.set("routine", plan);
  renderRoutine(plan);
}

function renderRoutine(plan){
  $("#routineNote").textContent = plan.adaptations.length
    ? `🤖 Adapted on ${plan.made}: ` + plan.adaptations.join(" · ")
    : `🤖 Generated ${plan.made}. Take weekly mocks — the routine re-balances around your accuracy automatically on each update.`;
  $("#routineOut").innerHTML = plan.routine.map(d => `
    <div class="card routine-day">
      <h4>${d.day}</h4>
      <div class="slot-row">${d.slots.map(s =>
        `<div class="slot ${s.cls}">${esc(s.label)}<small>${esc(s.sub)}</small></div>`).join("")}</div>
    </div>`).join("");
}

/* ── motivation & tricks ── */
function randQuote(){
  const i = Math.floor(Math.random()*QUOTES.length);
  $("#bigQuote").textContent = QUOTES[i].q;
  $("#bigQuoteBy").textContent = "— " + QUOTES[i].by;
}
$("#newQuote").onclick = randQuote;
function renderTricks(){
  $("#trickList").innerHTML = TRICKS.map(t =>
    `<div class="trick-card"><h4>${esc(t.t)}</h4><p>${esc(t.d)}</p></div>`).join("");
}

/* init */
renderCountdown();
renderCoverage();
initRoutineUI();
randQuote();
renderTricks();
