/* The System gym tracker — UI. Depends on core.js (window.Core).
 * Everything is built around one goal plan: today's mission, fuel, weigh-in, weekly adjustments.
 */
(function () {
  'use strict';
  const C = window.Core;
  const esc = C.escapeHtml;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const main = $('#main');
  const sheetEl = $('#sheet');
  const modalEl = $('#modal');
  const TAB_KEY = 'system.gym.tab';
  const SHOP_KEY = 'system.gym.shop.v1';
  const SOUND_KEY = 'system.gym.sound';
  const TABS = ['home', 'plan', 'food', 'log', 'quests', 'stats', 'history'];
  const ATTR_INFO = {
    STR: 'Best estimated 1RMs', END: 'Volume & training days', AGI: 'Cardio minutes',
    VIT: 'Training days', INT: 'Records broken', SEN: 'Daily quests'
  };
  const DAY_ABBR = { ua: 'UA', la: 'LA', walk: 'Walk', ub: 'UB', lb: 'LB', x: 'Opt', rest: 'Rest' };

  let state = loadState();
  // The Daily Quest is the main programme: switch it on once for everyone (it can still be turned off on the Plan tab).
  // Switched to the One-Punch routine with jump rope as the cardio (once).
  if (!localStorage.getItem('system.gym.opm')) {
    C.setHunterCardio(state, 'rope');
    try { localStorage.setItem('system.gym.opm', '1'); localStorage.setItem(C.STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  if (!localStorage.getItem('system.gym.questmain')) {
    C.setHunter(state, true, C.dateKey(new Date()));
    try { localStorage.setItem('system.gym.questmain', '1'); localStorage.setItem(C.STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  let draft = loadDraft();
  let tab = TABS.includes(localStorage.getItem(TAB_KEY)) ? localStorage.getItem(TAB_KEY) : 'home';
  let a = null; // current analysis
  const ui = { open: {}, recipe: {}, confirmDel: null, skill: null, filter: 'all', query: '', editQuests: false, confirmRestore: false, armStart: null, menuDay: null, weighKg: null, su: null };
  /** One-tap foods for the "Other food" sheet (typical portions, approximate). */
  const QUICK_FOODS = [
    ['Coffee with milk', 40, 2], ['Piece of fruit', 90, 1], ['Protein bar', 200, 20], ['Handful of nuts', 180, 6],
    ['Chocolate bar', 250, 3], ['Sandwich', 400, 20], ['Slice of pizza', 285, 12], ['Burger', 550, 28],
    ['Fries (medium)', 350, 4], ['Beer 0.5 L', 210, 2], ['Glass of wine', 125, 0], ['Soft drink 0.33 L', 140, 0],
    ['Kebab / wrap', 650, 32], ['Restaurant meal', 900, 40]
  ];
  let modalQueue = [];

  /* ---------- storage ---------- */
  function loadState() {
    try {
      const raw = localStorage.getItem(C.STORAGE_KEY);
      return raw ? C.normalizeState(JSON.parse(raw)) : C.emptyState();
    } catch (e) {
      return C.emptyState();
    }
  }
  function save() {
    try { localStorage.setItem(C.STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { toast('Storage full — export a backup'); }
  }
  function newDraft() { return { date: today(), name: '', exercises: [] }; }
  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(C.DRAFT_KEY) || 'null');
      if (d && C.isValidKey(d.date) && Array.isArray(d.exercises)) return d;
    } catch (e) { /* ignore */ }
    return newDraft();
  }
  function saveDraft() {
    try { localStorage.setItem(C.DRAFT_KEY, JSON.stringify(draft)); } catch (e) { /* ignore */ }
  }
  function loadShop() {
    try {
      const s = JSON.parse(localStorage.getItem(SHOP_KEY) || 'null');
      if (s && s.week === C.weekStart(today()) && Array.isArray(s.done)) return s;
    } catch (e) { /* ignore */ }
    return { week: C.weekStart(today()), done: [] };
  }
  function saveShop(s) {
    try { localStorage.setItem(SHOP_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  }

  /* ---------- helpers ---------- */
  function today() { return C.dateKey(new Date()); }
  function fmtDate(k, long) {
    const t = today();
    if (k === t) return 'Today';
    if (k === C.addDays(t, -1)) return 'Yesterday';
    return C.parseKey(k).toLocaleDateString(undefined, long
      ? { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }
      : { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function fmtShort(k) { return C.parseKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
  function fmtKg(n) {
    n = Math.round(n || 0);
    return n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
  }
  function fmtK(n) { return Math.round(n).toLocaleString('en-US'); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function signed(n, dp) { return (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(dp == null ? 1 : dp); }
  function panel(title, body, cls, extraHead, id) {
    return '<section class="panel ' + (cls || '') + '"' + (id ? ' id="' + id + '"' : '') + '>' +
      (title ? '<div class="sec-row"><h2 class="sec-title">' + nice(title) + '</h2>' + (extraHead || '') + '</div>' : '') +
      body + '</section>';
  }
  function nice(t) { return t.charAt(0) + t.slice(1).toLowerCase(); }
  function largeTitle(t, sub, extra) {
    return '<div class="large"><div><h1>' + esc(t) + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (extra || '') + '</div>';
  }
  function seg(action, key, value, options, label) {
    return '<div class="seg" role="group" aria-label="' + esc(label) + '">' + options.map((o) =>
      '<button data-action="' + action + '" data-k="' + key + '" data-v="' + o[0] + '" aria-pressed="' + (value === o[0]) + '">' + esc(o[1]) + '</button>').join('') + '</div>';
  }

  /* ---------- steppers: tap or hold − / + instead of typing ---------- */
  function fmtVal(v, dp) { return dp === 1 ? (+v).toFixed(1) : dp === 2 ? C.fmtNum(+v || 0) : String(Math.round(+v || 0)); }
  function stepper(id, unit, label, cls) {
    const d = stepDef(id);
    return '<div class="stepper ' + (cls || '') + '" role="group" aria-label="' + esc(label) + '">' +
      '<button class="st-btn" data-step="-1" data-id="' + esc(id) + '" aria-label="Less ' + esc(label) + '">−</button>' +
      '<output class="st-val" data-out="' + esc(id) + '"><span>' + fmtVal(d.get(), d.dp) + '</span>' + (unit ? '<small>' + esc(unit) + '</small>' : '') + '</output>' +
      '<button class="st-btn" data-step="1" data-id="' + esc(id) + '" aria-label="More ' + esc(label) + '">+</button></div>';
  }
  function stepDef(id) {
    const prof = state.settings.profile;
    switch (id) {
      case 'w': return { get: () => ui.weighKg, set: (v) => { ui.weighKg = v; }, step: 0.1, min: 20, max: 400, dp: 1 };
      case 'su-kg': return { get: () => ui.su.kg, set: (v) => { ui.su.kg = v; }, step: 0.5, min: 30, max: 300, dp: 1 };
      case 'su-h': return { get: () => ui.su.h, set: (v) => { ui.su.h = v; }, step: 1, min: 120, max: 230, dp: 0 };
      case 'su-age': return { get: () => ui.su.age, set: (v) => { ui.su.age = v; }, step: 1, min: 13, max: 100, dp: 0 };
      case 'set-h': return { get: () => prof.height, set: (v) => { prof.height = v; save(); }, step: 1, min: 120, max: 230, dp: 0 };
      case 'set-age': return { get: () => prof.age, set: (v) => { prof.age = v; save(); }, step: 1, min: 13, max: 100, dp: 0 };
    }
    const m = /^s:(.+):(\d+):(kg|reps|min|km)$/.exec(id);
    if (!m) return null;
    const ex = findDraftEx(m[1]);
    const i = Number(m[2]), f = m[3];
    const s = ex && ex.sets[i];
    if (!s) return null;
    const cur = C.num(s[f]);
    return {
      get: () => C.num(s[f]),
      set: (v) => {
        const old = s[f];
        s[f] = v ? String(v) : '';
        // carry the change to the later sets that still had the same value and are not ticked yet
        for (let j = i + 1; j < ex.sets.length; j++) {
          const t = ex.sets[j];
          if (t.done || String(t[f]) !== String(old)) continue;
          t[f] = s[f];
          const o = $('[data-out="' + CSS.escape('s:' + ex.k + ':' + j + ':' + f) + '"] span');
          if (o) o.textContent = fmtVal(C.num(t[f]), f === 'kg' || f === 'km' ? 2 : 0);
        }
        saveDraft();
        updateBar();
      },
      step: f === 'kg' ? (cur < 20 ? 1 : 2.5) : f === 'km' ? 0.5 : 1,
      min: 0, max: f === 'reps' ? 100 : 600, dp: f === 'kg' || f === 'km' ? 2 : 0
    };
  }
  function doStep(id, dir) {
    const d = stepDef(id);
    if (!d) return;
    const v = Math.min(d.max, Math.max(d.min, C.round((d.get() || 0) + dir * d.step, 2)));
    d.set(v);
    const out = $('[data-out="' + CSS.escape(id) + '"] span');
    if (out) out.textContent = fmtVal(v, d.dp);
  }
  let holdTimer = null, lastPointerStep = 0;
  function stopHold() { clearTimeout(holdTimer); holdTimer = null; }
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-step]');
    if (!b || e.button > 0) return;
    stopHold();
    const id = b.dataset.id, dir = Number(b.dataset.step);
    lastPointerStep = Date.now();
    doStep(id, dir);
    let n = 0;
    holdTimer = setTimeout(function again() {
      lastPointerStep = Date.now();
      doStep(id, dir * (n++ > 12 ? 5 : 1));
      holdTimer = setTimeout(again, 75);
    }, 420);
  });
  ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, () => { if (holdTimer) lastPointerStep = Date.now(); stopHold(); }));
  window.addEventListener('blur', stopHold);

  function chip(p) { return '<span class="chip p-' + p + '">' + esc(C.PART_LABEL[p]) + '</span>'; }
  function pic(id, cls) { return window.Pics ? window.Pics.svg(C.findExercise(state, id) || { id }, cls) : ''; }
  function exName(id) { const d = C.findExercise(state, id); return d ? d.name : id; }
  function sessionTitle(ses) {
    if (ses.quick) return ses.rest ? 'Rest day' : 'Quick log';
    return ses.name || 'Training session';
  }
  function bar(value, max, cls, label) {
    const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
    return '<div class="pbar ' + (cls || '') + '" role="progressbar" aria-label="' + esc(label) + '" aria-valuemin="0" aria-valuemax="' + Math.round(max) + '" aria-valuenow="' + Math.round(value) + '"><i style="width:' + pct.toFixed(1) + '%"></i></div>';
  }
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
  }
  function typing() {
    const el = document.activeElement;
    return el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  }
  function targets() { return C.dietTargets(state, today()); }

  /* ---------- render ---------- */
  function render() {
    a = C.analyze(state, today());
    $('#topLevel').textContent = 'Level ' + a.level.level + ' · ' + (a.rank.rank === 'National' ? 'National' : a.rank.rank + '-Rank');
    const navTab = tab === 'history' ? 'stats' : tab === 'quests' ? 'home' : tab;
    $$('.tab').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === navTab ? 'page' : 'false'));
    main.classList.toggle('has-bar', tab === 'log');
    document.body.classList.toggle('has-bar', tab === 'log');
    document.body.classList.toggle('has-rest', tab === 'log' && !!draft.rest);
    main.innerHTML = VIEWS[tab]();
    if (tab === 'stats') wireStats();
  }
  function setTab(t, anchor) {
    if (!TABS.includes(t)) return;
    tab = t;
    localStorage.setItem(TAB_KEY, t);
    ui.confirmDel = null;
    ui.armStart = null;
    render();
    const el = anchor && document.getElementById(anchor);
    if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
  }

  /** run a mutation and announce a level up if it caused one */
  function mutate(fn) {
    const before = a || C.analyze(state, today());
    fn();
    save();
    render();
    if (a.level.level > before.level.level) {
      showModal([levelUpScreen({ levelBefore: before.level.level, levelAfter: a.level.level, rankBefore: before.rank.rank, rankAfter: a.rank.rank })]);
    }
    return before;
  }

  /* ================= HOME ================= */
  function setupPanel() {
    const s = state.settings, p = s.profile;
    if (!ui.su) ui.su = { kg: 80, h: 180, age: 30, sex: p.sex, mode: s.plan.mode, phase: s.plan.phase };
    const u = ui.su;
    const row = (label, ctl) => '<div class="form-row"><span>' + label + '</span>' + ctl + '</div>';
    return panel('WELCOME',
      '<p class="sub mt0">Set your stats once with + and −. They stay on this phone and set your calories and protein.</p>' +
      row('Weight', stepper('su-kg', 'kg', 'Weight')) +
      row('Height', stepper('su-h', 'cm', 'Height')) +
      row('Age', stepper('su-age', '', 'Age')) +
      row('Sex', seg('su', 'sex', u.sex, [['male', 'Male'], ['female', 'Female']], 'Sex')) +
      row('Train at', seg('su', 'mode', u.mode, [['gym', 'Gym'], ['home', 'Home']], 'Where you train')) +
      '<div class="form-row col"><span>What do you see in the mirror?</span>' +
      seg('su', 'phase', u.phase, Object.keys(C.PHASES).map((k) => [k, C.PHASES[k].check]), 'Phase') + '</div>' +
      '<p class="sub">Morning, before eating, good light, relaxed. This picks your phase: ' + esc(C.PHASES[u.phase].label.toLowerCase()) + '.</p>' +
      '<button class="btn primary block big" data-action="setup">Start the plan</button>', 'setup');
  }

  function rankHex(rank) {
    const label = rank.rank === 'National' ? 'N' : rank.rank;
    return '<svg class="rank-hex" viewBox="0 0 84 94" role="img" aria-label="Rank ' + esc(rank.rank) + '">' +
      '<polygon points="42,3 81,25 81,69 42,91 3,69 3,25" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<polygon points="42,11 74,29 74,65 42,83 10,65 10,29" fill="var(--surface-2)" stroke="var(--line)" stroke-width="1"/>' +
      '<text x="42" y="55" text-anchor="middle" font-size="34" font-weight="700" fill="var(--text)">' + esc(label) + '</text>' +
      '<text x="42" y="73" text-anchor="middle" font-size="9" letter-spacing="2" fill="var(--muted)">' + (rank.rank === 'National' ? 'NATIONAL' : 'RANK') + '</text>' +
      '</svg>';
  }

  function goalLine() {
    const tr = C.weightTrend(state, a.today);
    const cp = C.checkpoint(state, a.today);
    const bits = ['<b>' + esc(C.PHASES[state.settings.plan.phase].label) + '</b>'];
    if (tr.current) bits.push(tr.current.toFixed(1) + ' kg');
    if (tr.rate1 != null) bits.push(signed(tr.rate1) + ' kg/wk');
    if (state.settings.plan.start) bits.push('Week ' + cp.week);
    if (state.settings.plan.start) bits.push(cp.due ? '<span class="accent">Checkpoint today</span>' : 'Checkpoint in ' + plural(cp.next, 'day'));
    return '<p class="goal-line">' + bits.join(' · ') + '</p>';
  }

  function statusWindow() {
    const lv = a.level, st = a.streak;
    return panel('STATUS',
      '<div class="status-top"><div>' +
        '<div class="kv">Name<b>' + esc(state.settings.name) + '</b></div>' +
        '<div class="kv">Title<b>' + esc(a.title) + '</b></div>' +
        '<div class="level-wrap"><span class="level-num num">' + lv.level + '</span><span class="level-lbl">Level</span></div>' +
      '</div>' + rankHex(a.rank) + '</div>' +
      '<div class="xpbar" role="progressbar" aria-label="XP to next level" aria-valuemin="0" aria-valuemax="' + lv.need + '" aria-valuenow="' + lv.into + '"><i style="width:' + (lv.pct * 100).toFixed(1) + '%"></i></div>' +
      '<div class="xp-meta"><span>XP ' + lv.into + ' / ' + lv.need + '</span><span>Total ' + lv.xp + '</span></div>' +
      '<div class="streak' + (st.current ? '' : ' cold') + '"><span class="num">' + st.current + '</span><div><div class="streak-l">Day streak</div>' +
      '<div class="sub">Best ' + st.longest + '</div></div></div>',
      'status');
  }

  function ringSvg(rings) {
    let s = '<svg class="rings" viewBox="0 0 120 120" aria-hidden="true">';
    rings.forEach((r, i) => {
      const rad = 52 - i * 15, c = 2 * Math.PI * rad, pct = Math.max(0, Math.min(1, r.pct));
      s += '<circle cx="60" cy="60" r="' + rad + '" fill="none" stroke="' + r.color + '" stroke-opacity="0.22" stroke-width="12"/>' +
        '<circle cx="60" cy="60" r="' + rad + '" fill="none" stroke="' + r.color + '" stroke-width="12" stroke-linecap="round" transform="rotate(-90 60 60)"' +
        ' stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - pct)).toFixed(1) + '"' + (pct ? '' : ' stroke-opacity="0"') + '/>';
    });
    return s + '</svg>';
  }
  /** Third activity ring: the Daily Quest when it is on. */
  function questRing() {
    const st = C.hunterStatus(state, a.today);
    if (!st.target || !state.settings.hunter.on) return null;
    return { color: 'var(--r3)', pct: st.target.rest ? 1 : st.pct, label: 'Quest', val: st.target.rest ? 'Rest day' : st.complete ? 'Cleared' : Math.round(st.pct * 100) + '%', unit: '' };
  }
  function todayCard() {
    const t = targets();
    const f = C.foodTotals(state, a.today);
    const pd = C.planDay(state, a.today);
    const done = a.todayQuests.auto.mission;
    const rings = [
      { color: 'var(--r1)', pct: f.kcal / t.kcal, label: 'Calories', val: fmtK(f.kcal) + ' / ' + fmtK(t.kcal), unit: 'kcal' },
      { color: 'var(--r2)', pct: f.p / t.protein, label: 'Protein', val: f.p + ' / ' + t.protein, unit: 'g' },
      questRing() || { color: 'var(--r3)', pct: done ? 1 : 0, label: pd.ex.length ? 'Workout' : 'Recovery', val: done ? 'Done' : pd.ex.length ? pd.name : 'Rest', unit: '' }
    ];
    const legend = rings.map((r) => '<div class="rl"><span class="rk" style="color:' + r.color + '">' + r.label + '</span><span class="rv">' + esc(r.val) + (r.unit ? ' <small>' + r.unit + '</small>' : '') + '</span></div>').join('');
    const lv = a.level, st = a.streak;
    const total = a.todayQuests.autoTotal + state.settings.quests.length;
    return '<section class="panel today">' +
      '<div class="today-top">' + ringSvg(rings) + '<div class="legend-col">' + legend + '</div></div>' +
      '<button class="level-row" data-tab="quests"><div class="lr-top"><span><b>Level ' + lv.level + '</b> · ' + esc(a.rank.rank === 'National' ? 'National' : a.rank.rank + '-Rank') + '</span>' +
      '<span class="muted">' + (st.current ? st.current + '-day streak' : 'No streak yet') + ' · Quests ' + a.todayQuests.doneCount + '/' + total + ' ›</span></div>' +
      '<div class="xpbar" role="progressbar" aria-label="XP to next level" aria-valuemin="0" aria-valuemax="' + lv.need + '" aria-valuenow="' + lv.into + '"><i style="width:' + (lv.pct * 100).toFixed(1) + '%"></i></div></button>' +
      (state.settings.profile.done ? goalLine() : '') + '</section>';
  }

  /* ---------- Hunter's Daily Quest ---------- */
  const HQ_ROWS = [['push', 'Push-ups', [-10, 10, 25]], ['sit', 'Sit-ups', [-10, 10, 25]], ['squat', 'Squats', [-10, 10, 25]], ['km', 'Run', [-0.5, 0.5, 1]]];
  function hunterStreak() {
    let n = 0;
    for (let d = a.today, i = 0; i < 400; i++, d = C.addDays(d, -1)) {
      const st = C.hunterStatus(state, d);
      if (!st.target) break;
      if (st.target.rest) continue;
      if (st.complete) n++;
      else if (d !== a.today) break;
    }
    return n;
  }
  function hunterPanel() {
    const st = C.hunterStatus(state, a.today), t = st.target;
    if (!t || !state.settings.hunter.on) return '';
    const y = C.addDays(a.today, -1);
    const ys = C.hunterStatus(state, y);
    const streak = hunterStreak();
    let h = '<section class="panel hunter" id="hunter"><div class="hq-head"><span class="n-ico" aria-hidden="true">!</span><div class="hq-ttl"><div class="hq-k">Daily Quest</div>' +
      '<div class="hq-t">One-Punch routine</div></div><span class="hq-w">Week ' + t.week + (t.full ? ' · full quest' : ' of 10') + '</span></div>';
    if (ys.counts && !ys.complete && y >= state.settings.hunter.start) h += '<div class="hq-pen"><b>Penalty Zone.</b> Yesterday\'s quest was not cleared. The quest streak starts again today.</div>';
    if (t.rest) {
      h += '<p class="sub">Sunday: the System grants rest. Recover; the quest resumes tomorrow.</p>' +
        '<div class="hq-row"><div class="hq-top"><span class="hq-l">Tomorrow\'s cardio</span></div>' + cardioChips() + '<p class="sub hq-note">' + cardioWorth() + '</p></div>';
    } else {
      h += HQ_ROWS.map((r) => {
        if (r[0] === 'km') return cardioRow(st, t);
        const f = r[0], done = st.done[f], goal = t[f], ok = done >= goal;
        const unit = f === 'km' ? ' km' : '';
        return '<div class="hq-row' + (ok ? ' ok' : '') + '"><div class="hq-top"><span class="hq-l">' + (ok ? '✓ ' : '') + r[1] + '</span><span class="num">' +
          (f === 'km' ? done.toFixed(1) : done) + ' / ' + goal + unit + '</span></div>' + bar(done, goal, ok ? 'ok' : '', r[1]) +
          '<div class="hq-btns">' + r[2].map((d) => '<button class="btn small' + (d < 0 ? ' ghost' : ' tinted') + '" data-action="hq" data-f="' + f + '" data-d="' + d + '"' +
            (d < 0 && !done ? ' disabled' : '') + ' aria-label="' + (d < 0 ? 'Undo ' : 'Add ') + Math.abs(d) + unit + ' ' + r[1] + '">' + (d > 0 ? '+' : '−') + Math.abs(d) + (f === 'km' ? ' km' : '') + '</button>').join('') + '</div></div>';
      }).join('');
      h += st.complete ? '<p class="cleared">Quest cleared · +' + (C.XP.hunter + C.XP.dailyQuest) + ' XP</p>'
        : '<p class="sub">Split it up through the day. Shins sore? Switch the cardio to bike or swim above for a day. Stop if something hurts.</p>';
    }
    h += '<p class="sub hq-streak">' + (streak ? streak + '-day quest streak' : 'Clear today to start a quest streak') + '</p>';
    return h + '</section>';
  }
  const IMPACT = { high: 'High impact', low: 'Low impact', none: 'No impact' };
  function cardioChips() {
    const id = C.hunterCardio(state.settings.hunter.cardio).id;
    return '<div class="hq-acts" role="group" aria-label="Activity for the run">' + C.HUNTER_CARDIO.map((x) =>
      '<button class="hq-chip" data-action="hq-act" data-v="' + x.id + '" aria-pressed="' + (x.id === id) + '">' + esc(x.label) + '</button>').join('') + '</div>';
  }
  /** One line on what the picked activity is worth, e.g. "7 min bike = 1 run km · Low impact". */
  function cardioWorth() {
    const c = C.hunterCardio(state.settings.hunter.cardio);
    return c.id === 'run' ? 'Running · High impact' : (c.unit === 'km' ? C.fmtNum(c.per) + ' km' : c.per + ' min') + ' ' + esc(c.label.toLowerCase()) + ' = 1 run km · ' + IMPACT[c.impact];
  }
  function cardioRow(st, t) {
    const c = C.hunterCardio(state.settings.hunter.cardio), done = st.done.km, goal = t.km, ok = done >= goal;
    const left = C.kmToCardio(c.id, goal - done);
    const chips = cardioChips();
    const amt = (d) => (c.unit === 'km' ? C.fmtNum(Math.abs(d)) + ' km' : Math.abs(d) + ' min');
    const btns = c.steps.map((d) => {
      const km = C.cardioToKm(c.id, d);
      return '<button class="btn small' + (d < 0 ? ' ghost' : ' tinted') + '" data-action="hq" data-f="km" data-d="' + km + '" data-a="' + c.id + '"' +
        (d < 0 && !done ? ' disabled' : '') + ' aria-label="' + (d < 0 ? 'Undo ' : 'Add ') + amt(d) + ' ' + esc(c.label) + '">' + (d > 0 ? '+' : '−') + amt(d) + '</button>';
    }).join('');
    const note = '<p class="sub hq-note">' + IMPACT[c.impact] + (c.id === 'rope' ? ' · soft floor or mat, split into rounds' : '') +
      (ok ? '' : ' · ' + (c.unit === 'km' ? C.fmtNum(left) + ' km' : left + ' min') + ' to go') + '</p>';
    const inUnit = (km) => (c.unit === 'km' ? C.fmtNum(C.kmToCardio(c.id, km)) + ' km' : Math.round(km * c.per) + ' min');
    return '<div class="hq-row' + (ok ? ' ok' : '') + '"><div class="hq-top"><span class="hq-l">' + (ok ? '✓ ' : '') + esc(c.label) + '</span><span class="num">' +
      (c.unit === 'km' ? C.fmtNum(C.kmToCardio(c.id, done)) : Math.round(done * c.per)) + ' / ' + inUnit(goal) + '</span></div>' + bar(done, goal, ok ? 'ok' : '', 'Run') + chips +
      '<div class="hq-btns">' + btns + '</div>' + note + '</div>';
  }
  function hunterPlanPanel(t) {
    const h = state.settings.hunter;
    const cur = h.on && h.start ? C.hunterTarget(state, a.today) : null;
    const c = C.hunterCardio(h.cardio);
    const amt = (km) => (c.unit === 'km' ? C.fmtNum(C.kmToCardio(c.id, km)) + ' km' : Math.round(km * c.per) + ' min');
    const rows = C.HUNTER_LEVELS.map((lv, i) => '<tr' + (cur && cur.level === i + 1 ? ' class="cur"' : '') + '><td>Week ' + (i + 1) + (i === 9 ? '+' : '') + '</td><td>' + lv.reps + '</td><td>' + amt(lv.km) + '</td></tr>').join('');
    return panel('DAILY QUEST',
      '<p class="sub mt0">Inspired by Saitama\'s routine in <i>One-Punch Man</i>: 100 push-ups, 100 sit-ups, 100 squats and a 10 km run, every day. ' +
      'Here it starts at 15 reps and climbs to 100 over 10 weeks, with jump rope in place of the run. The Gym / Home strength plan is the optional extra.</p>' +
      seg('hunter', 'on', h.on ? 'on' : 'off', [['on', 'Quest on'], ['off', 'Off']], 'Daily Quest') +
      (h.on ? '<div class="hq-pick"><div class="hq-l">Cardio</div>' + cardioChips() + '<p class="sub hq-note">' + cardioWorth() + '</p></div>' : '') +
      '<table class="hq-table"><thead><tr><th></th><th>Push-ups, sit-ups, squats</th><th>' + esc(c.label) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<ul class="rules">' +
      '<li><b>Every day except Sunday.</b> Sunday is rest; it never breaks your streak.</li>' +
      '<li><b>Split it up.</b> Sets of 10–25 through the day count. Knee push-ups count while you build up.</li>' +
      '<li><b>Jump rope in rounds.</b> e.g. 1 min on, 30 s off. Low, easy bounces on the balls of your feet, on wood, rubber or a mat, not concrete.</li>' +
      '<li><b>Why it stops at 30 min:</b> the story\'s 10 km run would be about 60 min of rope a day, and daily rope that long is a shin-splint risk. 30 min of rope is roughly the effort of a 5 km run.</li>' +
      '<li><b>Shins or calves sore?</b> Switch the cardio to bike, swim, row or elliptical for a day. They count by effort: 6 min rope = 7 min bike = 8 min swim, row or elliptical.</li>' +
      '<li><b>Miss a day</b> and you land in the Penalty Zone: the streak resets. No extra punishment reps.</li>' +
      '<li><b>Pain is a stop sign.</b> Sore is normal; sharp or joint pain means drop back a week.</li>' +
      '<li><b>Food follows.</b> The cardio is added to your calorie target' + (t.run ? ' (today +' + t.run + ' kcal)' : '') + ', with add-on snacks in your meals.</li></ul>' +
      '<p class="sub">Why a ramp: fitness writers call the full routine too much for beginners (Healthline, Marathon Handbook, Hevy), and jump rope coaches start beginners at 5–10 minutes and warn about shin splints from doing too much too soon. Not medical advice.</p>', 'hq-plan', '', 'hunter-plan');
  }

  function penaltyPanel() {
    return panel('PENALTY ZONE',
      '<p>Streak lost. The System has noted your absence.<br>Log a training or rest day to begin a new streak.</p>', 'penalty');
  }

  function checkpointPanel() {
    return panel('CHECKPOINT',
      '<p class="sub mt0">Four more weeks done. Take a progress photo in the same spot and light as last time, then do the mirror check. If your abs now show on a cut, switch to lean gain.</p>' +
      '<button class="btn block" data-tab="plan">Review phase</button>', 'checkpoint');
  }

  function missionPanel() {
    const pd = C.planDay(state, a.today);
    const done = a.todayQuests.auto.mission;
    const mode = pd.mode === 'home' ? 'HOME' : 'GYM';
    let body = '<div class="row between"><div><h3 class="m-title">' + esc(pd.name) + '</h3><p class="sub mt0">' + esc(pd.focus) + '</p></div>' +
      (pd.ex.length ? '<span class="tag">' + mode + '</span>' : '') + '</div>';
    if (pd.ex.length) {
      body += '<ul class="ex-list">' + pd.ex.map((t) => '<li><span class="exn">' + pic(t.id, 'sm') + esc(exName(t.id)) + '</span><span>' + esc(C.targetText(t)) + '</span></li>').join('') + '</ul>';
      if (done) body += '<p class="cleared">Mission cleared</p><button class="btn block ghost" data-action="start-plan" data-day="' + pd.key + '">Log it again</button>';
      else {
        const cont = draft.planDay === pd.key && draft.date === a.today && draft.exercises.length;
        const armed = ui.armStart === pd.key;
        body += '<button class="btn primary block big" data-action="' + (cont ? 'go-log' : 'start-plan') + '" data-day="' + pd.key + '">' +
          (cont ? 'Continue workout' : armed ? 'Replace your current draft?' : 'Start workout') + '</button>';
      }
    } else {
      body += done ? '<p class="cleared">Recovery logged</p>'
        : '<button class="btn primary block big" data-action="quick" data-part="rest">Log rest day</button>';
    }
    return panel('TODAY\'S WORKOUT', body, 'mission');
  }

  function fuelPanel(full) {
    const t = targets();
    const f = C.foodTotals(state, a.today);
    const meals = C.planMeals(t.phase, a.today, t.blocks);
    const items = meals.map((m) => {
      const on = f.done.includes(m.id);
      return '<button class="quest" data-action="food" data-id="' + m.id + '" aria-pressed="' + on + '"><span class="box" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
        '<span class="ql">' + esc(m.name) + ' · ' + esc(m.title) + '</span><span class="qx">' + m.kcal + ' kcal · ' + m.p + ' g</span></button>';
    }).join('');
    const extras = f.extra.map((e) => '<div class="extra"><span>' + esc(e.name) + '</span><span class="muted">' + e.kcal + ' kcal · ' + e.p + ' g</span>' +
      '<button class="del-x" data-action="food-del" data-id="' + esc(e.id) + '" aria-label="Remove ' + esc(e.name) + '">×</button></div>').join('');
    const inRange = f.kcal >= t.lo && f.kcal <= t.hi;
    const body = (full ?
      '<div class="fuel-row"><div class="row between"><span class="fl">Calories</span><span class="num">' + fmtK(f.kcal) + ' <span class="muted">/ ' + fmtK(t.kcal) + '</span></span></div>' +
      bar(f.kcal, t.kcal, f.kcal > t.hi ? 'over' : inRange ? 'ok' : '', 'Calories eaten') + '</div>' +
      '<div class="fuel-row"><div class="row between"><span class="fl">Protein</span><span class="num">' + f.p + ' g <span class="muted">/ ' + t.protein + ' g</span></span></div>' +
      bar(f.p, t.protein, f.p >= t.protein ? 'ok' : '', 'Protein eaten') + '</div>' +
      '<p class="sub">Target ' + fmtK(t.lo) + '–' + fmtK(t.hi) + ' kcal · fat ' + t.fat + ' g · carbs ' + t.carbs + ' g' + (t.run ? ' · includes +' + t.run + ' kcal for the quest run' : '') + '</p>' : '<p class="sub mt0">Tap a meal when you have eaten it.</p>') +
      items + extras +
      '<div class="row" style="margin-top:10px"><button class="btn tinted" data-action="open-food">+ Other food</button>' +
      (full ? '' : '<button class="btn ghost" data-tab="food">Recipes</button>') + '</div>';
    return panel('MEALS TODAY', body, '', '', 'fuel');
  }

  function weighPanel() {
    const tr = C.weightTrend(state, a.today);
    const todayKg = state.weights[a.today];
    if (ui.weighKg == null) ui.weighKg = todayKg || (tr.latest && tr.latest.kg) || state.settings.bodyweight || 80;
    const info = tr.current
      ? '<p class="sub mt0">7-day average <b class="num">' + tr.current.toFixed(1) + ' kg</b>' + (tr.rate1 != null ? ' · ' + signed(tr.rate1) + ' kg vs last week' : '') + '</p>'
      : '<p class="sub mt0">Every morning after the toilet, before eating. Hold + or − to go faster.</p>';
    return panel('WEIGH-IN',
      info + stepper('w', 'kg', 'Weight', 'big') +
      '<button class="btn block big' + (todayKg ? ' tinted' : ' primary') + '" data-action="weigh">' + (todayKg ? 'Update · logged ' + todayKg + ' kg' : 'Save weight') + '</button>');
  }

  function trainedToday() {
    const t = a.today;
    const q = state.sessions['quick-' + t];
    const btns = C.PARTS.map((p) => {
      const d = C.daysSince(a, p);
      const pressed = !!(q && q.parts.includes(p));
      const cls = d === 0 ? 'done' : d === null ? 'never' : d <= 2 ? 'warm' : 'ok';
      const meta = pressed ? 'Done today · +' + C.XP.quickPart : d === 0 ? 'Done today' : d === null ? 'No record' : d === 1 ? '1 day ago' : d + ' days ago';
      return '<button class="part-btn ' + cls + '" data-action="quick" data-part="' + p + '" aria-pressed="' + pressed + '">' +
        '<span class="pdot" aria-hidden="true"></span><span class="pname">' + C.PART_LABEL[p] + '</span><span class="pmeta">' + meta + '</span></button>';
    }).join('');
    const rest = !!(q && q.rest);
    const restBtn = '<button class="part-btn rest" data-action="quick" data-part="rest" aria-pressed="' + rest + '">' +
      '<span class="pname">Rest day</span><span class="pmeta">' + (rest ? 'Logged · streak kept' : 'Keeps your streak') + '</span></button>';
    const nu = C.nextUp(a);
    const next = nu
      ? '<p class="next-up">Longest rested: <b>' + C.PART_LABEL[nu.part] + '</b> · ' + (nu.days === null ? 'never trained' : plural(nu.days, 'day')) + '</p>'
      : '<p class="next-up">Every body part cleared today.</p>';
    return panel('QUICK LOG', '<p class="sub mt0">Trained without the workout screen? One tap logs a body part.</p><div class="part-grid">' + btns + restBtn + '</div>' + next);
  }

  function weekStrip() {
    const start = C.weekStart(a.today);
    const L = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
    const cells = L.map((l, i) => {
      const k = C.addDays(start, i);
      const d = a.days[k];
      const parts = d ? C.PARTS.filter((p) => d.parts.has(p)) : [];
      const dots = parts.map((p) => '<i class="dot p-' + p + '" title="' + C.PART_LABEL[p] + '"></i>').join('');
      const rest = d && d.rest && !parts.length;
      const pk = C.PLAN_WEEK[i];
      const cls = (k === a.today ? ' today' : '') + (k > a.today ? ' future' : '') + (C.TRAIN_KEYS.includes(pk) ? ' plan-train' : '');
      const label = l + ' ' + C.parseKey(k).getDate() + ' (plan: ' + DAY_ABBR[pk] + '): ' + (parts.length ? parts.map((p) => C.PART_LABEL[p]).join(', ') : rest ? 'rest' : 'nothing logged');
      return '<div class="wday' + cls + '" aria-label="' + esc(label) + '"><span class="wl">' + l.slice(0, 1) + '</span><span class="wn">' +
        C.parseKey(k).getDate() + '</span><span class="wp">' + DAY_ABBR[pk] + '</span><span class="dots">' + dots + '</span>' + (rest ? '<span class="rest-lbl">REST</span>' : '') + '</div>';
    }).join('');
    const legend = C.PARTS.map((p) => '<span><i class="dot p-' + p + '"></i>' + C.PART_LABEL[p] + '</span>').join('');
    return panel('THIS WEEK', '<div class="week">' + cells + '</div><div class="legend">' + legend + '</div>');
  }

  function radar(attrs) {
    const keys = ['STR', 'END', 'AGI', 'VIT', 'INT', 'SEN'];
    const vals = keys.map((k) => attrs[k]);
    const max = Math.max(50, Math.ceil(Math.max.apply(null, vals) / 25) * 25);
    const cx = 150, cy = 150, R = 96;
    const pt = (i, r) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
      return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
    };
    const poly = (r) => keys.map((_, i) => pt(i, r).map((n) => n.toFixed(1)).join(',')).join(' ');
    let s = '<svg class="radar" viewBox="0 0 300 300" role="img" aria-label="Attribute radar: ' +
      keys.map((k) => k + ' ' + attrs[k]).join(', ') + '">';
    s += '<circle cx="150" cy="150" r="114" fill="none" stroke="var(--line)" stroke-width="1"/>';
    for (let i = 0; i < 72; i++) {
      const ang = (i * Math.PI * 2) / 72;
      const r1 = 114, r2 = i % 6 === 0 ? 106 : 110;
      s += '<line x1="' + (cx + Math.cos(ang) * r1).toFixed(1) + '" y1="' + (cy + Math.sin(ang) * r1).toFixed(1) +
        '" x2="' + (cx + Math.cos(ang) * r2).toFixed(1) + '" y2="' + (cy + Math.sin(ang) * r2).toFixed(1) +
        '" stroke="' + (i % 6 === 0 ? 'var(--muted)' : 'var(--line)') + '" stroke-width="1"/>';
    }
    [0.25, 0.5, 0.75, 1].forEach((f) => {
      s += '<polygon points="' + poly(R * f) + '" fill="none" stroke="var(--line)" stroke-width="1"/>';
    });
    keys.forEach((_, i) => {
      const p = pt(i, R);
      s += '<line x1="150" y1="150" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '" stroke="var(--line)" stroke-width="1"/>';
    });
    const dataPts = vals.map((v, i) => pt(i, (R * Math.min(v, max)) / max).map((n) => n.toFixed(1)).join(',')).join(' ');
    s += '<polygon points="' + dataPts + '" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>';
    vals.forEach((v, i) => {
      const p = pt(i, (R * Math.min(v, max)) / max);
      s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" fill="var(--accent)"/>';
    });
    keys.forEach((k, i) => {
      const p = pt(i, R + 32);
      s += '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] - 2).toFixed(1) + '" text-anchor="middle" fill="var(--muted)">' + k + '</text>' +
        '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] + 12).toFixed(1) + '" text-anchor="middle" fill="var(--text)" font-size="13">' + attrs[k] + '</text>';
    });
    return s + '</svg>';
  }

  function attributes() {
    const grid = Object.keys(ATTR_INFO).map((k) =>
      '<div class="attr"><div class="k">' + k + '</div><div class="v num">' + a.attrs[k] + '</div><div class="d">' + ATTR_INFO[k] + '</div></div>').join('');
    return panel('ATTRIBUTES', radar(a.attrs) + '<div class="attr-grid">' + grid + '</div>');
  }

  function recentClears() {
    const list = C.sortedSessions(state).reverse().slice(0, 5);
    if (!list.length) return panel('RECENT CLEARS', '<p class="empty">No clears yet. Start today\'s mission above.</p>');
    const items = list.map((ses) => {
      const info = a.sessions[ses.id];
      const parts = info.summary.parts;
      const sub = ses.quick
        ? (ses.rest ? 'Recovery' : parts.map(chip).join(''))
        : plural(info.summary.sets, 'set') + ' · ' + fmtKg(info.summary.volume) + ' kg' + (info.prs.length ? ' · <span class="gold">' + plural(info.prs.length, 'record') + '</span>' : '');
      return '<li><div><div class="t">' + esc(sessionTitle(ses)) + ' <span class="s">· ' + esc(fmtDate(ses.date)) + '</span></div><div class="s chip-parts">' + sub + '</div></div>' +
        '<span class="xp-tag">' + (info.xp.total ? '+' + info.xp.total + ' XP' : '—') + '</span></li>';
    }).join('');
    return panel('RECENT CLEARS', '<ul class="list">' + items + '</ul>', '', '<button class="btn small ghost" data-tab="history">See all</button>');
  }

  function viewHome() {
    const cp = C.checkpoint(state, a.today);
    const d = C.parseKey(a.today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    return largeTitle('Today', esc(d)) + (state.settings.profile.done ? '' : setupPanel()) + hunterPanel() + todayCard() + (a.streak.lost ? penaltyPanel() : '') +
      (cp.due ? checkpointPanel() : '') + missionPanel() + fuelPanel(false) + weighPanel() + weekStrip() + trainedToday();
  }

  /* ================= PLAN ================= */
  function viewPlan() {
    const s = state.settings;
    const t = targets();
    const phases = Object.keys(C.PHASES).map((k) =>
      '<button class="phase-btn" data-action="phase" data-phase="' + k + '" aria-pressed="' + (s.plan.phase === k) + '"><strong>' + C.PHASES[k].label + '</strong><span>' + esc(C.PHASES[k].check) + '</span></button>').join('');
    const adv = C.adjustAdvice(state, a.today);
    const advice = adv
      ? '<div class="advice"><p>' + esc(adv.text) + '</p><button class="btn small primary" data-action="apply-adjust" data-delta="' + adv.delta + '">Apply ' + (adv.delta > 0 ? '+' : '−') + Math.abs(adv.delta) + ' kcal</button></div>'
      : '<p class="sub">' + (C.weightTrend(state, a.today).rate1 == null ? 'Weekly calorie advice starts after 2 weeks of weigh-ins (at least 3 a week).' : 'Your weight is moving at the right speed. No change needed this week.') + '</p>';
    const adj = s.plan.kcalAdjust ? '<p class="sub">Manual adjustment: ' + (s.plan.kcalAdjust > 0 ? '+' : '−') + Math.abs(s.plan.kcalAdjust) + ' kcal · <button class="linkbtn" data-action="reset-adjust">reset</button></p>' : '';
    const goal = panel('GOAL',
      '<p class="sub mt0">Pick your phase with the mirror check: morning, before eating, good light, relaxed.</p>' +
      '<div class="phases" role="group" aria-label="Phase">' + phases + '</div>' +
      '<div class="target-big"><span class="num">' + fmtK(t.kcal) + '</span><span>kcal a day</span></div>' +
      '<div class="macros">' +
      '<div class="m"><span class="num">' + t.protein + ' g</span><small>protein · 2.2 g/kg</small></div>' +
      '<div class="m"><span class="num">' + t.fat + ' g</span><small>fat</small></div>' +
      '<div class="m"><span class="num">' + t.carbs + ' g</span><small>carbs</small></div></div>' +
      '<p class="sub">' + esc(C.PHASES[t.phase].rate) + '. Maintenance ≈ ' + fmtK(t.maint) + ' kcal (Mifflin-St Jeor × ' + C.ACTIVITY + ' at ' + t.kg + ' kg). It is an estimate, so the weekly check below corrects it.</p>' +
      advice + adj);
    const week = C.PLAN_WEEK.map((k, i) => {
      const d = C.PLAN[s.plan.mode][k];
      const cls = C.TRAIN_KEYS.includes(k) ? 'pw tr' : 'pw';
      return '<div class="' + cls + '"><b>' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i] + '</b>' + esc(d ? d.name : C.REST_DAYS[k].name.split(' ')[0]) + '</div>';
    }).join('');
    const days = C.TRAIN_KEYS.map((k) => {
      const d = C.PLAN[s.plan.mode][k];
      return '<div class="pday"><h3>' + esc(d.name) + '<small>' + esc(d.focus) + '</small></h3><ul class="ex-list">' +
        d.ex.map((t2) => '<li><span class="exn">' + pic(t2.id, 'sm') + esc(exName(t2.id)) + '</span><span>' + esc(C.targetText(t2)) + '</span></li>').join('') + '</ul>' +
        '<button class="btn small block" data-action="start-plan" data-day="' + k + '">' + (ui.armStart === k ? 'Replace your current draft?' : 'Start ' + esc(d.name)) + '</button></div>';
    }).join('');
    const training = panel('EXTRA STRENGTH',
      '<div class="seg" role="group" aria-label="Where you train">' +
      ['gym', 'home'].map((m) => '<button data-action="mode" data-mode="' + m + '" aria-pressed="' + (s.plan.mode === m) + '">' + (m === 'gym' ? 'Gym' : 'Home') + '</button>').join('') + '</div>' +
      '<p class="sub"><b>Optional, on top of the Daily Quest.</b> Upper / Lower, 4 days a week. Every muscle is trained twice a week, with a walk or rest day after each pair. ' + esc(C.MODE_NOTE[s.plan.mode]) + '</p>' +
      '<div class="pweek">' + week + '</div><div class="pdays">' + days + '</div>', '', '', 'training');
    const rules = panel('RULES',
      '<ul class="rules">' +
      '<li><b>Add weight or reps.</b> When every set hits the top of its range, the Log suggests the next step (+2.5 kg, or +1 kg on light dumbbells).</li>' +
      '<li><b>Train close to failure.</b> End most sets with 1–2 reps left; the last set can go all the way.</li>' +
      '<li><b>Rest.</b> 2–3 min between sets of the big lifts, 60–90 s on small exercises.</li>' +
      '<li><b>Protein every day.</b> Keep it at target on rest days too; carbs and fat are what you adjust.</li>' +
      '<li><b>Checkpoint every 4 weeks.</b> Retake your progress photo and redo the mirror check.</li></ul>' +
      '<p class="sub">Targets follow the ISSN protein position stand (Jäger et al. 2017), Helms et al. 2014 and Iraki et al. 2019; training volume and frequency follow Schoenfeld et al. 2016–2017. Estimates, not medical advice.</p>');
    const hq = s.hunter.on && s.hunter.start ? C.hunterTarget(state, a.today) : null;
    return largeTitle('Plan', 'Daily Quest' + (hq ? ' · week ' + hq.week : '') + ' · ' + esc(C.PHASES[t.phase].label)) + hunterPlanPanel(t) + goal + training + rules;
  }

  /* ================= FOOD ================= */
  function recipeCard(m, t) {
    const open = !!ui.recipe[m.id];
    let h = '<div class="recipe"><button class="hh" data-action="recipe" data-id="' + m.id + '" aria-expanded="' + open + '">' +
      '<span><span class="t">' + esc(m.title) + '</span><br><span class="s">' + esc(m.name) + ' · ' + m.mins + ' min · ' + m.kcal + ' kcal · ' + m.p + ' g protein</span></span><span class="chev" aria-hidden="true">' + (open ? '−' : '+') + '</span></button>';
    if (open) {
      h += '<div class="hd"><h4>You need</h4><ul class="ing">' + m.ing.map((i) =>
        '<li><span>' + esc(i.name) + (i.note ? ' <span class="muted">(' + esc(i.note) + ')</span>' : '') + '</span><span class="num">' + (i.qty == null ? 'to taste' : esc(String(i.qty)) + ' ' + esc(i.unit)) + '</span></li>').join('') + '</ul>' +
        '<h4>How to cook it</h4><ol class="steps">' + m.steps.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol>' +
        (m.prep ? '<p class="sub"><b>Meal prep:</b> ' + esc(m.prep) + '</p>' : '') + '</div>';
    }
    return h + '</div>';
  }
  function viewFood() {
    const t = targets();
    const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const todayIdx = C.weekdayIndex(a.today);
    const sel = ui.menuDay == null ? todayIdx : ui.menuDay;
    const meals = C.planMeals(t.phase, sel, t.blocks);
    const dayK = meals.reduce((n, m) => n + m.kcal, 0), dayP = meals.reduce((n, m) => n + m.p, 0);
    const chips = '<div class="days" role="group" aria-label="Day of the week">' + DAYS.map((d, i) =>
      '<button class="day-chip' + (i === todayIdx ? ' today' : '') + '" data-action="menu-day" data-day="' + i + '" aria-pressed="' + (i === sel) + '">' + d + '</button>').join('') + '</div>';
    const glance = '<ul class="list glance">' + DAYS.map((d, i) => '<li' + (i === sel ? ' class="sel"' : '') + '><div><div class="t">' + d + (i === todayIdx ? ' <span class="muted">· today</span>' : '') + '</div><div class="s">' +
      C.dayMenu(i).map((m) => esc(m.title)).join(' · ') + '</div></div></li>').join('') + '</ul>';
    const recipes = panel('WEEKLY MENU', '<p class="sub mt0">Different meals every day, all close to your ' + esc(C.PHASES[t.phase].label.toLowerCase()) + ' target. Tap a meal for the recipe.</p>' + chips +
      '<div class="day-total"><span>' + DAYS[sel] + (sel === todayIdx ? ' · today' : '') + '</span><span class="num">' + fmtK(dayK) + ' kcal · ' + dayP + ' g protein</span></div>' +
      meals.map((m) => recipeCard(m, t)).join('') +
      '<h4 class="aisle">The week at a glance</h4>' + glance +
      '<p class="sub">Nutrition is estimated from standard food tables. Weigh food with a kitchen scale for the first weeks.</p>');
    const shop = loadShop();
    const groups = C.shoppingList(t.phase, t.blocks);
    const total = groups.reduce((n, g) => n + g.items.length, 0);
    const shopBody = '<p class="sub mt0">Everything for the week\'s menu, Monday to Sunday. ' + shop.done.length + ' / ' + total + ' in the basket. The list resets every Monday.</p>' +
      groups.map((g) => '<h4 class="aisle">' + esc(g.aisle) + '</h4>' + g.items.map((i) => {
        const on = shop.done.includes(i.key);
        return '<button class="quest" data-action="shop" data-key="' + esc(i.key) + '" aria-pressed="' + on + '"><span class="box" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
          '<span class="ql">' + esc(i.name) + (i.note ? '<br><span class="muted small">' + esc(i.note) + '</span>' : '') + '</span><span class="prog">' + esc(i.text) + '</span></button>';
      }).join('')).join('') +
      (shop.done.length ? '<button class="btn small ghost" data-action="shop-reset">Untick all</button>' : '');
    const kitchen = panel('KITCHEN KIT', '<ul class="list">' + C.KITCHEN.filter((k) => !k.phase || k.phase === t.phase).map((k) =>
      '<li><div><div class="t">' + esc(k.name) + '</div><div class="s">' + esc(k.why) + '</div></div></li>').join('') + '</ul>');
    const swaps = panel('SWAPS', '<p class="sub mt0">Keep the portion and the day stays close to target.</p><ul class="list">' + C.SWAPS.map((s) =>
      '<li><div><div class="t">' + esc(s[0]) + '</div><div class="s">⇄ ' + esc(s[1]) + '</div></div></li>').join('') + '</ul>');
    return largeTitle('Food', 'Today: ' + fmtK(C.foodTotals(state, a.today).kcal) + ' of ' + fmtK(t.kcal) + ' kcal') + fuelPanel(true) + recipes + panel('SHOPPING LIST', shopBody) + kitchen + swaps;
  }

  /* ================= LOG ================= */
  function lastText(ex) {
    const last = C.lastPerformance(state, C.exKey(ex), draft.date);
    if (!last) return 'No previous record';
    return 'Last (' + esc(fmtDate(last.date)) + '): ' + last.sets.map((s) => esc(C.fmtSet(last.exercise, s))).join(', ');
  }
  function exCard(ex) {
    const cardio = ex.part === 'cardio';
    const f1 = cardio ? 'min' : 'kg', f2 = cardio ? 'km' : 'reps';
    const u1 = cardio ? 'min' : ex.bw ? '+kg' : 'kg', u2 = cardio ? 'km' : 'reps';
    const tg = ex.target;
    const nDone = ex.sets.filter((x) => x.done).length;
    const all = nDone === ex.sets.length;
    const k = esc(ex.k);
    const rows = ex.sets.map((x, i) =>
      '<div class="set-row' + (x.done ? ' done' : '') + '"><span class="si">' + (i + 1) + '</span>' +
      stepper('s:' + ex.k + ':' + i + ':' + f1, u1, 'Set ' + (i + 1) + ' ' + u1, 'sm') +
      stepper('s:' + ex.k + ':' + i + ':' + f2, u2, 'Set ' + (i + 1) + ' ' + u2, 'sm') +
      '<button class="tick" data-action="set-done" data-k="' + k + '" data-i="' + i + '" aria-pressed="' + !!x.done + '" aria-label="Set ' + (i + 1) + ' done">✓</button></div>').join('');
    return '<section class="panel ex-card' + (all ? ' all' : '') + '" data-card="' + k + '">' +
      '<div class="ex-head">' + (window.Pics ? window.Pics.svg(ex) : '') + '<div class="ex-title"><div class="ex-name">' + esc(ex.name) + '</div><div class="sub">' +
      (tg ? 'Target ' + esc(C.targetText(tg)) : C.PART_LABEL[ex.part]) + ' · ' + nDone + '/' + ex.sets.length + ' done</div></div>' +
      '<button class="btn small ' + (all ? 'tinted' : 'primary') + '" data-action="ex-done" data-k="' + k + '">' + (all ? 'Undo' : 'All done ✓') + '</button></div>' +
      (ex.swapFor ? '<div class="swap">Instead of ' + esc(ex.swapFor) + '</div>' : '') +
      (ex.hint ? '<div class="hint">↑ ' + esc(ex.hint) + '</div>' : '') +
      '<div class="last">' + lastText(ex) + '</div>' + rows +
      '<div class="row ex-foot"><button class="btn small ghost" data-action="add-set" data-k="' + k + '">+ Set</button>' +
      (ex.sets.length > 1 ? '<button class="btn small ghost" data-action="remove-set" data-k="' + k + '" data-i="' + (ex.sets.length - 1) + '">− Set</button>' : '') +
      (C.swapTarget(ex) && !nDone ? '<button class="btn small tinted" data-action="ex-swap" data-k="' + k + '">⇄ ' + (C.swapTarget(ex) === 'home' ? 'Home' : 'Gym') + '</button>' : '') +
      '<button class="btn small ghost" data-action="remove-ex" data-k="' + k + '">Remove</button></div></section>';
  }
  /* ---------- rest timer (state lives in draft.rest = { end, total } so it survives closing the app) ---------- */
  function fmtClock(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function restLeft() { return draft.rest ? (draft.rest.end - Date.now()) / 1000 : 0; }
  function nextSet() {
    for (const ex of draft.exercises) {
      const i = ex.sets.findIndex((x) => !x.done);
      if (i < 0) continue;
      const x = ex.sets[i];
      const what = ex.part === 'cardio' ? (C.num(x.min) || '–') + ' min'
        : (C.num(x.kg) ? C.fmtNum(C.num(x.kg)) + ' kg × ' : ex.bw ? 'bodyweight × ' : '') + (C.num(x.reps) || '–') + (C.num(x.kg) || ex.bw ? '' : ' reps');
      return ex.name + ' · set ' + (i + 1) + ' · ' + what;
    }
    return '';
  }
  function soundOn() { return localStorage.getItem(SOUND_KEY) !== 'off'; }
  let actx = null;
  function ensureAudio() { // must run inside a tap so iOS allows sound later
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (e) { actx = null; }
  }
  function beep() {
    if (!actx || !soundOn()) return;
    const t0 = actx.currentTime;
    [0, 0.25, 0.5].forEach((d, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.3, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
      o.connect(g); g.connect(actx.destination);
      o.start(t0 + d); o.stop(t0 + d + 0.2);
    });
  }
  let wake = null;
  async function keepAwake(on) { // keep the screen on while resting, where the browser allows it
    try {
      if (on && !wake && navigator.wakeLock && !document.hidden) {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => { wake = null; });
      } else if (!on && wake) { const w = wake; wake = null; await w.release(); }
    } catch (e) { wake = null; }
  }
  function startRest(ex) {
    const secs = C.restSeconds(ex);
    if (!secs || !nextSet()) { stopRest(); return; }
    draft.rest = { end: Date.now() + secs * 1000, total: secs };
    saveDraft();
    keepAwake(true);
  }
  function stopRest() {
    if (draft.rest) { draft.rest = null; saveDraft(); }
    keepAwake(false);
  }
  function restHtml() {
    if (!draft.rest) return '';
    const left = restLeft();
    const next = nextSet();
    return '<div class="rest-row" role="timer" aria-label="Rest timer">' +
      '<div class="rest-main"><span class="rest-l">Rest</span><b class="rest-t" id="restTime">' + fmtClock(left) + '</b>' +
      (next ? '<span class="rest-next">Next: ' + esc(next) + '</span>' : '') + '</div>' +
      '<div class="rest-btns"><button class="btn small" data-action="rest-adj" data-d="-15" aria-label="15 seconds less">−15s</button>' +
      '<button class="btn small" data-action="rest-adj" data-d="15" aria-label="15 seconds more">+15s</button>' +
      '<button class="btn small tinted" data-action="rest-skip">Skip</button></div>' +
      '<div class="rest-bar"><i id="restBar" style="width:' + Math.max(0, Math.min(100, (left / draft.rest.total) * 100)).toFixed(1) + '%"></i></div></div>';
  }
  setInterval(() => {
    if (!draft.rest) return;
    const left = restLeft();
    if (left <= 0) {
      const fresh = left > -5; // only ring if we are on time (not when coming back much later)
      stopRest();
      if (fresh) { beep(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
      updateBar();
      const next = nextSet();
      toast(next ? 'Rest over · ' + next.split(' · ').slice(0, 2).join(' · ') : 'Rest over');
      return;
    }
    const t = $('#restTime'); if (t) t.textContent = fmtClock(left);
    const b = $('#restBar'); if (b) b.style.width = Math.min(100, (left / draft.rest.total) * 100).toFixed(1) + '%';
  }, 250);

  /** The draft with only the ticked sets: that is what gets saved. */
  function doneDraft() {
    return Object.assign({}, draft, { exercises: draft.exercises.map((ex) => Object.assign({}, ex, { sets: ex.sets.filter((x) => x.done) })) });
  }
  function draftPreview() {
    const ses = C.sessionFromDraft(doneDraft(), Date.now());
    if (!ses) return { sets: 0, volume: 0, prs: 0, xp: 0 };
    ses.id = 'draft-preview';
    const clone = Object.assign({}, state, { sessions: Object.assign({}, state.sessions, { 'draft-preview': ses }) });
    const info = C.analyze(clone, today()).sessions[ses.id];
    return { sets: info.summary.sets, volume: info.summary.volume, prs: info.prs.length, xp: info.xp.total };
  }
  function barHtml() {
    const p = draftPreview();
    const total = draft.exercises.reduce((n, ex) => n + ex.sets.length, 0);
    return restHtml() + '<div class="sticky-inner"><div class="bar-stats">' +
      '<div><span class="n">' + p.sets + '<small>/' + total + '</small></span><span class="l">Sets</span></div>' +
      '<div><span class="n">' + fmtKg(p.volume) + '</span><span class="l">kg</span></div>' +
      '<div><span class="n' + (p.prs ? ' gold' : '') + '">' + p.prs + '</span><span class="l">PR</span></div>' +
      '<div><span class="n accent">+' + p.xp + '</span><span class="l">XP</span></div></div>' +
      '<button class="btn primary" data-action="finish"' + (p.sets ? '' : ' disabled') + '>Finish</button></div>';
  }
  function updateBar() {
    document.body.classList.toggle('has-rest', tab === 'log' && !!draft.rest);
    const b = $('#logBar'); if (b) b.innerHTML = barHtml();
  }

  function modeSeg(cur) {
    const m = cur || state.settings.plan.mode;
    return '<div class="mode-bar"><div class="seg wide" role="group" aria-label="Gym or home version">' +
      [['gym', 'Gym'], ['home', 'Home']].map((o) => '<button data-action="mode" data-mode="' + o[0] + '" aria-pressed="' + (m === o[0]) + '">' + o[1] + '</button>').join('') + '</div></div>';
  }
  function viewLog() {
    const t = today();
    const pd = C.planDay(state, t);
    if (!draft.exercises.length) {
      const mode = state.settings.plan.mode;
      const others = C.TRAIN_KEYS.filter((k) => k !== pd.key).map((k) => {
        const d = C.PLAN[mode][k];
        return '<button class="pick" data-action="start-plan" data-day="' + k + '"><span><span class="t">' + esc(d.name) + '</span><br><span class="s">' + esc(d.focus) + '</span></span><span class="chev" aria-hidden="true">›</span></button>';
      }).join('');
      const first = pd.ex.length
        ? panel('TODAY\'S WORKOUT', '<h3 class="m-title">' + esc(pd.name) + '</h3><p class="sub mt0">' + esc(pd.focus) + ' · ' + plural(pd.ex.length, 'exercise') + '</p>' +
          '<button class="btn primary block big" data-action="start-plan" data-day="' + pd.key + '">Start ' + esc(pd.name) + '</button>', 'mission')
        : panel('RECOVERY DAY', '<h3 class="m-title">' + esc(pd.name) + '</h3><p class="sub mt0">' + esc(pd.focus) + '</p>' +
          '<button class="btn primary block big" data-action="quick" data-part="rest">Log rest day</button>', 'mission');
      const quest = state.settings.hunter.on ? hunterPanel()
        : panel('DAILY QUEST', '<p class="sub mt0">The One-Punch routine: push-ups, sit-ups, squats and jump rope every day, 15 → 100 reps over 10 weeks.</p>' +
          '<button class="btn primary block big" data-action="hunter" data-k="on" data-v="on">Accept the Daily Quest</button>', 'mission');
      return largeTitle('Quest', 'The Daily Quest comes first. Gym or home strength is the extra.') + quest +
        '<h2 class="sect">Extra strength</h2>' + modeSeg() + first +
        panel('OTHER WORKOUTS', others) + '<button class="btn block tinted" data-action="open-picker">+ Single exercise</button>';
    }
    const total = draft.exercises.reduce((n, ex) => n + ex.sets.length, 0);
    const nDone = draft.exercises.reduce((n, ex) => n + ex.sets.filter((x) => x.done).length, 0);
    const sub = nDone + ' of ' + total + ' sets done' + (draft.date !== t ? ' · ' + esc(fmtDate(draft.date)) : '') + ' · hold + or − to go faster';
    return largeTitle(draft.name || 'Workout', sub) + modeSeg(draft.mode || state.settings.plan.mode) + '<div id="exList">' + draft.exercises.map(exCard).join('') + '</div>' +
      '<button class="btn block tinted" data-action="open-picker">+ Add exercise</button>' +
      '<button class="btn block ghost" data-action="discard-draft" style="margin-top:8px">Discard workout</button>' +
      '<div class="sticky-bar" id="logBar">' + barHtml() + '</div>';
  }
  function findDraftEx(k) { return draft.exercises.find((e) => e.k === k); }

  function startPlan(key) {
    if (draft.exercises.length && !(draft.planDay === key && draft.date === today()) && ui.armStart !== key) {
      ui.armStart = key; render(); return;
    }
    ui.armStart = null;
    if (!(draft.planDay === key && draft.date === today() && draft.exercises.length)) {
      draft = C.planDraft(state, today(), key);
      saveDraft();
    }
    setTab('log');
  }

  function addExercise(def) {
    const key = C.exKey(def);
    const last = C.lastPerformance(state, key, draft.date);
    const cardio = def.part === 'cardio';
    const sets = last
      ? last.sets.map((s) => (cardio ? { min: String(s.min || ''), km: String(s.km || '') } : { kg: String(s.kg || ''), reps: String(s.reps || '') }))
      : [cardio ? { min: '20', km: '' } : { kg: '', reps: '10' }];
    const ex = { k: C.uid('k'), id: def.id, name: def.name, part: def.part, sets };
    if (def.bw) ex.bw = true;
    draft.exercises.push(ex);
    saveDraft();
    closeSheet();
    if (tab !== 'log') setTab('log'); else render();
    const card = $('[data-card="' + ex.k + '"]');
    if (card) card.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function finish() {
    const ses = C.sessionFromDraft(doneDraft(), Date.now());
    if (!ses) { toast('Tap ✓ on the sets you did'); return; }
    const before = C.analyze(state, today());
    state.sessions[ses.id] = ses;
    save();
    const after = C.analyze(state, today());
    const rep = C.finishReport(before, after, ses);
    keepAwake(false);
    draft = newDraft();
    saveDraft();
    render();
    const screens = [reportScreen(rep, ses)];
    if (rep.levelUp) screens.push(levelUpScreen(rep));
    showModal(screens);
  }

  /* ---------- picker sheet ---------- */
  function pickListHtml() {
    const q = ui.query.trim().toLowerCase();
    const list = C.allExercises(state).filter((e) =>
      (ui.filter === 'all' || e.part === ui.filter) && (!q || e.name.toLowerCase().includes(q)));
    if (!list.length) return '<p class="empty">No match. Create it below.</p>';
    return list.map((e) => {
      const last = C.lastPerformance(state, C.exKey(e));
      return '<button class="pick" data-action="pick" data-id="' + esc(e.id) + '">' + (window.Pics ? window.Pics.svg(e, 'sm') : '') + '<span class="pick-t"><span class="t">' + esc(e.name) + '</span><br><span class="s">' +
        C.PART_LABEL[e.part] + (e.bw ? ' · bodyweight' : '') + (e.custom ? ' · custom' : '') + '</span></span><span class="s">' +
        (last ? esc(fmtDate(last.date)) : '') + '</span></button>';
    }).join('');
  }
  function chipsHtml() {
    return ['all'].concat(C.PARTS).map((p) =>
      '<button class="fchip" data-action="filter" data-part="' + p + '" aria-pressed="' + (ui.filter === p) + '">' + (p === 'all' ? 'All' : C.PART_LABEL[p]) + '</button>').join('');
  }
  function openPicker() {
    ui.query = '';
    openSheet('Add exercise',
      '<input class="input" id="pickQ" type="search" placeholder="Search exercises" aria-label="Search exercises" autocomplete="off">' +
      '<div class="chips" id="pickChips">' + chipsHtml() + '</div>' +
      '<div class="sheet-body"><div id="pickList">' + pickListHtml() + '</div>' +
      '<details class="custom"><summary>Create custom exercise</summary>' +
      '<label class="field"><span>Name</span><input class="input" id="cxName" maxlength="60" autocomplete="off"></label>' +
      '<label class="field"><span>Body part</span><select class="input" id="cxPart">' +
      C.PARTS.map((p) => '<option value="' + p + '">' + C.PART_LABEL[p] + '</option>').join('') + '</select></label>' +
      '<label class="check"><input type="checkbox" id="cxBw"> Counts bodyweight (load = bodyweight + added kg)</label>' +
      '<button class="btn block" data-action="create-custom">Create & add</button></details></div>');
  }
  function openFoodSheet() {
    openSheet('Other food',
      '<div class="sheet-body"><p class="sub mt0">Tap what you ate. Typical portions, so the numbers are estimates.</p><div class="qf-grid">' +
      QUICK_FOODS.map((q, i) => '<button class="qf" data-action="quick-food" data-i="' + i + '"><span class="t">' + esc(q[0]) + '</span><span class="s">' + q[1] + ' kcal · ' + q[2] + ' g protein</span></button>').join('') +
      '</div><details class="custom"><summary>Something else</summary>' +
      '<label class="field"><span>What</span><input class="input" id="fName" maxlength="60" autocomplete="off" placeholder="e.g. Chicken wrap"></label>' +
      '<div class="grid2"><label class="field"><span>Calories (kcal)</span><input class="input" id="fKcal" inputmode="numeric" autocomplete="off"></label>' +
      '<label class="field"><span>Protein (g)</span><input class="input" id="fP" inputmode="numeric" autocomplete="off"></label></div>' +
      '<button class="btn primary block" data-action="add-food">Add</button></details></div>');
  }

  /* ---------- sheet / modal ---------- */
  let lastFocus = null;
  function openSheet(title, body) {
    lastFocus = document.activeElement;
    sheetEl.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="grab" aria-hidden="true"></div>' +
      '<div class="sheet-head"><h2 class="sheet-title">' + esc(title) + '</h2><button class="icon-btn close" data-action="close-sheet" aria-label="Close">✕</button></div>' + body + '</div>';
    sheetEl.hidden = false;
    document.body.classList.add('locked');
    const f = $('.sheet [data-action="close-sheet"]');
    if (f) f.focus();
  }
  function closeSheet() {
    if (sheetEl.hidden) return;
    sheetEl.hidden = true;
    sheetEl.innerHTML = '';
    ui.confirmRestore = false;
    document.body.classList.remove('locked');
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  function noticeHead(title, icon) {
    return '<div class="n-head"><span class="n-ico" aria-hidden="true">' + (icon || '!') + '</span><span class="n-title">' + title + '</span></div>';
  }
  function reportScreen(rep, ses) {
    let h = '<div class="notice" role="alertdialog" aria-modal="true" aria-label="Dungeon cleared">' + noticeHead('NOTIFICATION') +
      '<div class="big">DUNGEON CLEARED</div><p class="sub center">' + esc(sessionTitle(ses)) + ' · ' + esc(fmtDate(ses.date)) + '</p>';
    h += rep.xp.lines.map((l) => '<div class="line"><span>' + esc(l.label) + '</span><b>+' + l.xp + '</b></div>').join('');
    rep.prs.forEach((pr) => {
      h += '<div class="record">NEW RECORD — ' + esc(pr.name) + ': e1RM ' + C.fmtNum(pr.value) + ' kg (+' + C.fmtNum(pr.value - pr.prev) + ')</div>';
    });
    if (rep.dailyXP > 0) h += '<div class="line"><span>Daily quests (mission cleared)</span><b>+' + rep.dailyXP + '</b></div>';
    rep.weekly.forEach((q) => { h += '<div class="line"><span>Weekly quest: ' + esc(q.label) + '</span><b>+' + C.XP.weeklyQuest + '</b></div>'; });
    if (rep.weeklyAll) h += '<div class="line"><span>All weekly quests cleared</span><b>+' + C.XP.weeklyAll + '</b></div>';
    h += '<div class="line total"><span>XP gained</span><b>+' + rep.gained + '</b></div>' +
      '<div class="actions"><button class="btn primary block" data-action="modal-next">' + (rep.levelUp ? 'Continue' : 'Acknowledge') + '</button></div></div>';
    return h;
  }
  function levelUpScreen(rep) {
    const rankUp = rep.rankAfter !== rep.rankBefore;
    return '<div class="notice levelup" role="alertdialog" aria-modal="true" aria-label="Level up">' + noticeHead('NOTIFICATION', '↑') +
      '<div class="lu-title">LEVEL UP</div><div class="lu-level num">' + rep.levelAfter + '</div>' +
      '<p class="sub">Level ' + rep.levelBefore + ' → ' + rep.levelAfter + ' · ' + esc(C.titleFor(rep.levelAfter)) + '</p>' +
      (rankUp ? '<div class="lu-rank">RANK UP · ' + esc(rep.rankBefore) + ' → ' + esc(rep.rankAfter) + '</div>' : '') +
      '<div class="actions"><button class="btn primary block" data-action="modal-next">Acknowledge</button></div></div>';
  }
  function showModal(screens) {
    modalQueue = screens.slice();
    nextModal();
  }
  function nextModal() {
    const s = modalQueue.shift();
    if (!s) { modalEl.hidden = true; modalEl.innerHTML = ''; document.body.classList.remove('locked'); return; }
    modalEl.innerHTML = s;
    modalEl.hidden = false;
    document.body.classList.add('locked');
    const b = $('#modal [data-action="modal-next"]');
    if (b) b.focus();
  }

  /* ================= QUESTS ================= */
  function msToMidnight() {
    const n = new Date();
    const m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
    return m - n;
  }
  function fmtDur(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function autoQuest(on, label, status) {
    return '<div class="quest auto" aria-pressed="' + on + '"><span class="box" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
      '<span class="ql">' + label + ' <span class="tag">AUTO</span></span><span class="qx">' + esc(status) + '</span></div>';
  }
  function viewQuests() {
    const t = a.today;
    const done = (state.qlog[t] && state.qlog[t].done) || [];
    const quests = state.settings.quests;
    const st = a.todayQuests;
    const pd = C.planDay(state, t);
    const tg = targets();
    const f = C.foodTotals(state, t);
    let daily;
    if (ui.editQuests) {
      daily = quests.map((q, i) =>
        '<div class="quest-edit-row"><input class="input" data-qedit="' + i + '" maxlength="80" value="' + esc(q.label) + '" aria-label="Quest ' + (i + 1) + '">' +
        '<button class="del-x" data-action="quest-del" data-i="' + i + '" aria-label="Delete quest">×</button></div>').join('') +
        '<div class="row"><button class="btn small" data-action="quest-add">+ Add quest</button><button class="btn small primary" data-action="quest-done">Done</button></div>';
    } else {
      daily =
        autoQuest(st.auto.mission, 'Mission: ' + esc(pd.name), st.auto.mission ? 'Cleared' : pd.training ? 'Train' : 'Log rest or train') +
        autoQuest(st.auto.protein, 'Eat ' + tg.protein + ' g protein', f.p + ' / ' + tg.protein + ' g') +
        autoQuest(st.auto.kcal, 'Calories ' + fmtK(tg.lo) + '–' + fmtK(tg.hi), fmtK(f.kcal) + ' kcal') +
        autoQuest(st.auto.weigh, 'Weigh in', st.auto.weigh ? state.weights[t] + ' kg' : 'Home tab') +
        ('hunter' in st.auto ? autoQuest(st.auto.hunter, 'Daily Quest · One-Punch routine', st.auto.hunter ? 'Cleared · +' + C.XP.hunter + ' bonus' : Math.round(C.hunterStatus(state, t).pct * 100) + '%') : '') +
        quests.map((q) => {
          const on = done.includes(q.id);
          return '<button class="quest" data-action="quest" data-id="' + esc(q.id) + '" aria-pressed="' + on + '"><span class="box" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
            '<span class="ql">' + esc(q.label) + '</span><span class="qx">+' + C.XP.dailyQuest + '</span></button>';
        }).join('');
      const total = st.autoTotal + quests.length;
      daily += '<div class="row between bonus"><span class="sub">Clear all ' + total + ' for +' + C.XP.dailyAll + ' XP</span><span class="num">' + st.doneCount + ' / ' + total + '</span></div>' +
        '<p class="countdown">RESETS IN <b id="countdown">' + fmtDur(msToMidnight()) + '</b></p>';
    }
    const editBtn = ui.editQuests ? '' : '<button class="btn small ghost" data-action="quest-edit">Edit</button>';
    const w = a.thisWeek.quests;
    const ws = a.thisWeek.start;
    const weekly = w.list.map((q) =>
      '<div class="quest auto" aria-pressed="' + q.done + '"><span class="box" aria-hidden="true">' + (q.done ? '✓' : '') + '</span>' +
      '<span class="ql">' + esc(q.label) + '<span class="qbar"><i style="width:' + (q.progress / q.target) * 100 + '%"></i></span></span>' +
      '<span class="prog">' + q.progress + '/' + q.target + '</span><span class="qx">+' + C.XP.weeklyQuest + '</span></div>').join('') +
      '<div class="row between bonus"><span class="sub">All three for +' + C.XP.weeklyAll + ' XP</span><span class="num">' + w.doneCount + ' / 3</span></div>' +
      '<p class="countdown">WEEK ' + esc(fmtShort(ws)) + ' – ' + esc(fmtShort(C.addDays(ws, 6))) + ' · RESETS MONDAY</p>';
    return largeTitle('Quests', 'Every quest +' + C.XP.dailyQuest + ' XP', '<button class="btn small ghost" data-tab="home">‹ Today</button>') + (a.streak.lost ? penaltyPanel() : '') +
      panel('DAILY QUESTS', '<p class="sub qintro">Every quest +' + C.XP.dailyQuest + ' XP. Automatic quests tick themselves from your plan, food and weigh-in.</p>' + daily, '', editBtn) +
      panel('WEEKLY QUESTS', weekly);
  }

  /* ================= STATS ================= */
  function weightChart() {
    const from = C.addDays(a.today, -89);
    const pts = C.weightTrend(state, a.today).entries.filter((e) => e.date >= from);
    if (pts.length < 2) return '<p class="empty">Log your weight on the Home tab for a few days to see the trend.</p>';
    const W = 320, H = 170, pl = 34, pr = 10, pt = 14, pb = 24;
    const t0 = C.parseKey(pts[0].date).getTime(), t1 = C.parseKey(pts[pts.length - 1].date).getTime();
    const span = Math.max(1, t1 - t0);
    let lo = Math.min.apply(null, pts.map((p) => p.kg)), hi = Math.max.apply(null, pts.map((p) => p.kg));
    if (hi - lo < 2) { lo -= 1; hi += 1; }
    const x = (d) => pl + ((C.parseKey(d).getTime() - t0) / span) * (W - pl - pr);
    const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    const avg = pts.map((p) => {
      const win = pts.filter((q) => q.date <= p.date && q.date >= C.addDays(p.date, -6));
      return { date: p.date, kg: win.reduce((s, q) => s + q.kg, 0) / win.length };
    });
    let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Bodyweight over ' + plural(pts.length, 'weigh-in') + ', latest ' + pts[pts.length - 1].kg + ' kg">';
    for (let i = 0; i <= 3; i++) {
      const v = lo + ((hi - lo) * i) / 3;
      s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" stroke="var(--line)" stroke-width="1"/>' +
        '<text x="' + (pl - 6) + '" y="' + (y(v) + 3).toFixed(1) + '" text-anchor="end">' + v.toFixed(1) + '</text>';
    }
    s += '<text x="' + pl + '" y="' + (H - 6) + '">' + esc(fmtShort(pts[0].date)) + '</text>' +
      '<text x="' + (W - pr) + '" y="' + (H - 6) + '" text-anchor="end">' + esc(fmtShort(pts[pts.length - 1].date)) + '</text>';
    pts.forEach((p) => { s += '<circle cx="' + x(p.date).toFixed(1) + '" cy="' + y(p.kg).toFixed(1) + '" r="2.5" fill="var(--muted)"><title>' + esc(fmtShort(p.date)) + ': ' + p.kg + ' kg</title></circle>'; });
    s += '<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="' +
      avg.map((p) => x(p.date).toFixed(1) + ',' + y(p.kg).toFixed(1)).join(' ') + '"/>';
    return s + '</svg><p class="sub center mt0"><span class="accent">—</span> 7-day average · <span class="muted">●</span> daily weigh-ins</p>';
  }
  function viewStats() {
    const t = a.today;
    const from = C.addDays(t, -29);
    const rows = C.PARTS.map((p) => {
      let count = 0;
      for (const k of a.trainingDays) if (k >= from && k <= t && a.days[k].parts.has(p)) count++;
      const d = C.daysSince(a, p);
      const width = d === null ? 100 : Math.min(d, 14) / 14 * 100;
      const cls = d === null ? 'never' : d <= 2 ? 'warm' : 'ok';
      return '<div class="bar-row"><span class="bl">' + C.PART_LABEL[p] + '</span><span class="track ' + cls + '"><i style="width:' + Math.max(width, d === 0 ? 0 : 3) + '%"></i></span>' +
        '<span class="br">' + count + '× · ' + (d === null ? '—' : d === 0 ? 'today' : d + 'd') + '</span></div>';
    }).join('');
    const parts = panel('BODY PARTS · 30 DAYS', '<p class="sub mt0">Times trained in 30 days · bar = days since last</p><div class="bars">' + rows + '</div>');

    const start = C.addDays(C.weekStart(t), -28);
    let heat = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l) => '<span class="hl">' + l + '</span>').join('');
    for (let i = 0; i < 35; i++) {
      const k = C.addDays(start, i);
      const d = a.days[k];
      const n = d ? d.parts.size : 0;
      const rest = d && d.rest && !n;
      const cls = 'hc' + (n ? ' l' + Math.min(n, 4) : '') + (rest ? ' rest' : '') + (k === t ? ' today' : '') + (k > t ? ' future' : '');
      const lbl = fmtShort(k) + ': ' + (n ? plural(n, 'body part') : rest ? 'rest' : 'nothing');
      heat += '<span class="' + cls + '" title="' + esc(lbl) + '" aria-label="' + esc(lbl) + '">' + (rest ? 'R' : C.parseKey(k).getDate()) + '</span>';
    }
    const heatPanel = panel('ACTIVITY · 5 WEEKS', '<div class="heat">' + heat + '</div>');

    const hist = Object.values(a.exHistory).sort((x, y) => y.points.length - x.points.length);
    let skill;
    if (!hist.length) skill = '<p class="empty">Log a strength exercise to track it here.</p>';
    else {
      if (!ui.skill || !a.exHistory[ui.skill]) ui.skill = hist[0].key;
      const h = a.exHistory[ui.skill];
      skill = '<label class="field"><span>Exercise</span><select class="input" id="skillSel">' +
        hist.map((x) => '<option value="' + esc(x.key) + '"' + (x.key === ui.skill ? ' selected' : '') + '>' + esc(x.name) + ' (' + x.points.length + ')</option>').join('') +
        '</select></label>' + lineChart(h.points) +
        '<ul class="list">' + h.points.slice(-4).reverse().map((p) =>
          '<li><div><div class="t">' + esc(fmtDate(p.date)) + (p.pr ? ' <span class="gold">· RECORD</span>' : '') + '</div><div class="s">' +
          p.sets.map((s) => esc(C.fmtSet({ part: 'x', bw: p.bw }, s))).join(', ') + '</div></div><span class="xp-tag">' + C.fmtNum(p.value) + ' kg</span></li>').join('') + '</ul>';
    }
    const skillPanel = panel('SKILL TRACKER', skill);

    const thisWk = C.weekStart(t);
    const weeks = [];
    for (let i = 7; i >= 0; i--) {
      const ws = C.addDays(thisWk, -7 * i);
      weeks.push({ ws, n: a.weeks[ws] ? a.weeks[ws].days : 0 });
    }
    const weeksPanel = panel('TRAINING DAYS · 8 WEEKS', weekBars(weeks));

    const T = a.totals;
    const tiles = [
      ['Total XP', a.xp.total], ['Training days', a.trainingDays.length], ['Sessions', T.sessions],
      ['Sets', T.sets], ['Volume kg', fmtKg(T.volume)], ['Records', T.prs],
      ['Cardio min', Math.round(T.cardioMin)], ['Weigh-ins', Object.keys(state.weights).length], ['Longest streak', a.streak.longest],
      ['Quests done', T.dailyDone], ['Quick logs', T.quick], ['Rank', a.rank.rank]
    ].map((x) => '<div class="tile"><div class="v">' + esc(x[1]) + '</div><div class="k">' + x[0] + '</div></div>').join('');
    return largeTitle('Stats', '', '<button class="btn small ghost" data-tab="history">History ›</button>') + statusWindow() +
      panel('BODYWEIGHT', weightChart()) + skillPanel + recentClears() + parts + heatPanel + weeksPanel + attributes() +
      panel('LIFETIME', '<div class="tiles">' + tiles + '</div>');
  }
  function wireStats() {
    const sel = $('#skillSel');
    if (sel) sel.addEventListener('change', () => { ui.skill = sel.value; render(); });
  }
  function lineChart(points) {
    const W = 320, H = 170, pl = 34, pr = 10, pt = 14, pb = 24;
    const vals = points.map((p) => p.value);
    let lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi - lo < 5) { lo -= 2.5; hi += 2.5; }
    const pad = (hi - lo) * 0.12;
    lo = Math.max(0, lo - pad); hi += pad;
    const x = (i) => pl + (points.length === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (points.length - 1));
    const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Estimated 1RM over ' + plural(points.length, 'session') + ', latest ' + C.fmtNum(vals[vals.length - 1]) + ' kg">';
    for (let i = 0; i <= 3; i++) {
      const v = lo + ((hi - lo) * i) / 3;
      s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" stroke="var(--line)" stroke-width="1"/>' +
        '<text x="' + (pl - 6) + '" y="' + (y(v) + 3).toFixed(1) + '" text-anchor="end">' + Math.round(v) + '</text>';
    }
    s += '<text x="' + pl + '" y="' + (H - 6) + '">' + esc(fmtShort(points[0].date)) + '</text>' +
      '<text x="' + (W - pr) + '" y="' + (H - 6) + '" text-anchor="end">' + esc(fmtShort(points[points.length - 1].date)) + '</text>';
    if (points.length > 1) {
      s += '<polyline fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' +
        points.map((p, i) => x(i).toFixed(1) + ',' + y(p.value).toFixed(1)).join(' ') + '"/>';
    }
    points.forEach((p, i) => {
      s += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.value).toFixed(1) + '" r="' + (p.pr ? 5 : 3) + '" fill="' + (p.pr ? 'var(--gold)' : 'var(--accent)') +
        '" stroke="var(--bg)" stroke-width="1.5"><title>' + esc(fmtShort(p.date)) + ': ' + C.fmtNum(p.value) + ' kg' + (p.pr ? ' (record)' : '') + '</title></circle>';
    });
    return s + '</svg><p class="sub center mt0">Estimated 1RM (Epley) · <span class="gold">●</span> new record</p>';
  }
  function weekBars(weeks) {
    const W = 320, H = 150, pb = 22, pt = 16, bw = 26;
    const step = (W - 20) / weeks.length;
    let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Training days per week: ' + weeks.map((w) => w.n).join(', ') + '">';
    [0, 4, 7].forEach((v) => {
      const yy = pt + (1 - v / 7) * (H - pt - pb);
      s += '<line x1="10" x2="' + (W - 10) + '" y1="' + yy + '" y2="' + yy + '" stroke="var(--line)" stroke-width="1"' + (v ? ' stroke-dasharray="2 4"' : '') + '/>';
    });
    weeks.forEach((w, i) => {
      const h = (w.n / 7) * (H - pt - pb);
      const cx = 10 + step * i + step / 2;
      const last = i === weeks.length - 1;
      s += '<rect x="' + (cx - bw / 2) + '" y="' + (H - pb - h) + '" width="' + bw + '" height="' + Math.max(h, 0) + '" rx="2" fill="' + (last ? 'var(--accent)' : 'var(--bar)') + '"/>' +
        '<text x="' + cx + '" y="' + (H - pb - h - 4) + '" text-anchor="middle" fill="var(--text)">' + w.n + '</text>' +
        '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(fmtShort(w.ws).replace(/\s/, '\u00a0')) + '</text>';
    });
    return s + '</svg><p class="sub center mt0">Dashed line: the plan\'s 4 days a week</p>';
  }

  /* ================= HISTORY ================= */
  function viewHistory() {
    const list = C.sortedSessions(state).reverse();
    const back = largeTitle('History', '', '<button class="btn small ghost" data-tab="stats">‹ Stats</button>');
    if (!list.length) return back + panel('', '<p class="empty">No sessions yet.</p>');
    let html = '', month = '';
    for (const ses of list) {
      const m = C.parseKey(ses.date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      if (m !== month) { html += '<h3 class="hist-month">' + esc(m) + '</h3>'; month = m; }
      const info = a.sessions[ses.id];
      const open = !!ui.open[ses.id];
      const sum = ses.quick
        ? (ses.rest ? 'Rest day' : info.summary.parts.map((p) => C.PART_LABEL[p]).join(', '))
        : plural(info.summary.sets, 'set') + ' · ' + fmtKg(info.summary.volume) + ' kg' + (info.summary.cardioMin ? ' · ' + Math.round(info.summary.cardioMin) + ' min' : '');
      html += '<div class="hist"><button class="hh" data-action="toggle-hist" data-id="' + esc(ses.id) + '" aria-expanded="' + open + '">' +
        '<span><span class="t">' + esc(sessionTitle(ses)) + '</span><br><span class="s">' + esc(fmtDate(ses.date)) + ' · ' + esc(sum) + '</span></span>' +
        '<span class="xp-tag">' + (info.xp.total ? '+' + info.xp.total : '—') + '</span></button>';
      if (open) {
        let d = '<div class="hd">';
        if (ses.quick) d += '<p class="chip-parts">' + (ses.rest ? 'Recovery day — streak kept.' : info.summary.parts.map(chip).join('')) + '</p>';
        else {
          d += (ses.exercises || []).map((ex) => '<p><span class="hx">' + esc(ex.name) + '</span><br><span class="muted">' +
            C.validSets(ex).map((s) => esc(C.fmtSet(ex, s))).join(', ') + '</span></p>').join('');
          d += info.prs.map((pr) => '<p class="gold">NEW RECORD — ' + esc(pr.name) + ' e1RM ' + C.fmtNum(pr.value) + ' kg</p>').join('');
        }
        d += info.xp.lines.map((l) => '<p class="row between"><span class="muted">' + esc(l.label) + '</span><span class="num">+' + l.xp + '</span></p>').join('');
        const confirm = ui.confirmDel === ses.id;
        d += '<div class="row" style="margin-top:10px">' + (confirm ? '<button class="btn small ghost" data-action="del-cancel">Cancel</button>' : '') +
          '<button class="btn small danger" data-action="del" data-id="' + esc(ses.id) + '">' + (confirm ? 'Confirm delete' : 'Delete') + '</button></div></div>';
        html += d;
      }
      html += '</div>';
    }
    return back + '<p class="sub">' + (list.length === 1 ? '1 entry' : list.length + ' entries') + ' · tap to open</p>' + html;
  }

  /* ================= SETTINGS ================= */
  function openSettings() {
    const st = state.settings, p = st.profile;
    const row = (label, ctl) => '<div class="form-row"><span>' + label + '</span>' + ctl + '</div>';
    openSheet('Settings',
      '<div class="sheet-body">' +
      '<label class="field"><span>Name</span><input class="input" id="setName" maxlength="40" value="' + esc(st.name) + '" autocomplete="off"></label>' +
      row('Height', stepper('set-h', 'cm', 'Height')) +
      row('Age', stepper('set-age', '', 'Age')) +
      row('Sex', seg('set', 'sex', p.sex, [['male', 'Male'], ['female', 'Female']], 'Sex')) +
      '<p class="sub">Used for your calorie target. Your weight comes from the daily weigh-in.</p>' +
      row('Rest timer sound', seg('set', 'sound', soundOn() ? 'on' : 'off', [['on', 'On'], ['off', 'Off']], 'Rest timer sound')) +
      '<button class="btn small tinted" data-action="restart-plan">Restart plan (week 1 starts today)</button>' +
      '<h3 class="sheet-sub">App</h3>' +
      '<div class="row"><span class="sub">Version 16</span><button class="btn small tinted" data-action="update-app">Update app</button></div>' +
      '<h3 class="sheet-sub">Backup</h3>' +
      '<div class="row"><button class="btn small" data-action="show-backup">Show backup</button><button class="btn small" data-action="copy-backup">Copy</button></div>' +
      '<div id="backupBox"></div>' +
      '<h3 class="sheet-sub">Restore</h3>' +
      '<textarea class="input" id="restoreTxt" placeholder="Paste backup JSON here" aria-label="Backup JSON to restore"></textarea>' +
      '<button class="btn block danger" data-action="restore" style="margin-top:8px">Restore from JSON</button>' +
      '<p class="sub center">Data stays on this device.</p></div>');
  }
  function backupJson() { return JSON.stringify(state, null, 1); }

  /* ================= events ================= */
  const VIEWS = { home: viewHome, plan: viewPlan, food: viewFood, log: viewLog, quests: viewQuests, stats: viewStats, history: viewHistory };

  document.addEventListener('click', (e) => {
    if (e.target === sheetEl) { closeSheet(); render(); return; }
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) { if (!sheetEl.hidden) closeSheet(); setTab(tabBtn.dataset.tab); return; }
    const stepBtn = e.target.closest('[data-step]');
    if (stepBtn) { if (Date.now() - lastPointerStep > 500) doStep(stepBtn.dataset.id, Number(stepBtn.dataset.step)); return; }
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const act = el.dataset.action;
    const t = today();
    switch (act) {
      case 'setup': {
        const u = ui.su;
        ui.weighKg = null;
        mutate(() => {
          const s = state.settings;
          s.profile = { height: C.round(u.h, 1), age: Math.round(u.age), sex: u.sex === 'female' ? 'female' : 'male', done: true };
          s.plan.mode = u.mode === 'home' ? 'home' : 'gym';
          s.plan.phase = C.PHASES[u.phase] ? u.phase : 'cut';
          s.plan.start = t;
          C.setWeight(state, t, u.kg);
        });
        toast('The plan begins. Week 1.');
        window.scrollTo(0, 0);
        break;
      }
      case 'su': ui.su[el.dataset.k] = el.dataset.v; render(); break;
      case 'hunter': {
        const on = el.dataset.v === 'on';
        mutate(() => C.setHunter(state, on, t));
        toast(on ? 'Daily Quest accepted · week ' + C.hunterTarget(state, t).week : 'Daily Quest off');
        break;
      }
      case 'hq-act': {
        mutate(() => C.setHunterCardio(state, el.dataset.v));
        const b = $('[data-action="hq-act"][data-v="' + el.dataset.v + '"]'); if (b) b.focus({ preventScroll: true });
        break;
      }
      case 'hq': {
        const f = el.dataset.f, d = Number(el.dataset.d);
        const was = C.hunterStatus(state, t).complete;
        mutate(() => C.hunterAdd(state, t, f, d));
        const now = C.hunterStatus(state, t).complete;
        if (now && !was) toast('Daily Quest cleared · +' + (C.XP.hunter + C.XP.dailyQuest) + ' XP');
        else if (el.dataset.a && el.dataset.a !== 'run' && d > 0) toast(el.textContent + ' ' + C.hunterCardio(el.dataset.a).label.toLowerCase());
        const b = $('[data-action="hq"][data-f="' + f + '"][data-d="' + el.dataset.d + '"]'); if (b) b.focus({ preventScroll: true });
        break;
      }
      case 'set':
        if (el.dataset.k === 'sex') state.settings.profile.sex = el.dataset.v === 'female' ? 'female' : 'male';
        if (el.dataset.k === 'sound') { localStorage.setItem(SOUND_KEY, el.dataset.v); if (el.dataset.v === 'on') { ensureAudio(); beep(); } }
        save();
        $$('[data-action="set"][data-k="' + el.dataset.k + '"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === el.dataset.v)));
        break;
      case 'quick-food': {
        const q = QUICK_FOODS[Number(el.dataset.i)];
        if (!q) return;
        closeSheet();
        mutate(() => C.addFood(state, t, { name: q[0], kcal: q[1], p: q[2] }, targets()));
        toast('Added · ' + q[0]);
        break;
      }
      case 'set-done':
      case 'ex-done': {
        const ex = findDraftEx(el.dataset.k);
        if (!ex) return;
        const fill = (x) => {
          if (ex.part === 'cardio') { if (!C.num(x.min) && !C.num(x.km)) x.min = '20'; }
          else if (!C.num(x.reps)) x.reps = ex.target && ex.target.lo !== 'max' ? String(ex.target.lo) : '10';
        };
        ensureAudio();
        let ticked;
        if (act === 'set-done') {
          const x = ex.sets[Number(el.dataset.i)];
          if (!x) return;
          x.done = !x.done;
          ticked = x.done;
          if (x.done) fill(x);
        } else {
          const all = ex.sets.every((x) => x.done);
          ticked = !all;
          ex.sets.forEach((x) => { x.done = !all; if (!all) fill(x); });
        }
        if (ticked) startRest(ex);
        else if (!nextSet()) stopRest();
        saveDraft(); render();
        const nowAll = ex.sets.every((x) => x.done);
        const sel = act === 'set-done' ? '[data-action="set-done"][data-k="' + CSS.escape(ex.k) + '"][data-i="' + el.dataset.i + '"]' : '[data-action="ex-done"][data-k="' + CSS.escape(ex.k) + '"]';
        const b = $(sel); if (b) b.focus({ preventScroll: true });
        if (nowAll && !draft.rest) {
          const next = draft.exercises.slice(draft.exercises.indexOf(ex) + 1).find((x) => !x.sets.every((y) => y.done));
          const card = next && $('[data-card="' + CSS.escape(next.k) + '"]');
          if (card) setTimeout(() => card.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 150);
          else if (!next) toast('All sets done · tap Finish');
        }
        break;
      }
      case 'quick': {
        const part = el.dataset.part;
        const q = state.sessions['quick-' + t];
        const wasOn = part === 'rest' ? !!(q && q.rest) : !!(q && q.parts.includes(part));
        mutate(() => C.toggleQuick(state, t, part));
        toast(wasOn ? 'Undone · ' + C.PART_LABEL[part] : part === 'rest' ? 'Rest day logged · streak kept' : '+' + C.XP.quickPart + ' XP · ' + C.PART_LABEL[part]);
        const nb = $('[data-action="quick"][data-part="' + part + '"]');
        if (nb) { nb.classList.add('pop'); nb.focus({ preventScroll: true }); }
        break;
      }
      case 'start-plan': startPlan(el.dataset.day); break;
      case 'go-log': setTab('log'); break;
      case 'food': {
        const id = el.dataset.id;
        mutate(() => C.toggleFood(state, t, id, targets()));
        const nb = $('[data-action="food"][data-id="' + id + '"]');
        if (nb) nb.focus({ preventScroll: true });
        break;
      }
      case 'open-food': openFoodSheet(); break;
      case 'add-food': {
        const kcal = C.num($('#fKcal').value), p = C.num($('#fP').value);
        if (!kcal && !p) { toast('Enter calories or protein'); $('#fKcal').focus(); return; }
        const name = $('#fName').value;
        closeSheet();
        mutate(() => C.addFood(state, t, { name, kcal, p }, targets()));
        toast('Added · ' + Math.round(kcal) + ' kcal');
        break;
      }
      case 'food-del': mutate(() => C.removeFood(state, t, el.dataset.id)); break;
      case 'weigh': {
        const kg = C.round(ui.weighKg, 1);
        if (!(kg >= 20 && kg <= 400)) return;
        mutate(() => C.setWeight(state, t, kg));
        toast('Weight saved · ' + kg + ' kg');
        break;
      }
      case 'phase':
        mutate(() => { state.settings.plan.phase = el.dataset.phase; });
        toast(C.PHASES[el.dataset.phase].label + ' · ' + fmtK(targets().kcal) + ' kcal');
        break;
      case 'mode': {
        const m = el.dataset.mode === 'home' ? 'home' : 'gym';
        const switching = draft.exercises.length && (draft.mode || state.settings.plan.mode) !== m || (draft.exercises.length && !draft.mode);
        if (switching) { draft = C.switchDraftMode(state, draft, m); saveDraft(); }
        mutate(() => { state.settings.plan.mode = m; });
        const kept = switching && draft.exercises.some((ex) => ex.sets.some((x) => x.done));
        toast((m === 'gym' ? 'Gym version' : 'Home · no equipment') + (kept ? ' · ticked stay' : ''));
        break;
      }
      case 'apply-adjust':
        mutate(() => {
          const p = state.settings.plan;
          p.kcalAdjust = Math.max(-1500, Math.min(1500, (p.kcalAdjust || 0) + Number(el.dataset.delta)));
          p.adjustedAt = t;
        });
        toast('Target now ' + fmtK(targets().kcal) + ' kcal');
        break;
      case 'reset-adjust':
        mutate(() => { state.settings.plan.kcalAdjust = 0; state.settings.plan.adjustedAt = null; });
        break;
      case 'restart-plan':
        state.settings.plan.start = t; save(); closeSheet(); render(); toast('Week 1 starts today');
        break;
      case 'menu-day': ui.menuDay = Number(el.dataset.day); render(); { const b = $('[data-action="menu-day"][data-day="' + el.dataset.day + '"]'); if (b) b.focus({ preventScroll: true }); } break;
      case 'recipe': ui.recipe[el.dataset.id] = !ui.recipe[el.dataset.id]; render(); { const b = $('[data-action="recipe"][data-id="' + el.dataset.id + '"]'); if (b) b.focus({ preventScroll: true }); } break;
      case 'shop': {
        const s = loadShop();
        const k = el.dataset.key;
        s.done = s.done.includes(k) ? s.done.filter((x) => x !== k) : s.done.concat(k);
        saveShop(s); render();
        const b = $('[data-action="shop"][data-key="' + CSS.escape(k) + '"]'); if (b) b.focus({ preventScroll: true });
        break;
      }
      case 'shop-reset': saveShop({ week: C.weekStart(t), done: [] }); render(); break;
      case 'open-picker': openPicker(); break;
      case 'close-sheet': closeSheet(); render(); break;
      case 'filter':
        ui.filter = el.dataset.part;
        $$('#pickChips .fchip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.part === ui.filter)));
        $('#pickList').innerHTML = pickListHtml();
        break;
      case 'pick': {
        const def = C.findExercise(state, el.dataset.id);
        if (def) addExercise(def);
        break;
      }
      case 'create-custom': {
        const name = $('#cxName').value.trim().slice(0, 60);
        if (!name) { toast('Enter a name'); $('#cxName').focus(); return; }
        const def = { id: C.uid('cx'), name, part: $('#cxPart').value, custom: true };
        if ($('#cxBw').checked) def.bw = true;
        state.settings.customExercises.push(def);
        save();
        addExercise(def);
        break;
      }
      case 'add-set': {
        const ex = findDraftEx(el.dataset.k);
        if (!ex) return;
        const prev = ex.sets[ex.sets.length - 1];
        ex.sets.push(prev ? Object.assign({}, prev, { done: false }) : ex.part === 'cardio' ? { min: '20', km: '' } : { kg: '', reps: '10' });
        saveDraft(); render();
        break;
      }
      case 'remove-set': {
        const ex = findDraftEx(el.dataset.k);
        if (!ex) return;
        ex.sets.splice(Number(el.dataset.i), 1);
        if (!ex.sets.length) draft.exercises = draft.exercises.filter((x) => x !== ex);
        saveDraft(); render();
        break;
      }
      case 'remove-ex':
        draft.exercises = draft.exercises.filter((x) => x.k !== el.dataset.k);
        saveDraft(); render();
        break;
      case 'discard-draft':
        if (el.dataset.armed) { keepAwake(false); draft = newDraft(); saveDraft(); render(); toast('Draft discarded'); }
        else { el.dataset.armed = '1'; el.textContent = 'Tap again to discard'; el.classList.add('danger'); }
        break;
      case 'finish': finish(); break;
      case 'rest-adj':
        if (draft.rest) {
          const d = Number(el.dataset.d);
          draft.rest.end += d * 1000;
          if (d > 0) draft.rest.total += d;
          saveDraft();
          const t2 = $('#restTime'); if (t2) t2.textContent = fmtClock(restLeft());
        }
        break;
      case 'ex-swap': {
        const i = draft.exercises.findIndex((x) => x.k === el.dataset.k);
        if (i < 0) return;
        const old = draft.exercises[i];
        const to = C.swapTarget(old);
        const nx = C.swapExercise(state, old, to, draft.date);
        draft.exercises[i] = nx;
        saveDraft(); render();
        const card = $('[data-card="' + CSS.escape(nx.k) + '"]');
        if (card) card.scrollIntoView({ block: 'nearest' });
        toast((to === 'home' ? 'Home: ' : 'Gym: ') + nx.name);
        break;
      }
      case 'rest-skip': stopRest(); updateBar(); break;
      case 'modal-next': nextModal(); break;
      case 'quest': {
        const id = el.dataset.id;
        const was = !!(state.qlog[t] && state.qlog[t].done.includes(id));
        mutate(() => C.toggleDailyQuest(state, t, id));
        toast(was ? 'Quest unchecked' : '+' + C.XP.dailyQuest + ' XP · quest cleared');
        break;
      }
      case 'quest-edit': ui.editQuests = true; render(); break;
      case 'quest-add':
        state.settings.quests.push({ id: C.uid('q'), label: '' });
        save(); render();
        { const ins = $$('[data-qedit]'); if (ins.length) ins[ins.length - 1].focus(); }
        break;
      case 'quest-del':
        state.settings.quests.splice(Number(el.dataset.i), 1);
        save(); render();
        break;
      case 'quest-done':
        state.settings.quests = state.settings.quests.filter((q) => q.label.trim());
        if (!state.settings.quests.length) state.settings.quests = C.defaultSettings().quests;
        ui.editQuests = false; save(); render();
        break;
      case 'toggle-hist':
        ui.open[el.dataset.id] = !ui.open[el.dataset.id];
        ui.confirmDel = null; render();
        break;
      case 'del': {
        const id = el.dataset.id;
        if (ui.confirmDel === id) {
          delete state.sessions[id];
          ui.confirmDel = null; save(); render(); toast('Entry deleted');
        } else { ui.confirmDel = id; render(); }
        break;
      }
      case 'del-cancel': ui.confirmDel = null; render(); break;
      case 'open-settings': openSettings(); break;
      case 'update-app': {
        // Throw away the offline copy and load the newest version. Your data (localStorage) is kept.
        toast('Updating…');
        const regs = 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistrations() : Promise.resolve([]);
        Promise.all([regs.then((rs) => Promise.all(rs.map((r) => r.unregister()))),
          window.caches ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))) : null])
          .catch(() => {}).then(() => location.replace(location.pathname + '?u=' + Date.now()));
        break;
      }
      case 'show-backup':
        $('#backupBox').innerHTML = '<textarea class="input" id="backupTxt" readonly aria-label="Backup JSON">' + esc(backupJson()) + '</textarea>';
        break;
      case 'copy-backup': {
        const txt = backupJson();
        const fallback = () => {
          $('#backupBox').innerHTML = '<textarea class="input" id="backupTxt" readonly aria-label="Backup JSON">' + esc(txt) + '</textarea>';
          const ta = $('#backupTxt'); ta.focus(); ta.select();
          toast('Selected — copy it');
        };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('Backup copied'), fallback);
        else fallback();
        break;
      }
      case 'restore': {
        let parsed;
        try { parsed = C.normalizeState(JSON.parse($('#restoreTxt').value)); }
        catch (err) { toast('Invalid backup: ' + err.message.slice(0, 40)); return; }
        if (!ui.confirmRestore) { ui.confirmRestore = true; el.textContent = 'Tap again to replace all data'; return; }
        state = parsed; save(); closeSheet(); render(); toast('Backup restored');
        break;
      }
    }
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.field) {
      if (el.dataset.field === 'date') { if (C.isValidKey(el.value)) draft.date = el.value; }
      else draft.name = el.value.slice(0, 60);
      saveDraft(); updateBar();
    } else if (el.dataset.f) {
      const ex = findDraftEx(el.dataset.k);
      const s = ex && ex.sets[Number(el.dataset.i)];
      if (!s) return;
      s[el.dataset.f] = el.value.replace(',', '.').replace(/[^\d.]/g, '');
      saveDraft(); updateBar();
    } else if (el.id === 'pickQ') {
      ui.query = el.value;
      $('#pickList').innerHTML = pickListHtml();
    } else if (el.dataset.qedit != null) {
      const q = state.settings.quests[Number(el.dataset.qedit)];
      if (q) { q.label = el.value.slice(0, 80); save(); }
    } else if (el.id === 'setName') {
      const v = el.value.trim().slice(0, 40);
      if (v) { state.settings.name = v; save(); }
    } else if (el.id === 'setHeight') {
      const v = C.num(el.value.replace(',', '.'));
      if (v >= 120 && v <= 230) { state.settings.profile.height = C.round(v, 1); save(); }
    } else if (el.id === 'setAge') {
      const v = C.num(el.value);
      if (v >= 13 && v <= 100) { state.settings.profile.age = Math.round(v); save(); }
    } else if (el.id === 'restoreTxt') {
      ui.confirmRestore = false;
      const b = $('[data-action="restore"]'); if (b) b.textContent = 'Restore from JSON';
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.id === 'setSex') { state.settings.profile.sex = e.target.value === 'female' ? 'female' : 'male'; save(); return; }
    // date change: refresh "Last" lines once the picker closes (not while typing)
    if (e.target.dataset && e.target.dataset.field === 'date' && tab === 'log') {
      const list = $('#exList');
      if (list) list.innerHTML = draft.exercises.map(exCard).join('');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!modalEl.hidden) nextModal();
    else if (!sheetEl.hidden) { closeSheet(); render(); }
  });

  // tick: countdown + day rollover (never re-render under a focused input)
  setInterval(() => {
    const cd = $('#countdown');
    if (cd) cd.textContent = fmtDur(msToMidnight());
    if (a && a.today !== today() && !typing() && sheetEl.hidden && modalEl.hidden) render();
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && draft.rest) keepAwake(true);
    if (!document.hidden && !typing() && sheetEl.hidden && modalEl.hidden) render();
  });
  window.addEventListener('storage', (e) => {
    if (e.key === C.STORAGE_KEY && !typing()) { state = loadState(); render(); }
  });

  render();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // A new version installs in the background; reload once it takes over so the update shows right away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then((reg) => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {}));
  }
})();
