/* The System gym tracker — UI. Depends on core.js (window.Core). */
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
  const TABS = ['home', 'log', 'quests', 'stats', 'history'];
  const ATTR_INFO = {
    STR: 'Best estimated 1RMs', END: 'Volume & training days', AGI: 'Cardio minutes',
    VIT: 'Training days', INT: 'Records broken', SEN: 'Daily quests'
  };

  let state = loadState();
  let draft = loadDraft();
  let tab = TABS.includes(localStorage.getItem(TAB_KEY)) ? localStorage.getItem(TAB_KEY) : 'home';
  let a = null; // current analysis
  const ui = { open: {}, confirmDel: null, skill: null, filter: 'all', query: '', editQuests: false, confirmRestore: false };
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
  function fmtKg(n) {
    n = Math.round(n || 0);
    return n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
  }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function panel(title, body, cls, extraHead) {
    return '<section class="panel ' + (cls || '') + '">' +
      (title ? '<div class="sec-row"><h2 class="sec-title">[ ' + title + ' ]</h2>' + (extraHead || '') + '</div>' : '') +
      body + '</section>';
  }
  function chip(p) { return '<span class="chip p-' + p + '">' + esc(C.PART_LABEL[p]) + '</span>'; }
  function sessionTitle(ses) {
    if (ses.quick) return ses.rest ? 'Rest day' : 'Quick log';
    return ses.name || 'Training session';
  }
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
  }
  function typing() {
    const el = document.activeElement;
    return el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  }

  /* ---------- render ---------- */
  function render() {
    a = C.analyze(state, today());
    $('#topLevel').textContent = 'LV ' + a.level.level + ' · ' + (a.rank.rank === 'National' ? 'NATIONAL' : a.rank.rank + '-RANK');
    $$('.tab').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
    main.classList.toggle('has-bar', tab === 'log');
    document.body.classList.toggle('has-bar', tab === 'log');
    main.innerHTML = VIEWS[tab]();
    if (tab === 'stats') wireStats();
  }
  function setTab(t) {
    if (!TABS.includes(t)) return;
    tab = t;
    localStorage.setItem(TAB_KEY, t);
    ui.confirmDel = null;
    render();
    window.scrollTo(0, 0);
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
  function rankHex(rank) {
    const label = rank.rank === 'National' ? 'N' : rank.rank;
    return '<svg class="rank-hex" viewBox="0 0 84 94" role="img" aria-label="Rank ' + esc(rank.rank) + '">' +
      '<polygon points="42,3 81,25 81,69 42,91 3,69 3,25" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<polygon points="42,11 74,29 74,65 42,83 10,65 10,29" fill="var(--surface-2)" stroke="var(--line)" stroke-width="1"/>' +
      '<text x="42" y="55" text-anchor="middle" font-size="34" font-weight="700" fill="var(--text)">' + esc(label) + '</text>' +
      '<text x="42" y="73" text-anchor="middle" font-size="9" letter-spacing="2" fill="var(--muted)">' + (rank.rank === 'National' ? 'NATIONAL' : 'RANK') + '</text>' +
      '</svg>';
  }

  function statusWindow() {
    const lv = a.level, st = a.streak;
    return panel('STATUS',
      '<div class="status-top"><div>' +
        '<div class="kv">NAME<b>' + esc(state.settings.name) + '</b></div>' +
        '<div class="kv">TITLE<b>' + esc(a.title) + '</b></div>' +
        '<div class="level-wrap"><span class="level-num num">' + lv.level + '</span><span class="level-lbl">LEVEL</span></div>' +
      '</div>' + rankHex(a.rank) + '</div>' +
      '<div class="xpbar" role="progressbar" aria-label="XP to next level" aria-valuemin="0" aria-valuemax="' + lv.need + '" aria-valuenow="' + lv.into + '"><i style="width:' + (lv.pct * 100).toFixed(1) + '%"></i></div>' +
      '<div class="xp-meta"><span>XP ' + lv.into + ' / ' + lv.need + '</span><span>TOTAL ' + lv.xp + '</span></div>' +
      '<div class="streak' + (st.current ? '' : ' cold') + '"><span class="num">' + st.current + '</span><div><div class="streak-l">DAY STREAK</div>' +
      '<div class="sub">Best ' + st.longest + ' · ' + (st.todayActive ? 'Today logged' : st.current ? 'Log today to keep it' : 'Log a day to start') + '</div></div></div>',
      'status');
  }

  function penaltyPanel() {
    return panel('PENALTY ZONE',
      '<p>Streak lost. The System has noted your absence.<br>Log a training or rest day to begin a new streak.</p>', 'penalty');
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
      ? '<p class="next-up">Next up: <b>' + C.PART_LABEL[nu.part] + '</b> · ' + (nu.days === null ? 'never trained' : plural(nu.days, 'day') + ' rested') + '</p>'
      : '<p class="next-up">Every body part cleared today.</p>';
    return panel('TRAINED TODAY?', '<div class="part-grid">' + btns + restBtn + '</div>' + next);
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
      const cls = (k === a.today ? ' today' : '') + (k > a.today ? ' future' : '');
      const label = l + ' ' + C.parseKey(k).getDate() + ': ' + (parts.length ? parts.map((p) => C.PART_LABEL[p]).join(', ') : rest ? 'rest' : 'nothing logged');
      return '<div class="wday' + cls + '" aria-label="' + esc(label) + '"><span class="wl">' + l.slice(0, 1) + '</span><span class="wn">' +
        C.parseKey(k).getDate() + '</span><span class="dots">' + dots + '</span>' + (rest ? '<span class="rest-lbl">REST</span>' : '') + '</div>';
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
    // tick ring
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
    if (!list.length) return panel('RECENT CLEARS', '<p class="empty">No clears yet. Tap a body part above to log today.</p>');
    const items = list.map((ses) => {
      const info = a.sessions[ses.id];
      const parts = info.summary.parts;
      const sub = ses.quick
        ? (ses.rest ? 'Recovery' : parts.map(chip).join(''))
        : plural(info.summary.sets, 'set') + ' · ' + fmtKg(info.summary.volume) + ' kg' + (info.prs.length ? ' · <span class="gold">' + plural(info.prs.length, 'record') + '</span>' : '');
      return '<li><div><div class="t">' + esc(sessionTitle(ses)) + ' <span class="s">· ' + esc(fmtDate(ses.date)) + '</span></div><div class="s chip-parts">' + sub + '</div></div>' +
        '<span class="xp-tag">' + (info.xp.total ? '+' + info.xp.total + ' XP' : '—') + '</span></li>';
    }).join('');
    return panel('RECENT CLEARS', '<ul class="list">' + items + '</ul>');
  }

  function viewHome() {
    return statusWindow() + (a.streak.lost ? penaltyPanel() : '') + trainedToday() + weekStrip() + attributes() + recentClears();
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
    const rows = ex.sets.map((s, i) =>
      '<div class="set-row"><span class="si">' + (i + 1) + '</span>' +
      '<input class="input" type="text" inputmode="decimal" autocomplete="off" aria-label="Set ' + (i + 1) + ' ' + f1 + '" data-k="' + esc(ex.k) + '" data-i="' + i + '" data-f="' + f1 + '" value="' + esc(s[f1] == null ? '' : s[f1]) + '">' +
      '<span class="x">' + (cardio ? '/' : '×') + '</span>' +
      '<input class="input" type="text" inputmode="' + (cardio ? 'decimal' : 'numeric') + '" autocomplete="off" aria-label="Set ' + (i + 1) + ' ' + f2 + '" data-k="' + esc(ex.k) + '" data-i="' + i + '" data-f="' + f2 + '" value="' + esc(s[f2] == null ? '' : s[f2]) + '">' +
      '<button class="del-x" data-action="remove-set" data-k="' + esc(ex.k) + '" data-i="' + i + '" aria-label="Remove set ' + (i + 1) + '">−</button></div>').join('');
    return '<section class="panel ex-card" data-card="' + esc(ex.k) + '">' +
      '<div class="ex-head"><div><div class="ex-name">' + esc(ex.name) + '</div><div class="sub">' + C.PART_LABEL[ex.part] + (ex.bw ? ' · counts bodyweight' : '') + '</div></div>' +
      '<button class="del-x" data-action="remove-ex" data-k="' + esc(ex.k) + '" aria-label="Remove ' + esc(ex.name) + '">×</button></div>' +
      '<div class="last">' + lastText(ex) + '</div>' +
      '<div class="unit-head"><span>SET</span><span>' + (cardio ? 'MIN' : ex.bw ? '+KG' : 'KG') + '</span><span></span><span>' + (cardio ? 'KM' : 'REPS') + '</span><span></span></div>' +
      rows + '<button class="btn small ghost" data-action="add-set" data-k="' + esc(ex.k) + '">+ Add set</button></section>';
  }
  function draftPreview() {
    const ses = C.sessionFromDraft(draft, Date.now());
    if (!ses) return { sets: 0, volume: 0, prs: 0, xp: 0 };
    ses.id = 'draft-preview';
    const clone = Object.assign({}, state, { sessions: Object.assign({}, state.sessions, { 'draft-preview': ses }) });
    const info = C.analyze(clone, today()).sessions[ses.id];
    return { sets: info.summary.sets, volume: info.summary.volume, prs: info.prs.length, xp: info.xp.total };
  }
  function barHtml() {
    const p = draftPreview();
    return '<div class="sticky-inner"><div class="bar-stats">' +
      '<div><span class="n">' + p.sets + '</span><span class="l">Sets</span></div>' +
      '<div><span class="n">' + fmtKg(p.volume) + '</span><span class="l">kg vol</span></div>' +
      '<div><span class="n' + (p.prs ? ' gold' : '') + '">' + p.prs + '</span><span class="l">PR</span></div>' +
      '<div><span class="n accent">+' + p.xp + '</span><span class="l">XP</span></div></div>' +
      '<button class="btn primary" data-action="finish"' + (p.sets ? '' : ' disabled') + '>Clear dungeon</button></div>';
  }
  function updateBar() { const b = $('#logBar'); if (b) b.innerHTML = barHtml(); }

  function viewLog() {
    const head = panel('DUNGEON LOG',
      '<div class="grid2"><label class="field"><span>Date</span><input class="input" type="date" data-field="date" max="' + today() + '" value="' + esc(draft.date) + '"></label>' +
      '<label class="field"><span>Name</span><input class="input" type="text" data-field="name" maxlength="60" placeholder="Push day" value="' + esc(draft.name) + '"></label></div>' +
      '<p class="sub" style="margin:0">Optional detail. For a fast log, tap a body part on Home.</p>');
    const list = draft.exercises.length ? draft.exercises.map(exCard).join('') : '';
    return head + '<div id="exList">' + list + '</div>' +
      '<button class="btn block" data-action="open-picker">+ Add exercise</button>' +
      (draft.exercises.length ? '<button class="btn block ghost" data-action="discard-draft" style="margin-top:8px">Discard draft</button>' : '') +
      '<div class="sticky-bar" id="logBar">' + barHtml() + '</div>';
  }
  function findDraftEx(k) { return draft.exercises.find((e) => e.k === k); }

  function addExercise(def) {
    const key = C.exKey(def);
    const last = C.lastPerformance(state, key, draft.date);
    const cardio = def.part === 'cardio';
    const sets = last
      ? last.sets.map((s) => (cardio ? { min: String(s.min || ''), km: String(s.km || '') } : { kg: String(s.kg || ''), reps: String(s.reps || '') }))
      : [cardio ? { min: '', km: '' } : { kg: '', reps: '' }];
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
    const ses = C.sessionFromDraft(draft, Date.now());
    if (!ses) { toast('Enter at least one set'); return; }
    const before = C.analyze(state, today());
    state.sessions[ses.id] = ses;
    save();
    const after = C.analyze(state, today());
    const rep = C.finishReport(before, after, ses);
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
      return '<button class="pick" data-action="pick" data-id="' + esc(e.id) + '"><span><span class="t">' + esc(e.name) + '</span><br><span class="s">' +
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

  /* ---------- sheet / modal ---------- */
  let lastFocus = null;
  function openSheet(title, body) {
    lastFocus = document.activeElement;
    sheetEl.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="grab" aria-hidden="true"></div>' +
      '<div class="sheet-head"><h2 class="sec-title left">[ ' + esc(title.toUpperCase()) + ' ]</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">✕</button></div>' + body + '</div>';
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
  function viewQuests() {
    const t = a.today;
    const done = (state.qlog[t] && state.qlog[t].done) || [];
    const quests = state.settings.quests;
    let daily;
    if (ui.editQuests) {
      daily = quests.map((q, i) =>
        '<div class="quest-edit-row"><input class="input" data-qedit="' + i + '" maxlength="80" value="' + esc(q.label) + '" aria-label="Quest ' + (i + 1) + '">' +
        '<button class="del-x" data-action="quest-del" data-i="' + i + '" aria-label="Delete quest">×</button></div>').join('') +
        '<div class="row"><button class="btn small" data-action="quest-add">+ Add quest</button><button class="btn small primary" data-action="quest-done">Done</button></div>';
    } else {
      const trained = a.days[t] && a.days[t].parts.size > 0;
      daily = quests.map((q) => {
        const on = done.includes(q.id);
        return '<button class="quest" data-action="quest" data-id="' + esc(q.id) + '" aria-pressed="' + on + '"><span class="box" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
          '<span class="ql">' + esc(q.label) + '</span><span class="qx">+' + C.XP.dailyQuest + '</span></button>';
      }).join('') +
        '<div class="quest auto" aria-pressed="' + !!trained + '"><span class="box" aria-hidden="true">' + (trained ? '✓' : '') + '</span>' +
        '<span class="ql">Train today <span class="tag">AUTO</span></span><span class="qx">' + (trained ? 'Cleared' : 'Pending') + '</span></div>';
      const n = quests.filter((q) => done.includes(q.id)).length;
      daily += '<div class="row between bonus"><span class="sub">Clear all ' + quests.length + ' for +' + C.XP.dailyAll + ' XP</span><span class="num">' + n + ' / ' + quests.length + '</span></div>' +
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
    return (a.streak.lost ? penaltyPanel() : '') +
      panel('DAILY QUESTS', '<p class="sub qintro">Complete your daily quests. +' + C.XP.dailyQuest + ' XP each.</p>' + daily, '', editBtn) +
      panel('WEEKLY QUESTS', weekly);
  }
  function fmtShort(k) { return C.parseKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }

  /* ================= STATS ================= */
  function viewStats() {
    const t = a.today;
    // body parts, last 30 days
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

    // heatmap 5 weeks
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

    // skill tracker
    const hist = Object.values(a.exHistory).sort((x, y) => y.points.length - x.points.length);
    let skill;
    if (!hist.length) skill = '<p class="empty">Log a strength exercise in the Log tab to track it here.</p>';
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

    // 8 weeks bars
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
      ['Cardio min', Math.round(T.cardioMin)], ['Cardio km', C.fmtNum(T.km)], ['Longest streak', a.streak.longest],
      ['Quests done', T.dailyDone], ['Quick logs', T.quick], ['Rank', a.rank.rank]
    ].map((x) => '<div class="tile"><div class="v">' + esc(x[1]) + '</div><div class="k">' + x[0] + '</div></div>').join('');
    return parts + heatPanel + skillPanel + weeksPanel + panel('LIFETIME', '<div class="tiles">' + tiles + '</div>');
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
    [0, 3.5, 7].forEach((v) => {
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
    return s + '</svg>';
  }

  /* ================= HISTORY ================= */
  function viewHistory() {
    const list = C.sortedSessions(state).reverse();
    if (!list.length) return panel('HISTORY', '<p class="empty">No sessions yet.</p>');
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
    return panel('HISTORY', '<p class="sub mt0">' + plural(list.length, 'entry').replace('entrys', 'entries') + ' · tap to expand</p>') + html;
  }

  /* ================= SETTINGS ================= */
  function openSettings() {
    const st = state.settings;
    openSheet('Settings',
      '<div class="sheet-body">' +
      '<label class="field"><span>Hunter name</span><input class="input" id="setName" maxlength="40" value="' + esc(st.name) + '" autocomplete="off"></label>' +
      '<label class="field"><span>Bodyweight (kg)</span><input class="input" id="setBw" type="text" inputmode="decimal" value="' + esc(st.bodyweight) + '"></label>' +
      '<p class="sub">Bodyweight is added to the load of exercises that count bodyweight.</p>' +
      '<h3 class="sec-title left small">[ BACKUP ]</h3>' +
      '<div class="row"><button class="btn small" data-action="show-backup">Show backup JSON</button><button class="btn small" data-action="copy-backup">Copy</button></div>' +
      '<div id="backupBox"></div>' +
      '<h3 class="sec-title left small">[ RESTORE ]</h3>' +
      '<textarea class="input" id="restoreTxt" placeholder="Paste backup JSON here" aria-label="Backup JSON to restore"></textarea>' +
      '<button class="btn block danger" data-action="restore" style="margin-top:8px">Restore from JSON</button>' +
      '<p class="sub center">Data stays on this device (localStorage).</p></div>');
  }
  function backupJson() { return JSON.stringify(state, null, 1); }

  /* ================= events ================= */
  const VIEWS = { home: viewHome, log: viewLog, quests: viewQuests, stats: viewStats, history: viewHistory };

  document.addEventListener('click', (e) => {
    if (e.target === sheetEl) { closeSheet(); render(); return; }
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) { setTab(tabBtn.dataset.tab); return; }
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const act = el.dataset.action;
    const t = today();
    switch (act) {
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
        ex.sets.push(prev ? Object.assign({}, prev) : ex.part === 'cardio' ? { min: '', km: '' } : { kg: '', reps: '' });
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
        if (el.dataset.armed) { draft = newDraft(); saveDraft(); render(); toast('Draft discarded'); }
        else { el.dataset.armed = '1'; el.textContent = 'Tap again to discard'; el.classList.add('danger'); }
        break;
      case 'finish': finish(); break;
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
    } else if (el.id === 'setBw') {
      const v = C.num(el.value.replace(',', '.'));
      if (v >= 20 && v <= 400) { state.settings.bodyweight = C.round(v, 1); save(); }
    } else if (el.id === 'restoreTxt') {
      ui.confirmRestore = false;
      const b = $('[data-action="restore"]'); if (b) b.textContent = 'Restore from JSON';
    }
  });

  // date change: refresh "Last" lines once the picker closes (not while typing)
  document.addEventListener('change', (e) => {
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
    if (!document.hidden && !typing() && sheetEl.hidden && modalEl.hidden) render();
  });
  window.addEventListener('storage', (e) => {
    if (e.key === C.STORAGE_KEY && !typing()) { state = loadState(); render(); }
  });

  render();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
