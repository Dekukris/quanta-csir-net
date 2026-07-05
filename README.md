# Quanta — CSIR-NET Physical Science Companion

A complete offline study app for CSIR-NET Physical Science (+ Part A General Aptitude).
No installation, no internet needed (fonts degrade gracefully offline) — all progress is saved in your browser automatically.

## ▶ How to run
**Just double-click `index.html`** — it opens in your browser and everything works.
(Optional: `powershell -ExecutionPolicy Bypass -File serve.ps1` serves it at http://localhost:8231 if you ever prefer a local server.)

> Tip: always open it in the **same browser** so your streak, test history, coverage and flashcard progress persist.

## 📱 The 4 parts

| Part | What it does |
|---|---|
| **📚 Study Hub** | All 10 units (9 physics + Part A aptitude): concepts, formulas, key graphs, exam pointers. Searchable. |
| **✍️ Practice Arena** | ① PYQ bank — 115 exam-pattern MCQs (2021–2025) with instant answer + explanation, filterable by year/unit/section. ② **Weekly Mock Test** — full 3-hour CSIR-NET format (20A+25B+30C, 200 marks, real negative marking & best-of scoring). A fresh paper is auto-generated every Monday. |
| **🃏 Flashcards** | 80 must-know formulas with flip animation, unit filter, shuffle, and "known" tracking. Keyboard: ← → to move, Space to flip. |
| **🎯 Tracker** | ① Exam countdown + topic-by-topic syllabus coverage. ② **Smart routine maker** — builds a weekly plan from your hours/weak units, and *re-balances automatically* around your mock-test accuracy every time you regenerate. ③ Motivational quotes + 18 exam shortcut tricks. |

Plus: dashboard with streak tracking, weak-unit radar, quote of the day, dark/light themes.

## ➕ Adding more content (everything is plain data)
- **Questions** → `js/data-questions.js`: add objects to `QBANK`. More questions = more weekly-test variety.
- **Theory/formulas** → `js/data-theory.js` (`THEORY`): topics also feed the coverage checklist automatically.
- **Flashcards / quotes / tricks** → `js/data-misc.js`.

## 📲 Get it on your phone / make an APK
The app is a PWA (manifest.json + sw.js + icons included), so:

1. **Host it free (one time):** go to <https://app.netlify.com/drop> and drag the whole `CSIR-NET-Prep-App` folder onto the page (free account, takes 2 minutes). You get a link like `https://quanta-xyz.netlify.app`.
2. **Easiest install (no APK needed):** open that link in Chrome on any Android phone → menu ⋮ → **"Add to Home screen" / "Install app"**. It installs with the Ψ icon, opens fullscreen, and works offline.
3. **Real APK file:** go to <https://www.pwabuilder.com>, paste your Netlify link, click **Package for Stores → Android**, and download. You get an `.apk` you can share on WhatsApp/Drive (friends must allow "Install unknown apps") plus an `.aab` if you ever want the Play Store.

Note: progress (streak, scores, coverage) is stored per device/browser.

## 🔄 Reset all progress
Open browser DevTools console and run:
`Object.keys(localStorage).filter(k=>k.startsWith('cnp_')).forEach(k=>localStorage.removeItem(k))`
