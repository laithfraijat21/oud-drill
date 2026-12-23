// Oud Drill — daily session (2 / 5 / 20 minutes) and the Pieces tab.
(() => {
  "use strict";
  const PZ = window.OUD_PIECES, O = window.OUD, $ = (id) => document.getElementById(id);
  const { store, MAQAMAT, MAQAM_TESTS, parsePiece, calibrate } = PZ;
  const playPiece = (...a) => PZ.playPiece(...a);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => O.todayKey();

  // ---------- course data (imported by the user; not part of the public page) ----------
  const course = () => store.get("course", null);
  function allPieces() {
    const c = course(), latest = c?.latestLesson ?? 99;
    const tests = MAQAM_TESTS.filter((t) => !c || t.lesson <= latest).map((t) => ({ ...t, kind: "maqam" }));
    const cp = (c?.pieces || []).map((p) => ({ ...p, kind: "course" }));
    return { tests, cp, latest, c };
  }
  function studiedMaqamat() {
    const { tests, cp } = allPieces(), s = new Set(tests.map((t) => t.maqam));
    cp.forEach((p) => p.maqam && s.add(p.maqam));
    return [...s];
  }
  const rand = (a) => a[Math.floor(Math.random() * a.length)];
  function weighted(items, w) { const ws = items.map(w), tot = ws.reduce((a, b) => a + b, 0); let r = Math.random() * tot; for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; } return items[items.length - 1]; }
  function lastPlayed(id) { const h = store.get("phist", []); for (let i = h.length - 1; i >= 0; i--) if (h[i].id === id) return h[i].t; return 0; }
  function pick(cat, exclude) {
    const { tests, cp, latest } = allPieces();
    const ok = (p) => !exclude.has(p.id);
    if (cat === "maqam") {
      const pool = tests.filter(ok); if (!pool.length) return null;
      return weighted(pool, (p) => 1 + (Date.now() - lastPlayed(p.id)) / 864e5); // longer since played = more likely
    }
    if (cat === "past") {
      const pool = cp.filter((p) => ok(p) && p.lesson < latest && p.maqam);
      if (!pool.length) return null;
      return weighted(pool, (p) => Math.pow(p.lesson / latest, 3) + 0.02); // mostly recent, early ones rarely
    }
    if (cat === "latest") {
      const pool = cp.filter((p) => ok(p) && p.lesson === latest);
      return pool.length ? rand(pool) : null;
    }
  }

  // ---------- maqam quiz ----------
  function quiz(el, piece) {
    return new Promise((resolve) => {
      const studied = studiedMaqamat().filter((m) => m !== piece.maqam);
      const opts = [piece.maqam, ...studied.sort(() => Math.random() - 0.5).slice(0, 3)].sort(() => Math.random() - 0.5);
      const box = document.createElement("div"); box.className = "quiz";
      box.innerHTML = `<div class="eyebrow">Before you play</div><h3>Which maqam is this piece in?</h3><p class="hint">Look at the key signature, accidentals and the note it ends on.</p><div class="answers qopts">${opts.map((m) => `<button type="button" data-m="${m}">${esc(MAQAMAT[m])}</button>`).join("")}</div><p class="qres"></p>`;
      el.prepend(box);
      const t0 = performance.now();
      box.querySelectorAll("button").forEach((b) => b.onclick = () => {
        const right = b.dataset.m === piece.maqam;
        box.querySelectorAll("button").forEach((x) => { x.disabled = true; if (x.dataset.m === piece.maqam) x.className = "right"; });
        if (!right) b.className = "wrong";
        box.querySelector(".qres").innerHTML = right ? `✓ Right — ${esc(MAQAMAT[piece.maqam])}.` : `It's <b>${esc(MAQAMAT[piece.maqam])}</b>.`;
        const q = store.get("quiz", []); q.push({ day: today(), t: Date.now(), id: piece.id, ok: right, ms: Math.round(performance.now() - t0) }); store.set("quiz", q);
        setTimeout(() => { box.classList.add("done"); resolve(right); }, 900);
      });
    });
  }

  // ---------- one piece inside a session ----------
  async function runPiece(host, piece, cat, label) {
    const P = parsePiece(piece);
    const wrap = document.createElement("section"); wrap.className = "card pcard"; host.innerHTML = ""; host.appendChild(wrap);
    let res;
    if (cat === "past" && piece.maqam) {
      // show the music first, then quiz, then play
      res = await playPiece(wrap, P, { label, before: (el) => { el.querySelector(".pc-start").disabled = true; quiz(el, piece).then(() => { el.querySelector(".pc-start").disabled = false; el.querySelector(".pc-start").scrollIntoView?.({ block: "center", behavior: "smooth" }); }); } });
    } else res = await playPiece(wrap, P, { label });
    if (res) { const h = store.get("phist", []); h.push({ day: today(), t: Date.now(), id: piece.id, title: piece.title, cat, inTune: res.inTune, onTime: res.onTime, restarts: res.restarts }); store.set("phist", h); }
    return res;
  }

  // ---------- the daily session ----------
  let inSession = false;
  function banner(html) { const b = $("sessBanner"); b.hidden = !html; b.innerHTML = html || ""; }
  const waitClick = (btn) => new Promise((r) => btn.addEventListener("click", r, { once: true }));
  async function nextButton(text = "Next ▸") {
    const b = document.createElement("button"); b.className = "go"; b.textContent = text; $("sessBanner").appendChild(b);
    b.scrollIntoView?.({ block: "center", behavior: "smooth" });
    await waitClick(b); b.remove();
  }

  async function startSession(mins) {
    if (inSession) return; inSession = true;
    $("sessPick").hidden = true; $("sessGo").hidden = true;
    const big = mins === 20, withPieces = mins >= 5;
    const plan = ["play", "read"];
    if (withPieces) plan.push(...(big ? ["maqam", "maqam", "past", "past", "latest", "latest"] : ["maqam", "past", "latest"]));
    const steps = plan.length, results = { pieces: [] };
    const cfg = O.cfg, rcfg = O.rcfg, keep = [cfg.count, rcfg.count];
    if (big) { cfg.count *= 2; rcfg.count *= 2; }
    try {
      // 1 · Play
      O.tabs(1); banner(`<b>Session · step 1 of ${steps}</b> · Play ${cfg.count} notes in tune`);
      await nextButton("Start playing ▸");
      results.play = await O.run();
      banner(`<b>Session · step 2 of ${steps}</b> · Read ${rcfg.count} notes`); await nextButton("On to reading ▸");
      // 2 · Read
      O.tabs(2); await O.runRead();
      if (withPieces) {
        O.tabs(3);
        const host = $("sessPieces"); host.hidden = false; $("pLib").hidden = true; $("pProg").hidden = true;
        banner(`<b>Session · pieces</b>`);
        host.innerHTML = `<section class="card hp"><div class="big">🎧</div><h3>Plug in your headphones</h3><p class="hint">The metronome plays in your headphones so the microphone only hears your oud.${store.get("latency", null) == null ? " If you're using Bluetooth headphones, do the timing check once so your timing is scored fairly." : ""}</p><div class="row"><button class="go hp-ok">They're in ▸</button>${store.get("latency", null) == null ? `<button class="go ghost hp-cal">Timing check</button>` : ""}</div></section>`;
        const cal = host.querySelector(".hp-cal");
        if (cal) cal.onclick = async () => { const box = document.createElement("section"); box.className = "card"; host.appendChild(box); await calibrate(box); };
        await waitClick(host.querySelector(".hp-ok"));
        const used = new Set(); let k = 0;
        const LABEL = { maqam: "Maqam test", past: "From a past lesson", latest: "From your latest lesson" };
        for (const cat of plan.slice(2)) {
          k++;
          let p = pick(cat, used);
          if (!p) p = pick("maqam", used); // no course file yet: fall back to maqam tests
          if (!p) continue;
          used.add(p.id);
          banner(`<b>Session · piece ${k} of ${steps - 2}</b> · ${LABEL[cat]}`);
          const r = await runPiece(host, p, p.kind === "maqam" && cat !== "maqam" ? "maqam" : cat, `${LABEL[cat]} · piece ${k} of ${steps - 2}`);
          results.pieces.push({ p, cat, r });
        }
        host.innerHTML = ""; host.hidden = true;
      }
      // done
      const s = store.get("sessions", []); s.push({ day: today(), t: Date.now(), mins }); store.set("sessions", s);
      const pr = results.pieces.filter((x) => x.r);
      banner(`<b>✓ Session complete</b>${pr.length ? ` · pieces: ${Math.round(pr.reduce((a, x) => a + x.r.inTune, 0) / pr.length)}% in tune, ${Math.round(pr.reduce((a, x) => a + x.r.onTime, 0) / pr.length)}% on time` : ""}`);
      drawPiecesTab();
    } finally {
      cfg.count = keep[0]; rcfg.count = keep[1];
      inSession = false; $("sessGo").hidden = false; $("pLib").hidden = false; $("sessPieces").hidden = true; drawProgress();
    }
  }

  // ---------- Pieces tab: library, import, progress ----------
  function drawPiecesTab() {
    const { tests, cp, c, latest } = allPieces();
    const lib = $("pLib");
    const byLesson = {};
    for (const p of [...tests, ...cp]) (byLesson[p.lesson] ||= []).push(p);
    lib.innerHTML = `<h2>Library</h2>
      ${c ? `<p class="hint">Course file: ${cp.length} pieces · latest lesson: ${esc(c.lessons?.[latest] || latest)}</p>` : `<p class="hint">Import your course file to add pieces from your lessons. Until then, sessions use the maqam tests.</p>`}
      <div class="row" style="justify-content:flex-start"><label class="go ghost sm">Import course file<input type="file" id="pImport" accept=".json,application/json" hidden></label><button class="go ghost sm" id="pCal">Timing check${store.get("latency", null) != null ? ` (${store.get("latency")} ms)` : ""}</button></div>
      ${Object.keys(byLesson).sort((a, b) => a - b).map((L) => `<div class="lesson"><div class="eyebrow">${esc(c?.lessons?.[L] || "Lesson " + L)}</div>${byLesson[L].map((p) => `<button class="pitem" data-id="${esc(p.id)}"><b>${esc(p.title)}</b><span>${p.maqam ? esc(MAQAMAT[p.maqam]) : "rhythm"} · ♩=${p.bpm}${p.src ? " · " + esc(p.src) : ""}</span></button>`).join("")}</div>`).join("")}`;
    $("pImport").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (j.format !== "oud-drill-course" || !Array.isArray(j.pieces)) throw new Error("not a course file");
        j.pieces.forEach(parsePiece); // validate
        store.set("course", j); drawPiecesTab(); alert(`Imported ${j.pieces.length} pieces.`);
      } catch (err) { alert("That file couldn't be imported: " + err.message); }
    };
    $("pCal").onclick = async () => { const box = $("pPlayer"); box.hidden = false; box.className = "card"; await calibrate(box); drawPiecesTab(); };
    lib.querySelectorAll(".pitem").forEach((b) => b.onclick = async () => {
      if (inSession) return;
      const p = [...tests, ...cp].find((x) => x.id === b.dataset.id), box = $("pPlayer");
      box.hidden = false; box.className = "card pcard";
      box.scrollIntoView?.({ block: "start", behavior: "smooth" });
      const r = await playPiece(box, parsePiece(p), { label: "Practice" });
      if (r) { const h = store.get("phist", []); h.push({ day: today(), t: Date.now(), id: p.id, title: p.title, cat: "practice", inTune: r.inTune, onTime: r.onTime, restarts: r.restarts }); store.set("phist", h); }
      box.hidden = true; drawProgress();
    });
    drawProgress();
  }

  function drawProgress() {
    const h = store.get("phist", []), q = store.get("quiz", []), el = $("pProg");
    if (!h.length && !q.length) { el.hidden = true; return; }
    el.hidden = false;
    const days = [...new Set(h.map((x) => x.day))].sort().slice(-30);
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    const pts = days.map((d) => { const r = h.filter((x) => x.day === d); return { d, tune: avg(r.map((x) => x.inTune)), time: avg(r.map((x) => x.onTime)) }; });
    const wk = h.filter((x) => Date.now() - x.t < 7 * 864e5);
    const qwk = q.filter((x) => Date.now() - x.t < 30 * 864e5);
    const W = 320, H = 120, px = (i) => (pts.length === 1 ? W / 2 : 8 + (i * (W - 16)) / (pts.length - 1)), py = (v) => H - 8 - (v * (H - 16)) / 100;
    const line = (k) => pts.map((p, i) => `${i ? "L" : "M"}${px(i).toFixed(1)} ${py(p[k]).toFixed(1)}`).join("");
    const lbl = (k) => new Date(k + "T12:00").toLocaleDateString([], { month: "short", day: "numeric" });
    const cats = { maqam: "Maqam tests", past: "Past lessons", latest: "Latest lesson", practice: "Practice" };
    const byCat = Object.entries(cats).map(([k, n]) => { const r = h.filter((x) => x.cat === k && Date.now() - x.t < 30 * 864e5); return r.length ? `<tr><td class="n">${n}</td><td>${Math.round(avg(r.map((x) => x.inTune)))}%</td><td>${Math.round(avg(r.map((x) => x.onTime)))}%</td><td>${r.length}</td></tr>` : ""; }).join("");
    el.innerHTML = `<h2>Pieces over time</h2>
      <div class="row" style="justify-content:space-around;margin:6px 0 10px">
        <div><div class="big">${wk.length ? Math.round(avg(wk.map((x) => x.inTune))) + "%" : "—"}</div><div class="prog">in tune · 7 days</div></div>
        <div><div class="big">${wk.length ? Math.round(avg(wk.map((x) => x.onTime))) + "%" : "—"}</div><div class="prog">on time · 7 days</div></div>
        <div><div class="big">${qwk.length ? Math.round((100 * qwk.filter((x) => x.ok).length) / qwk.length) + "%" : "—"}</div><div class="prog">maqam quiz · 30 days</div></div>
      </div>
      ${pts.length ? `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Daily average in tune and on time">
        ${[25, 50, 75, 100].map((v) => `<line x1="0" x2="${W}" y1="${py(v)}" y2="${py(v)}" class="grid"/><text x="${W}" y="${py(v) - 2}" class="gl">${v}%</text>`).join("")}
        <path d="${line("tune")}" class="ln"/><path d="${line("time")}" class="ln ln2"/>
        ${pts.map((p, i) => `<circle cx="${px(i)}" cy="${py(p.tune)}" r="3" class="dot"><title>${lbl(p.d)}: ${Math.round(p.tune)}% in tune</title></circle><circle cx="${px(i)}" cy="${py(p.time)}" r="3" class="dot dot2"><title>${lbl(p.d)}: ${Math.round(p.time)}% on time</title></circle>`).join("")}
      </svg><div class="legend"><span><i class="lg1"></i>in tune</span><span><i class="lg2"></i>on time</span></div>` : ""}
      ${byCat ? `<table><tr><th>Last 30 days</th><th>In tune</th><th>On time</th><th>Played</th></tr>${byCat}</table>` : ""}`;
  }

  // ---------- wire up ----------
  $("sessGo").onclick = () => { $("sessPick").hidden = !$("sessPick").hidden; };
  document.querySelectorAll("#sessPick button[data-m]").forEach((b) => b.onclick = () => startSession(+b.dataset.m));
  drawPiecesTab();
  window.OUD_SESSION = { startSession, drawPiecesTab, pick };
})();
