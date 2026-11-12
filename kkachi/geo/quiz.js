/* Kkachi map quiz engine. Reads window.KKACHI_GEO[<data-quiz key>] (see data/*.js). */
(function () {
  'use strict';

  const root = document.getElementById('quiz');
  if (!root) return;
  const KEY = root.getAttribute('data-quiz');
  const GEO = (window.KKACHI_GEO || {})[KEY];
  if (!GEO) { root.textContent = 'Map data failed to load.'; return; }

  const NS = 'http://www.w3.org/2000/svg';
  const HAS_ALL = !!GEO.sets.all;
  const FONT_PX = 12;
  const CITY_LABEL_ZOOM = 2.2;           // SK hard mode: tiny cities get labels once zoomed in

  /* ---------- helpers ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('kkachi.geo.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('kkachi.geo.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fmt = ms => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const norm = s => String(s).toLowerCase().replace(/[\s'’\-.·()]/g, '');
  const SUFFIX = /(특별자치도|특별자치시|직할시|광역시|특별시|도|시)$/;

  const LANG_LABEL = { ko: '한글', en: 'English', hanja: '漢字' };
  const dn = (u, l) => { l = l || state.lang; return l === 'en' ? u.en : l === 'hanja' ? (u.hanja || u.ko) : u.ko; };
  const fullNames = u => [u.ko, u.hanja, u.en].filter(Boolean).join(' · ');

  function accepted(u) {
    const out = new Set();
    [u.ko, u.short, u.en, u.hanja].concat(u.alts || []).filter(Boolean).forEach(x => {
      const n = norm(x); out.add(n);
      const stripped = n.replace(SUFFIX, ''); if (stripped.length >= 2) out.add(stripped);
    });
    return out;
  }

  /* ---------- state ---------- */
  const state = {
    mode: 'find',                     // study | find | name
    lang: store.get('lang', 'ko'),
    set: 'provinces',
    timer: store.get('timer', 0),     // seconds per question; 0 = off
    queue: [], i: 0, score: 0, streak: 0, bestStreak: 0,
    answered: false, done: false, missed: [], t0: 0, elapsed: 0,
    remaining: 0, qTimer: null, clock: null, view: null,
    showChoices: false, selected: null, pickedWrong: null
  };

  const units = () => GEO.sets[state.set];
  const unitById = id => units().find(u => u.id === id);
  const target = () => unitById(state.queue[state.i]);

  /* ---------- DOM skeleton ---------- */
  const modes = [['find', 'Find'], ['name', 'Name'], ['study', 'Study']];
  root.innerHTML = `
    <div class="quiz">
      <section class="q-status panel" aria-label="Quiz status">
        <div class="stats">
          <div class="stat"><div class="k">Score</div><div class="v" id="sScore">0 / 0</div></div>
          <div class="stat"><div class="k">Streak</div><div class="v" id="sStreak">0</div></div>
          <div class="stat"><div class="k">Best streak</div><div class="v" id="sBest">0</div></div>
          <div class="stat"><div class="k">Time</div><div class="v" id="sTime">0:00</div></div>
        </div>
        <div class="timer" id="timerBar" aria-hidden="true"><i></i></div>
        <div id="prompt"></div>
      </section>

      <section class="q-map" aria-label="Map">
        <div class="map-wrap">
          <svg id="map" role="group" aria-label="Map of the regions" xmlns="${NS}"></svg>
          <div class="zoom">
            <button type="button" id="zIn" aria-label="Zoom in">+</button>
            <button type="button" id="zOut" aria-label="Zoom out">&minus;</button>
            <button type="button" id="zReset" aria-label="Reset view" title="Reset view">&#8634;</button>
          </div>
        </div>
        <p class="map-hint">Drag to pan &middot; Ctrl/&#8984; + scroll, pinch, or +/&minus; to zoom</p>
      </section>

      <section class="q-controls panel" aria-label="Quiz options">
        <div class="ctl"><div class="ctl-label">Mode</div>
          <div class="seg" id="segMode">${modes.map(m => `<button type="button" data-v="${m[0]}">${m[1]}</button>`).join('')}</div></div>
        <div class="ctl"><div class="ctl-label">Names shown in</div>
          <div class="seg" id="segLang">${Object.keys(LANG_LABEL).map(k => `<button type="button" data-v="${k}"${k === 'ko' ? ' class="ko"' : ''}>${LANG_LABEL[k]}</button>`).join('')}</div></div>
        ${HAS_ALL ? `<div class="ctl"><div class="ctl-label">Difficulty</div>
          <div class="seg" id="segSet"><button type="button" data-v="provinces">Provinces (${GEO.sets.provinces.length})</button><button type="button" data-v="all">+ Cities (${GEO.sets.all.length})</button></div></div>` : ''}
        <div class="ctl"><div class="ctl-label">Timer per question</div>
          <div class="seg" id="segTimer">${[[0, 'Off'], [10, '10 s'], [20, '20 s'], [30, '30 s']].map(t => `<button type="button" data-v="${t[0]}">${t[1]}</button>`).join('')}</div></div>
      </section>
    </div>`;

  const $ = id => root.querySelector('#' + id);
  const svg = $('map'), promptEl = $('prompt'), timerBar = $('timerBar');
  const sScore = $('sScore'), sStreak = $('sStreak'), sBest = $('sBest'), sTime = $('sTime');
  let regionG, labelG;

  /* ---------- map ---------- */
  function buildMap() {
    const vb = GEO.viewBox;
    svg.setAttribute('viewBox', vb.join(' '));
    svg.innerHTML = '';
    const ctx = document.createElementNS(NS, 'path');
    ctx.setAttribute('d', GEO.context); ctx.setAttribute('class', 'ctx'); svg.appendChild(ctx);
    regionG = document.createElementNS(NS, 'g'); labelG = document.createElementNS(NS, 'g');
    svg.appendChild(regionG); svg.appendChild(labelG);
    units().forEach((u, idx) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', u.d); p.setAttribute('class', 'region'); p.setAttribute('data-id', u.id);
      p.setAttribute('tabindex', '0'); p.setAttribute('role', 'button'); p.dataset.idx = idx + 1;
      regionG.appendChild(p);
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', u.lx); t.setAttribute('y', u.ly); t.setAttribute('class', 'lbl'); t.setAttribute('data-id', u.id);
      t.setAttribute('visibility', 'hidden'); labelG.appendChild(t);
    });
    state.view = vb.slice();
    refreshAria(); updateLabels();
  }

  const regionEl = id => regionG.querySelector('.region[data-id="' + id + '"]');
  const labelEl = id => labelG.querySelector('.lbl[data-id="' + id + '"]');

  function refreshAria() {
    regionG.querySelectorAll('.region').forEach(p => {
      const u = unitById(p.getAttribute('data-id'));
      p.setAttribute('aria-label', state.mode === 'study' ? fullNames(u) : 'Region ' + p.dataset.idx);
    });
  }

  function clearMarks() {
    regionG.querySelectorAll('.region').forEach(p => p.classList.remove('is-target', 'is-correct', 'is-wrong', 'is-selected', 'pulse'));
    labelG.querySelectorAll('.lbl').forEach(t => t.setAttribute('visibility', 'hidden'));
  }
  const mark = (id, cls) => { const e = regionEl(id); if (e) e.classList.add(cls); };

  let curFs = FONT_PX;
  function placeLabel(t, u) {                     // keep the text inside the visible map area
    let w = 0; try { w = t.getComputedTextLength(); } catch (e) { return; }
    const [vx, vy, vw, vh] = state.view, padX = w / 2 + curFs * 0.4, padY = curFs * 0.9;
    const cl = (v, lo, hi) => hi < lo ? (lo + hi) / 2 : Math.min(Math.max(v, lo), hi);
    t.setAttribute('x', cl(u.lx, vx + padX, vx + vw - padX).toFixed(1));
    t.setAttribute('y', cl(u.ly, vy + padY, vy + vh - padY).toFixed(1));
  }
  function setLabel(id, on) {
    const u = unitById(id), t = labelEl(id); if (!u || !t) return;
    t.textContent = dn(u);
    t.classList.toggle('hanja', state.lang === 'hanja' && !!u.hanja);
    t.setAttribute('visibility', on ? 'visible' : 'hidden');
    if (on) placeLabel(t, u);
  }

  function zoomFactor() { return GEO.viewBox[2] / state.view[2]; }

  function updateLabels() {
    const ctm = svg.getScreenCTM();
    const scale = ctm && ctm.a ? ctm.a : svg.clientWidth / state.view[2] || 1;   // px per svg unit
    const fs = FONT_PX / scale; curFs = fs;
    labelG.querySelectorAll('.lbl').forEach(t => {
      t.setAttribute('font-size', fs.toFixed(2));
      t.setAttribute('stroke-width', (fs * 0.28).toFixed(2));
    });
    if (state.mode !== 'study') {
      labelG.querySelectorAll('.lbl[visibility="visible"]').forEach(t => placeLabel(t, unitById(t.getAttribute('data-id'))));
    } else {
      units().forEach(u => {
        const small = HAS_ALL && state.set === 'all' && u.kind === 'city';
        setLabel(u.id, !small || zoomFactor() >= CITY_LABEL_ZOOM);
      });
    }
  }

  function setClickable() {
    const on = state.mode === 'study' || (state.mode === 'find' && !state.answered && !state.done);
    svg.classList.toggle('clickable', on);
  }

  /* ---------- zoom / pan ---------- */
  function setView(v) {
    const vb = GEO.viewBox, ar = vb[3] / vb[2];
    let [x, y, w] = v;
    w = Math.min(Math.max(w, vb[2] / 14), vb[2]);
    const h = w * ar;
    x = Math.min(Math.max(x, vb[0]), vb[0] + vb[2] - w);
    y = Math.min(Math.max(y, vb[1]), vb[1] + vb[3] - h);
    state.view = [x, y, w, h];
    svg.setAttribute('viewBox', state.view.map(n => n.toFixed(2)).join(' '));
    svg.style.touchAction = zoomFactor() > 1.02 ? 'none' : 'pan-y';
    updateLabels();
  }
  function clientToSvg(cx, cy) {
    const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }
  function zoomAt(f, sx, sy) {
    const [x, y, w] = state.view, nw = w / f, k = nw / w;
    setView([sx - (sx - x) * k, sy - (sy - y) * k, nw]);
  }
  const centre = () => [state.view[0] + state.view[2] / 2, state.view[1] + state.view[3] / 2];
  $('zIn').onclick = () => zoomAt(1.5, ...centre());
  $('zOut').onclick = () => zoomAt(1 / 1.5, ...centre());
  $('zReset').onclick = () => setView(GEO.viewBox.slice());

  svg.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const p = clientToSvg(e.clientX, e.clientY);
    zoomAt(e.deltaY < 0 ? 1.25 : 1 / 1.25, p.x, p.y);
  }, { passive: false });

  const ptrs = new Map(); let panStart = null, moved = false, pinch0 = null;
  svg.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) { panStart = { x: e.clientX, y: e.clientY, view: state.view.slice() }; moved = false; }
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), w: state.view[2] }; moved = true;
    }
  });
  window.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2 && pinch0) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      const p = clientToSvg((a.x + b.x) / 2, (a.y + b.y) / 2);
      zoomAt((pinch0.w / state.view[2]) * (d / pinch0.d), p.x, p.y); return;
    }
    if (ptrs.size === 1 && panStart) {
      const dx = e.clientX - panStart.x, dy = e.clientY - panStart.y;
      if (!moved && Math.hypot(dx, dy) > 5) { moved = true; svg.classList.add('panning'); }
      if (moved) {
        const s = svg.getScreenCTM().a;
        setView([panStart.view[0] - dx / s, panStart.view[1] - dy / s, panStart.view[2]]);
      }
    }
  });
  const endPtr = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = null; if (!ptrs.size) { panStart = null; svg.classList.remove('panning'); } };
  window.addEventListener('pointerup', endPtr);
  window.addEventListener('pointercancel', endPtr);
  if (window.ResizeObserver) new ResizeObserver(updateLabels).observe(svg);

  /* ---------- region interaction ---------- */
  function onRegion(id) {
    if (state.mode === 'study') return studySelect(id);
    if (state.mode === 'find') return answer({ pickedId: id });
  }
  svg.addEventListener('click', e => {
    if (moved) { moved = false; return; }
    const p = e.target.closest && e.target.closest('.region');
    if (p) onRegion(p.getAttribute('data-id'));
  });
  svg.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('region')) {
      e.preventDefault(); onRegion(e.target.getAttribute('data-id'));
    }
  });

  /* ---------- rounds ---------- */
  function stopTimers() { clearInterval(state.qTimer); clearInterval(state.clock); state.qTimer = state.clock = null; }

  function newRound(ids) {
    stopTimers(); clearMarks();
    state.queue = shuffle(ids || units().map(u => u.id));
    state.i = 0; state.score = 0; state.streak = 0; state.missed = [];
    state.done = false; state.answered = false; state.selected = null; state.showChoices = false;
    state.t0 = Date.now(); state.elapsed = 0;
    state.bestStreak = 0;
    updateStats();
    if (state.mode === 'study') { showStudy(); updateLabels(); setClickable(); return; }
    state.clock = setInterval(() => { state.elapsed = Date.now() - state.t0; sTime.textContent = fmt(state.elapsed); }, 500);
    showQuestion();
  }

  function updateStats() {
    const total = state.queue.length;
    sScore.textContent = state.mode === 'study' ? '—' : state.score + ' / ' + total;
    sStreak.textContent = state.mode === 'study' ? '—' : state.streak;
    sBest.textContent = state.mode === 'study' ? '—' : state.bestStreak;
    sTime.textContent = state.mode === 'study' ? '—' : fmt(state.elapsed);
  }

  /* ---------- study mode ---------- */
  function showStudy() {
    timerBar.classList.remove('on');
    promptEl.innerHTML = `
      <div class="prompt-eyebrow">Study</div>
      <div class="prompt-main" id="stName">Select a region</div>
      <div class="prompt-sub" id="stSub">Every region is labelled. Click or tab to one to see its name in all three scripts.</div>`;
  }
  function studySelect(id) {
    regionG.querySelectorAll('.region').forEach(p => p.classList.remove('is-selected'));
    mark(id, 'is-selected');
    const u = unitById(id), nm = $('stName');
    nm.textContent = dn(u); nm.className = 'prompt-main' + (state.lang === 'en' ? ' en' : '');
    const kind = u.kind === 'city' ? 'City / special city' : 'Province';
    $('stSub').innerHTML = `${esc(fullNames(u))}<br>${kind}${u.hanja ? '' : ' &middot; no standard hanja'}`;
  }

  /* ---------- quiz questions ---------- */
  function showQuestion() {
    state.answered = false; state.pickedWrong = null;
    clearMarks(); setClickable();
    const u = target(), n = state.queue.length;
    const eyebrow = `Question ${state.i + 1} of ${n} &middot; ${state.mode === 'find' ? 'Find the region' : 'Name the region'}`;

    let body;
    if (state.mode === 'find') {
      const missingHanja = state.lang === 'hanja' && !u.hanja;
      body = `<div class="prompt-eyebrow">${eyebrow}</div>
        <div class="prompt-main${state.lang === 'en' ? ' en' : ''}">${esc(dn(u))}</div>
        <div class="prompt-sub">Click it on the map${missingHanja ? ' (no standard hanja &mdash; showing 한글)' : ''}</div>`;
    } else {
      mark(u.id, 'is-target'); mark(u.id, 'pulse');
      body = `<div class="prompt-eyebrow">${eyebrow}</div>
        <div class="prompt-main en">Which region is highlighted?</div>
        <div class="prompt-sub">Type its name in 한글, English or 漢字 &mdash; or show the choices.</div>
        <div class="row"><input class="answer-input" id="ans" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Your answer" placeholder="Type the name&hellip;">
          <button type="button" class="btn primary" id="submit">Check</button></div>
        <div class="choices" id="choices" ${state.showChoices ? '' : 'hidden'}></div>`;
    }
    promptEl.innerHTML = body + `
      <div class="feedback" id="fb" aria-live="polite"></div>
      <div class="row">
        ${state.mode === 'name' ? '<button type="button" class="btn" id="tglChoices">' + (state.showChoices ? 'Hide choices' : 'Show choices') + '</button>' : ''}
        <button type="button" class="btn" id="skip">Skip</button>
        <button type="button" class="btn primary" id="next" hidden>Next &rarr;</button>
      </div>`;

    $('skip').onclick = () => answer({ reason: 'skip' });
    $('next').onclick = nextQuestion;
    if (state.mode === 'name') {
      const input = $('ans');
      $('submit').onclick = submitTyped;
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitTyped(); } });
      $('tglChoices').onclick = () => { state.showChoices = !state.showChoices; $('choices').hidden = !state.showChoices; $('tglChoices').textContent = state.showChoices ? 'Hide choices' : 'Show choices'; };
      buildChoices();
      input.focus({ preventScroll: true });
    }
    startQuestionTimer();
  }

  function buildChoices() {
    const box = $('choices'); if (!box) return;
    box.innerHTML = '';
    units().forEach(u => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.textContent = dn(u); b.setAttribute('data-id', u.id);
      b.onclick = () => answer({ pickedId: u.id });
      box.appendChild(b);
    });
  }

  function submitTyped() {
    const input = $('ans'); if (!input) return;
    const raw = input.value.trim(); if (!raw) { input.focus(); return; }
    const n = norm(raw), u = target();
    if (accepted(u).has(n)) return answer({ pickedId: u.id, typed: raw });
    const other = units().find(x => x.id !== u.id && accepted(x).has(n));
    answer({ pickedId: other ? other.id : null, typed: raw });
  }

  function startQuestionTimer() {
    clearInterval(state.qTimer);
    if (!state.timer) { timerBar.classList.remove('on', 'low'); return; }
    state.remaining = state.timer * 1000;
    timerBar.classList.add('on'); timerBar.classList.remove('low');
    const bar = timerBar.firstElementChild, t0 = Date.now(), total = state.remaining;
    bar.style.transform = 'scaleX(1)';
    state.qTimer = setInterval(() => {
      state.remaining = Math.max(0, total - (Date.now() - t0));
      bar.style.transform = 'scaleX(' + (state.remaining / total) + ')';
      timerBar.classList.toggle('low', state.remaining < total * 0.25);
      if (state.remaining <= 0) answer({ reason: 'timeout' });
    }, 100);
  }

  function feedback(ok, u, o) {
    const full = `<b>${esc(fullNames(u))}</b>`;
    if (ok) return `<b class="lead">Correct.</b> ${full}`;
    if (o.reason === 'timeout') return `<b class="lead">Time's up.</b> It was ${full}.`;
    if (o.reason === 'skip') return `<b class="lead">Skipped.</b> It was ${full}.`;
    if (o.typed) return `<b class="lead">Not quite.</b> You wrote &ldquo;${esc(o.typed)}&rdquo;; it was ${full}.`;
    const picked = o.pickedId && unitById(o.pickedId);
    return `<b class="lead">Not quite.</b> ${picked ? 'You chose <b>' + esc(dn(picked)) + '</b>; the answer is ' : 'It was '}${full}.`;
  }

  function answer(o) {
    if (state.answered || state.done || state.mode === 'study') return;
    state.answered = true; stopQuestionTimer(); setClickable();
    const u = target(), ok = o.pickedId === u.id;
    if (ok) { state.score++; state.streak++; state.bestStreak = Math.max(state.bestStreak, state.streak); }
    else { state.streak = 0; state.missed.push(u.id); }

    regionG.querySelectorAll('.region').forEach(p => p.classList.remove('is-target', 'pulse'));
    mark(u.id, 'is-correct'); setLabel(u.id, true);
    if (!ok && state.mode === 'find' && o.pickedId) { mark(o.pickedId, 'is-wrong'); setLabel(o.pickedId, true); }

    const fb = $('fb'); fb.className = 'feedback ' + (ok ? 'ok' : 'bad'); fb.innerHTML = feedback(ok, u, o);
    const ans = $('ans'), sub = $('submit'), skip = $('skip'), next = $('next');
    if (ans) { ans.disabled = true; if (!ok && !o.typed) ans.value = ''; }
    if (sub) sub.disabled = true;
    const box = $('choices');
    if (box) box.querySelectorAll('button').forEach(b => {
      b.disabled = true;
      if (b.getAttribute('data-id') === u.id) b.classList.add('is-correct');
      else if (b.getAttribute('data-id') === o.pickedId) b.classList.add('is-wrong');
    });
    skip.hidden = true; next.hidden = false;
    next.innerHTML = state.i === state.queue.length - 1 ? 'See results &rarr;' : 'Next &rarr;';
    next.focus({ preventScroll: true });
    updateStats();
  }
  function stopQuestionTimer() { clearInterval(state.qTimer); state.qTimer = null; timerBar.classList.remove('low'); }

  function nextQuestion() {
    if (state.i >= state.queue.length - 1) return finish();
    state.i++; showQuestion();
  }

  /* ---------- results ---------- */
  function finish() {
    stopTimers(); state.done = true; state.elapsed = Date.now() - state.t0;
    timerBar.classList.remove('on'); clearMarks(); setClickable(); updateStats();
    const total = state.queue.length, pct = Math.round(100 * state.score / total);
    const bkey = ['best', KEY, state.set, state.mode].join('.');
    const prev = store.get(bkey, null);
    const better = !prev || state.score > prev.score || (state.score === prev.score && state.elapsed < prev.time);
    if (better) store.set(bkey, { score: state.score, total, time: state.elapsed });
    const best = better ? { score: state.score, total, time: state.elapsed } : prev;
    const missedUnits = state.missed.map(unitById);
    promptEl.innerHTML = `<div class="results">
      <div class="prompt-eyebrow">Round complete</div>
      <div class="big">${state.score} / ${total}</div>
      <div class="prompt-sub">${pct}% &middot; best streak ${state.bestStreak} &middot; ${fmt(state.elapsed)}${better ? ' &middot; <span style="color:var(--accent)">new personal best</span>' : ' &middot; personal best ' + best.score + ' / ' + best.total + ' in ' + fmt(best.time)}</div>
      ${missedUnits.length ? '<div class="prompt-sub" style="margin-top:.9rem">To review:</div><ul class="missed">' + missedUnits.map(u => `<li>${esc(u.ko)} <span class="hz">${esc(u.hanja || '')}</span> &middot; ${esc(u.en)}</li>`).join('') + '</ul>' : '<div class="prompt-sub" style="margin-top:.9rem">Perfect round &mdash; nothing to review.</div>'}
      <div class="row">
        ${missedUnits.length ? '<button type="button" class="btn primary" id="retry">Retry missed (' + missedUnits.length + ')</button>' : ''}
        <button type="button" class="btn ${missedUnits.length ? '' : 'primary'}" id="again">New round</button>
      </div></div>`;
    const retry = $('retry'); if (retry) retry.onclick = () => newRound(state.missed.slice());
    $('again').onclick = () => newRound();
    // highlight the missed regions on the map so they can be reviewed in place
    missedUnits.forEach(u => { mark(u.id, 'is-wrong'); setLabel(u.id, true); });
  }

  /* ---------- controls ---------- */
  function syncSegs() {
    const set = (id, val) => { const s = $(id); if (s) s.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === String(val)))); };
    set('segMode', state.mode); set('segLang', state.lang); set('segSet', state.set); set('segTimer', state.timer);
  }

  $('segMode').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.getAttribute('data-v') === state.mode) return;
    state.mode = b.getAttribute('data-v'); syncSegs(); refreshAria(); newRound();
  });
  $('segLang').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    state.lang = b.getAttribute('data-v'); store.set('lang', state.lang); syncSegs();
    labelG.querySelectorAll('.lbl').forEach(t => { if (t.getAttribute('visibility') === 'visible') setLabel(t.getAttribute('data-id'), true); });
    if (state.mode === 'study') { updateLabels(); const sel = regionG.querySelector('.is-selected'); if (sel) studySelect(sel.getAttribute('data-id')); }
    else if (!state.done) {
      // re-render the prompt in the new language without losing the current question or its answer state
      const keepAnswered = state.answered;
      if (!keepAnswered) { const typed = $('ans') ? $('ans').value : ''; showQuestion(); if (typed && $('ans')) $('ans').value = typed; }
      else { const box = $('choices'); if (box) box.querySelectorAll('button').forEach(b => { b.textContent = dn(unitById(b.getAttribute('data-id'))); }); }
    }
  });
  const segSet = $('segSet');
  if (segSet) segSet.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.getAttribute('data-v') === state.set) return;
    state.set = b.getAttribute('data-v'); syncSegs(); buildMap(); newRound();
  });
  $('segTimer').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    state.timer = Number(b.getAttribute('data-v')); store.set('timer', state.timer); syncSegs();
    if (state.mode !== 'study' && !state.answered && !state.done) startQuestionTimer();
    else if (!state.timer) timerBar.classList.remove('on');
  });

  /* ---------- go ---------- */
  if (!['ko', 'en', 'hanja'].includes(state.lang)) state.lang = 'ko';
  if (![0, 10, 20, 30].includes(state.timer)) state.timer = 0;
  syncSegs(); buildMap(); newRound();
})();
