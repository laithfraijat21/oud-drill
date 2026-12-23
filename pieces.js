// Oud Drill — Part 3: pieces. Staff notation renderer, metronome player with moving beat highlight,
// live tuner and scoring (notes in tune %, notes on time %).
// Pieces use a compact text notation, one string per bar, bars separated by "|":
//   note  = Letter [b # n d] Octave Duration   e.g. A3q, Bb3h, Ed4e, F#4q.   d = half-flat (½♭)
//   rest  = r + Duration                         e.g. rq, re, rh
//   Duration: w h q e s, "." for dotted, "~" ties into the next note.
(() => {
  "use strict";
  const LET = "CDEFGAB", SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const ACC = { b: -1, "#": 1, n: 0, d: -0.5 };
  const DUR = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
  const NAME = { C: "Do", D: "Re", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };
  const ACC_NAME = { b: "♭", "#": "♯", d: " ½♭", n: "" };

  // ---------- maqam test phrases (written for this app) ----------
  const MAQAMAT = {
    "nahawand-la": "Nahawand on La", "ajam-do": "Ajam on Do", "kurd-la": "Kurd on La", "nahawand-re": "Nahawand on Re",
    "bayat-re": "Bayat on Re", "kurd-re": "Kurd on Re", "rast-do": "Rast on Do", "hijaz-re": "Hijaz on Re",
  };
  const MAQAM_TESTS = [
    { id: "mt-nahawand-la", title: "Maqam test · Nahawand on La", maqam: "nahawand-la", lesson: 4, bpm: 72, time: "4/4", key: "",
      bars: "A3q B3q C4q D4q | E4h D4q C4q | B3q C4q D4q B3q | A3w" },
    { id: "mt-ajam-do", title: "Maqam test · Ajam on Do", maqam: "ajam-do", lesson: 4, bpm: 72, time: "4/4", key: "",
      bars: "C4q D4q E4q F4q | G4h F4q E4q | D4q E4q F4q D4q | C4w" },
    { id: "mt-kurd-la", title: "Maqam test · Kurd on La", maqam: "kurd-la", lesson: 5, bpm: 72, time: "4/4", key: "",
      bars: "A3q Bb3q C4q D4q | E4h D4q C4q | Bb3q C4q B3q A3q | A3w" },
    { id: "mt-nahawand-re", title: "Maqam test · Nahawand on Re", maqam: "nahawand-re", lesson: 7, bpm: 72, time: "4/4", key: "Bb",
      bars: "D4q E4q F4q G4q | A4h G4q F4q | E4q F4q G4q E4q | D4w" },
    { id: "mt-bayat-re", title: "Maqam test · Bayat on Re", maqam: "bayat-re", lesson: 7, bpm: 72, time: "4/4", key: "Bb Ed",
      bars: "D4q E4q F4q G4q | A4h G4q F4q | E4q F4q E4q D4q | D4w" },
    { id: "mt-kurd-re", title: "Maqam test · Kurd on Re", maqam: "kurd-re", lesson: 8, bpm: 72, time: "4/4", key: "Bb Eb",
      bars: "D4q E4q F4q G4q | A4h G4q F4q | E4q F4q E4q D4q | D4w" },
    { id: "mt-rast-do", title: "Maqam test · Rast on Do", maqam: "rast-do", lesson: 9, bpm: 72, time: "4/4", key: "Bd Ed",
      bars: "C4q D4q E4q F4q | G4h A4q B4q | C5h Bb4q A4q | G4q F4q E4q D4q | C4w" },
    { id: "mt-hijaz-re", title: "Maqam test · Hijaz on Re", maqam: "hijaz-re", lesson: 9, bpm: 72, time: "4/4", key: "Bb Eb",
      bars: "D4q E4q F#4q G4q | A4h G4q F#4q | E4q F#4q E4q D4q | D4w" },
  ];

  // ---------- parsing ----------
  function parseKey(k) { const m = {}; for (const t of (k || "").split(/\s+/).filter(Boolean)) m[t[0]] = t.slice(1); return m; }
  function parsePiece(p) {
    const key = parseKey(p.key), [tn, td] = p.time.split("/").map(Number), barBeats = tn * 4 / td;
    const bars = p.bars.split("|").map((b) => b.trim()).filter(Boolean);
    const notes = []; let beat = 0, tieOpen = false;
    bars.forEach((bar, bi) => {
      const local = {}; let b0 = bi * barBeats, pos = 0;
      for (const tok of bar.split(/\s+/)) {
        const m = tok.match(/^([A-Gr])([b#nd]?)(\d?)([whqes])(\.?)(~?)$/);
        if (!m) throw new Error(`Bad note "${tok}" in ${p.id} bar ${bi + 1}`);
        const [, L, acc, oct, d, dot, tie] = m;
        const dur = DUR[d] * (dot ? 1.5 : 1);
        const n = { bar: bi, beat: b0 + pos, dur, d, dot: !!dot, rest: L === "r" };
        if (!n.rest) {
          const o = +oct;
          let a;
          if (acc) { a = acc; local[L + o] = acc; n.shownAcc = acc; }
          else a = local[L + o] ?? key[L] ?? "";
          n.letter = L; n.oct = o; n.acc = a;
          n.semi = o * 12 + SEMI[L] + (ACC[a] || 0); // C0 = 0
          n.name = NAME[L] + (ACC_NAME[a] || "");
          n.tieIn = tieOpen; tieOpen = !!tie; n.tieOut = !!tie;
        } else tieOpen = false;
        notes.push(n); pos += dur;
      }
      if (Math.abs(pos - barBeats) > 1e-6) console.warn(`${p.id} bar ${bi + 1} has ${pos} beats, expected ${barBeats}`);
    });
    return { ...p, keyMap: key, tn, td, barBeats, nBars: bars.length, notes, totalBeats: bars.length * barBeats };
  }

  // ---------- staff rendering ----------
  const GAP = 9, TOP = 34, LINE_H = 104;
  const stepOf = (n) => n.oct * 7 + LET.indexOf(n.letter) - (4 * 7 + 2); // E4 bottom line = 0
  const yOf = (s) => TOP + 4 * GAP - s * GAP / 2;
  const KEY_STEP = { B: 4, E: 7, A: 3, D: 6, G: 2, C: 5, F: 8 };
  function accGlyph(a, x, y, cls) {
    if (a === "b" || a === "d") {
      let g = `<text class="${cls}" x="${x}" y="${y + 5}" font-size="22" font-family="Georgia,serif">♭</text>`;
      if (a === "d") g += `<line class="${cls}l" x1="${x - 1}" y1="${y + 1}" x2="${x + 9}" y2="${y - 7}"/>`;
      return g;
    }
    if (a === "#") return `<text class="${cls}" x="${x}" y="${y + 6}" font-size="19" font-family="Georgia,serif">♯</text>`;
    if (a === "n") return `<text class="${cls}" x="${x}" y="${y + 6}" font-size="19" font-family="Georgia,serif">♮</text>`;
    return "";
  }
  const REST = { w: "\u{1D13B}", h: "\u{1D13C}", q: "\u{1D13D}", e: "\u{1D13E}", s: "\u{1D13F}" };

  // returns { svg, layout: [{line, x0, x1}] per beat cell, noteXY }
  function renderPiece(P, width = 360) {
    const minDur = Math.min(...P.notes.map((n) => n.dur)), pxBeat = minDur <= 0.25 ? 70 : minDur <= 0.5 ? 46 : 34;
    const barsPerLine = Math.max(1, Math.min(4, Math.floor((width - 60) / (P.barBeats * pxBeat))));
    const lines = Math.ceil(P.nBars / barsPerLine);
    const keyN = Object.keys(P.keyMap).length;
    const headX = 34 + keyN * 9, firstExtra = 16; // clef + key; time sig on first line
    let svg = "";
    const beatCells = []; // [{line, x0, x1}] indexed by absolute beat
    const noteXY = [];
    for (let li = 0; li < lines; li++) {
      const oy = li * LINE_H, b0 = li * barsPerLine, b1 = Math.min(P.nBars, b0 + barsPerLine);
      const left = headX + (li === 0 ? firstExtra : 0), right = width - 6;
      const lineBeats = barsPerLine * P.barBeats, beatW = (right - left - 6) / lineBeats;
      svg += `<g transform="translate(0 ${oy})">`;
      for (let i = 0; i < 5; i++) svg += `<line class="l" x1="4" x2="${right}" y1="${TOP + i * GAP}" y2="${TOP + i * GAP}"/>`;
      svg += `<text class="clef" x="4" y="${TOP + 3 * GAP + 11}" font-size="54">\u{1D11E}</text>`;
      Object.entries(P.keyMap).forEach(([L, a], i) => { svg += accGlyph(a, 30 + i * 9, yOf(KEY_STEP[L]), "acc"); });
      if (li === 0) svg += `<text class="ts" x="${headX + 2}" y="${TOP + 2 * GAP - 2}">${P.tn}</text><text class="ts" x="${headX + 2}" y="${TOP + 4 * GAP - 2}">${P.td}</text>`;
      for (let b = b0; b < b1; b++) {
        const xb = left + (b - b0) * P.barBeats * beatW;
        for (let k = 0; k < P.barBeats; k++) beatCells[b * P.barBeats + k] = { line: li, x0: xb + k * beatW, x1: xb + (k + 1) * beatW, oy };
        const xe = xb + P.barBeats * beatW;
        svg += `<line class="bl" x1="${xe + 3}" x2="${xe + 3}" y1="${TOP}" y2="${TOP + 4 * GAP}"/>`;
        if (b === P.nBars - 1) svg += `<line class="bl" x1="${xe + 6}" x2="${xe + 6}" y1="${TOP}" y2="${TOP + 4 * GAP}" stroke-width="3"/>`;
        if (li === 0 && b === b0) svg += ""; // number not needed
        if (b === b0 && li > 0) svg += `<text class="bn" x="${left - 4}" y="${TOP - 8}">${b + 1}</text>`;
      }
      // notes in these bars
      const ns = P.notes.map((n, i) => [n, i]).filter(([n]) => n.bar >= b0 && n.bar < b1);
      const beams = []; let grp = null;
      for (const [n, i] of ns) {
        const cell = beatCells[Math.floor(n.beat + 1e-6)], frac = n.beat - Math.floor(n.beat + 1e-6);
        const x = cell.x0 + frac * beatW + 7;
        if (n.rest) {
          const ry = n.d === "w" ? TOP + GAP + 4 : n.d === "h" ? TOP + 2 * GAP + 1 : TOP + 2 * GAP + 9;
          svg += `<text class="rest" x="${x - 4}" y="${ry}" font-size="24">${REST[n.d]}</text>`;
          noteXY[i] = { x, y: TOP + 2 * GAP, oy }; grp = null; continue;
        }
        const s = stepOf(n), y = yOf(s);
        noteXY[i] = { x, y, oy };
        for (let l = -2; l >= s; l -= 2) svg += `<line class="l" x1="${x - 8}" x2="${x + 8}" y1="${yOf(l)}" y2="${yOf(l)}"/>`;
        for (let l = 10; l <= s; l += 2) svg += `<line class="l" x1="${x - 8}" x2="${x + 8}" y1="${yOf(l)}" y2="${yOf(l)}"/>`;
        if (n.shownAcc) svg += accGlyph(n.shownAcc, x - 19, y, "acc");
        const hollow = n.d === "w" || n.d === "h";
        svg += `<ellipse class="head${hollow ? " hollow" : ""}" data-i="${i}" cx="${x}" cy="${y}" rx="5.4" ry="4" transform="rotate(-20 ${x} ${y})"/>`;
        if (n.dot) svg += `<circle class="dot" cx="${x + 9}" cy="${y - (s % 2 === 0 ? 3 : 0)}" r="1.6"/>`;
        if (n.d !== "w") {
          const up = s < 4, sx = up ? x + 5 : x - 5, sy2 = up ? y - 26 : y + 26;
          n._stem = { sx, y, sy2, up };
          const flags = n.d === "e" ? 1 : n.d === "s" ? 2 : 0;
          if (flags) {
            const bi = Math.floor(n.beat + 1e-6);
            if (grp && grp.beat === bi && grp.flags === flags) grp.items.push([n, i, x]);
            else { grp = { beat: bi, flags, items: [[n, i, x]] }; beams.push(grp); }
          } else { grp = null; svg += `<line class="stem" x1="${sx}" x2="${sx}" y1="${y}" y2="${sy2}"/>`; }
        } else grp = null;
        if (n.tieOut) { const nx = x + n.dur * beatW; svg += `<path class="tie" d="M${x + 4} ${y + 6} Q${(x + nx) / 2} ${y + 14} ${nx - 4} ${y + 6}"/>`; }
      }
      for (const g of beams) {
        const items = g.items;
        if (items.length === 1) {
          const [n] = items[0], st = n._stem;
          svg += `<line class="stem" x1="${st.sx}" x2="${st.sx}" y1="${st.y}" y2="${st.sy2}"/>`;
          for (let f = 0; f < g.flags; f++) {
            const fy = st.sy2 + (st.up ? f * 6 : -f * 6);
            svg += `<path class="stem" fill="none" d="M${st.sx} ${fy} q7 ${st.up ? 6 : -6} 5 ${st.up ? 14 : -14}"/>`;
          }
          continue;
        }
        const up = items.reduce((a, [n]) => a + stepOf(n), 0) / items.length < 4;
        const ys = items.map(([n]) => yOf(stepOf(n)));
        const by = up ? Math.min(...ys) - 24 : Math.max(...ys) + 24;
        const xs = items.map(([, , x]) => (up ? x + 5 : x - 5));
        items.forEach(([n], k) => { svg += `<line class="stem" x1="${xs[k]}" x2="${xs[k]}" y1="${ys[k]}" y2="${by}"/>`; });
        for (let f = 0; f < g.flags; f++) {
          const fy = by + (up ? f * 5 : -f * 5);
          svg += `<line class="beam" x1="${xs[0]}" x2="${xs[xs.length - 1]}" y1="${fy}" y2="${fy}"/>`;
        }
      }
      svg += `</g>`;
    }
    return { svg, height: lines * LINE_H + 6, width, beatCells, noteXY };
  }

  // ---------- audio analysis ----------
  function detect(buf, sr) {
    let n = buf.length, rms = 0;
    for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / n);
    if (rms < 0.006) return { hz: 0, rms };
    const minLag = Math.floor(sr / 1100), maxLag = Math.min(n >> 1, Math.floor(sr / 60)), N = n - maxLag;
    const c = new Float32Array(maxLag + 2);
    let e0 = 0; for (let i = 0; i < N; i++) e0 += buf[i] * buf[i];
    for (let lag = minLag; lag <= maxLag + 1; lag++) { let s = 0, e1 = 0; for (let i = 0; i < N; i++) { const b = buf[i + lag]; s += buf[i] * b; e1 += b * b; } c[lag] = s / (Math.sqrt(e0 * e1) || 1); }
    let d = minLag; while (d < maxLag && c[d] > c[d + 1]) d++;
    let best = -1, pos = -1; for (let i = d; i <= maxLag; i++) if (c[i] > best) { best = c[i]; pos = i; }
    if (pos <= minLag || best < 0.6) return { hz: 0, rms };
    for (let i = d + 1; i < pos; i++) if (c[i] > 0.92 * best && c[i] >= c[i - 1] && c[i] >= c[i + 1]) { pos = i; break; }
    const y1 = c[pos - 1], y2 = c[pos], y3 = c[pos + 1], den = y1 + y3 - 2 * y2;
    return { hz: sr / (pos + (den ? (y1 - y3) / (2 * den) : 0)), rms };
  }
  const refHz = () => (window.OUD?.cfg?.ref || 440);
  const semiToHz = (semi) => refHz() * Math.pow(2, (semi - (4 * 12 + 9)) / 12);
  const centsFold = (hz, semi) => { let c = 1200 * Math.log2(hz / semiToHz(semi)); c = ((c % 1200) + 1200) % 1200; return c >= 600 ? c - 1200 : c; };

  // ---------- the player ----------
  const store = { get(k, d) { try { const v = localStorage.getItem("oud." + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem("oud." + k, JSON.stringify(v)); } catch {} } };
  const TUNE_TOL = 20; // cents for "in tune" inside a piece

  // Plays a piece in container el. Resolves {inTune, onTime, score, restarts} or null if skipped.
  function playPiece(el, P, { label = "", maxRestarts = 3, before = null } = {}) {
    return new Promise((resolve) => {
      const R = renderPiece(P, 360);
      let restarts = 0, ac, stream, an, buf, raf, running = false, frames = [], onsets = [], t0 = 0, endT = 0, lev = 0, lastHi = -1, clicks = [];
      el.innerHTML = `
        <div class="pc-head"><div class="eyebrow">${label}</div><h3>${P.title}</h3><div class="prog">♩ = ${P.bpm} · ${P.time}${P.src ? " · " + P.src : ""}</div></div>
        <div class="pc-staffwrap"><svg class="pstaff" viewBox="0 0 ${R.width} ${R.height}"><g class="hl"></g>${R.svg}</svg></div>
        <div class="pc-count" hidden></div>
        <div class="pc-tuner"><div class="meter sm"><div class="zone2"></div><div class="zone"></div><div class="mid"></div><div class="needle pn"></div></div><span class="pc-note"></span></div>
        <div class="row pc-btns"><button class="go pc-start" type="button">Start ▸</button><button class="go ghost pc-restart" type="button" hidden>Restart (${maxRestarts} left)</button><button class="go ghost pc-skip" type="button">Skip piece</button></div>
        <div class="pc-res" hidden></div>`;
      const $ = (s) => el.querySelector(s), svg = $(".pstaff"), hl = $(".hl");
      const beatSec = 60 / P.bpm, lat = (store.get("latency", 0) || 0) / 1000;
      if (before) before(el);

      function click(t, accent) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = accent ? 1760 : 1175; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.32, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.06); clicks.push(o);
      }
      async function start() {
        $(".pc-res").hidden = true;
        svg.querySelectorAll(".head").forEach((h) => h.classList.remove("ok", "bad", "late"));
        svg.querySelectorAll(".tmark").forEach((m) => m.remove());
        try {
          if (!stream) {
            stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
            ac = new (window.AudioContext || window.webkitAudioContext)();
            const src = ac.createMediaStreamSource(stream); an = ac.createAnalyser(); an.fftSize = 2048; src.connect(an); buf = new Float32Array(an.fftSize);
          }
          if (ac.state === "suspended") await ac.resume();
        } catch (e) { $(".pc-res").hidden = false; $(".pc-res").innerHTML = `<p class="err">Couldn't use the microphone (${e.name}).</p>`; return; }
        frames = []; onsets = []; running = true; lev = 0; lastHi = -1;
        const now = ac.currentTime + 0.15; t0 = now + 4 * beatSec; endT = t0 + P.totalBeats * beatSec;
        for (let k = 0; k < 4; k++) click(now + k * beatSec, k === 0);
        for (let b = 0; b < P.totalBeats; b++) click(t0 + b * beatSec, b % P.barBeats === 0);
        $(".pc-start").hidden = true; $(".pc-restart").hidden = false; $(".pc-restart").disabled = restarts >= maxRestarts;
        $(".pc-restart").textContent = restarts >= maxRestarts ? "No restarts left" : `Restart (${maxRestarts - restarts} left)`;
        loop();
      }
      function stopAudio() { running = false; cancelAnimationFrame(raf); clicks.forEach((o) => { try { o.stop(); } catch {} }); clicks = []; hl.innerHTML = ""; $(".pc-count").hidden = true; }
      function closeAll() { stopAudio(); stream?.getTracks().forEach((t) => t.stop()); try { ac?.close(); } catch {} }
      function loop() {
        if (!running) return;
        const t = ac.currentTime;
        an.getFloatTimeDomainData(buf);
        const { hz, rms } = detect(buf, ac.sampleRate);
        const ft = t - (an.fftSize / ac.sampleRate) / 2 - lat; // time the analysed audio is centred on
        frames.push({ t: ft, hz, rms });
        if (rms > Math.max(0.012, lev * 2.2) && (!onsets.length || ft - onsets[onsets.length - 1] > 0.08)) onsets.push(ft - (an.fftSize / ac.sampleRate) / 2);
        lev = lev * 0.85 + rms * 0.15;
        // count-in / highlight
        if (t < t0) { const k = Math.floor((t - (t0 - 4 * beatSec)) / beatSec); const c = $(".pc-count"); c.hidden = false; c.textContent = k >= 0 ? String(k + 1) : ""; }
        else {
          $(".pc-count").hidden = true;
          const b = Math.floor((t - t0) / beatSec);
          if (b !== lastHi && b < P.totalBeats) {
            lastHi = b; const c = R.beatCells[b];
            hl.innerHTML = c ? `<rect class="hlr" x="${c.x0}" y="${c.oy + TOP - 10}" width="${c.x1 - c.x0}" height="${4 * GAP + 20}" rx="4"/>` : "";
          }
          // live tuner against the current note
          const beatNow = (t - t0) / beatSec;
          const cur = P.notes.find((n) => !n.rest && beatNow >= n.beat && beatNow < n.beat + n.dur);
          if (cur && hz > 60) {
            const c = Math.round(centsFold(hz, cur.semi)), nd = el.querySelector(".pn");
            nd.style.left = 50 + Math.max(-50, Math.min(50, c)) + "%"; nd.className = "needle pn on " + (Math.abs(c) <= 10 ? "g" : Math.abs(c) <= TUNE_TOL ? "y" : "r");
            $(".pc-note").textContent = `${cur.name}  ${c > 0 ? "+" : ""}${c}¢`;
          }
        }
        if (t > endT + 0.35) { finish(); return; }
        raf = requestAnimationFrame(loop);
      }
      function finish() {
        stopAudio();
        const tolT = Math.max(0.09, Math.min(0.16, 0.22 * beatSec));
        const played = P.notes.map((n, i) => [n, i]).filter(([n]) => !n.rest && !n.tieIn);
        const used = new Set(); let tune = 0, time = 0;
        const details = [];
        for (const [n, i] of played) {
          // total sounding length, including tied notes
          let len = n.dur, j = i; while (P.notes[j].tieOut && P.notes[j + 1]) { j++; len += P.notes[j].dur; }
          const s = t0 + n.beat * beatSec, e = s + len * beatSec;
          // timing: nearest unused onset
          let best = null;
          onsets.forEach((o, k) => { if (used.has(k)) return; const d = o - s; if (Math.abs(d) <= Math.max(tolT * 2.5, 0.25) && (!best || Math.abs(d) < Math.abs(best.d))) best = { k, d }; });
          const onTime = best && Math.abs(best.d) <= tolT; if (best) used.add(best.k);
          // pitch: median of frames inside the note, after the attack
          const from = (best ? Math.max(best.k >= 0 ? onsets[best.k] : s, s - tolT) : s) + 0.07, to = e - Math.min(0.08, (e - s) * 0.2);
          const hs = frames.filter((f) => f.t >= from && f.t <= to && f.hz > 60).map((f) => centsFold(f.hz, n.semi)).sort((a, b) => a - b);
          const c = hs.length >= 2 ? hs[hs.length >> 1] : null;
          const inTune = c != null && Math.abs(c) <= TUNE_TOL;
          if (inTune) tune++; if (onTime) time++;
          details.push({ i, c, onTime, dt: best?.d ?? null });
          const head = svg.querySelector(`.head[data-i="${i}"]`); head?.classList.add(inTune ? "ok" : "bad");
          const xy = R.noteXY[i];
          if (xy) svg.insertAdjacentHTML("beforeend", `<circle class="tmark ${onTime ? "ok" : "late"}" cx="${xy.x}" cy="${xy.oy + TOP - 16}" r="2.6"/>`);
        }
        const N = played.length || 1, inTunePct = Math.round(100 * tune / N), onTimePct = Math.round(100 * time / N);
        const score = Math.round((inTunePct + onTimePct) / 2);
        const off = details.filter((d) => d.c != null); const avgC = off.length ? off.reduce((a, d) => a + d.c, 0) / off.length : 0;
        const late = details.filter((d) => d.dt != null); const avgDt = late.length ? late.reduce((a, d) => a + d.dt, 0) / late.length : 0;
        const tip = [];
        if (Math.abs(avgC) > 8) tip.push(`your notes ran ${avgC > 0 ? "sharp" : "flat"} by about ${Math.abs(Math.round(avgC))}¢ on average`);
        if (Math.abs(avgDt) > 0.05) tip.push(`you were ${avgDt > 0 ? "behind" : "ahead of"} the beat by about ${Math.abs(Math.round(avgDt * 1000))} ms`);
        const res = $(".pc-res"); res.hidden = false;
        res.innerHTML = `<div class="row" style="justify-content:space-around;margin:6px 0">
            <div><div class="big">${inTunePct}%</div><div class="prog">notes in tune (±${TUNE_TOL}¢)</div></div>
            <div><div class="big">${onTimePct}%</div><div class="prog">notes on time</div></div></div>
          ${tip.length ? `<p class="hint" style="text-align:center">Overall, ${tip.join(", and ")}.</p>` : ""}
          <p class="hint" style="text-align:center">Note heads: green = in tune, red = out. Dots above: green = on time, amber = early/late or missed.</p>
          <div class="row"><button class="go pc-next" type="button">Continue ▸</button>${restarts < maxRestarts ? `<button class="go ghost pc-again" type="button">Try again (${maxRestarts - restarts} left)</button>` : ""}</div>`;
        $(".pc-restart").hidden = true; $(".pc-skip").hidden = true;
        res.querySelector(".pc-next").onclick = () => { closeAll(); resolve({ inTune: inTunePct, onTime: onTimePct, score, restarts }); };
        const again = res.querySelector(".pc-again");
        if (again) again.onclick = () => { restarts++; $(".pc-skip").hidden = false; start(); };
        res.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      }
      $(".pc-start").onclick = start;
      $(".pc-restart").onclick = () => { if (restarts >= maxRestarts) return; restarts++; stopAudio(); start(); };
      $(".pc-skip").onclick = () => { closeAll(); resolve(null); };
    });
  }

  // ---------- timing calibration (for headphone latency) ----------
  async function calibrate(el) {
    el.innerHTML = `<h3>Timing check</h3><p class="hint">With your headphones in, pluck any open string exactly on each of the 8 clicks.</p><div class="pc-count big">Ready</div><div class="row"><button class="go cal-go">Start</button></div>`;
    return new Promise((resolve) => {
      el.querySelector(".cal-go").onclick = async () => {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        const ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
        const src = ac.createMediaStreamSource(stream), an = ac.createAnalyser(); an.fftSize = 1024; src.connect(an);
        const buf = new Float32Array(1024), beat = 0.75, t0 = ac.currentTime + 1.5, times = [];
        for (let k = -4; k < 8; k++) { const t = t0 + k * beat, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = k < 0 ? 880 : 1760; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.06); if (k >= 0) times.push(t); }
        const onsets = []; let lev = 0;
        const cnt = el.querySelector(".pc-count");
        await new Promise((done) => {
          (function loop() {
            const t = ac.currentTime; an.getFloatTimeDomainData(buf);
            let r = 0; for (const x of buf) r += x * x; r = Math.sqrt(r / buf.length);
            const ft = t - 512 / ac.sampleRate;
            if (r > Math.max(0.012, lev * 2.2) && (!onsets.length || ft - onsets[onsets.length - 1] > 0.15)) onsets.push(ft - 256 / ac.sampleRate);
            lev = lev * 0.85 + r * 0.15;
            const k = Math.floor((t - t0) / beat); cnt.textContent = t < t0 ? "Get ready…" : k < 8 ? `Pluck ${k + 1} of 8` : "Done";
            if (t > t0 + 8 * beat + 0.4) return done();
            requestAnimationFrame(loop);
          })();
        });
        stream.getTracks().forEach((t) => t.stop()); ac.close();
        const ds = times.map((t) => { let b = null; for (const o of onsets) if (Math.abs(o - t) < 0.35 && (b == null || Math.abs(o - t) < Math.abs(b))) b = o - t; return b; }).filter((d) => d != null).sort((a, b) => a - b);
        if (ds.length < 5) { cnt.textContent = "Didn't hear enough plucks — try again."; resolve(null); return; }
        const ms = Math.round(ds[ds.length >> 1] * 1000);
        store.set("latency", ms);
        cnt.textContent = `Done — timing offset ${ms} ms saved.`;
        resolve(ms);
      };
    });
  }

  window.OUD_PIECES = { MAQAMAT, MAQAM_TESTS, parsePiece, renderPiece, playPiece, calibrate, store };
})();
