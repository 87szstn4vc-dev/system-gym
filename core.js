/* The System gym tracker — pure logic.
 * No DOM, no storage. Works in the browser (window.Core) and in Node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'system.gym.v1';
  const DRAFT_KEY = 'system.gym.draft.v1';

  const PARTS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core', 'cardio'];
  const PART_LABEL = {
    chest: 'Chest', back: 'Back', shoulders: 'Shoulders', arms: 'Arms',
    legs: 'Legs', core: 'Core', cardio: 'Cardio', rest: 'Rest'
  };

  const XP = {
    quickPart: 25, sessionBase: 40, perSet: 8, volumeCap: 150, volumeDiv: 100,
    cardioCap: 60, perPR: 25, dailyQuest: 15, dailyAll: 25, weeklyQuest: 60, weeklyAll: 100, hunter: 50
  };

  const RANKS = [
    { min: 100, rank: 'National', short: 'N' },
    { min: 75, rank: 'S', short: 'S' },
    { min: 50, rank: 'A', short: 'A' },
    { min: 35, rank: 'B', short: 'B' },
    { min: 20, rank: 'C', short: 'C' },
    { min: 10, rank: 'D', short: 'D' },
    { min: 1, rank: 'E', short: 'E' }
  ];

  const TITLES = [
    { min: 100, title: 'Transcendent' },
    { min: 75, title: 'Monarch of Iron' },
    { min: 50, title: 'Apex Hunter' },
    { min: 35, title: 'Steel Vanguard' },
    { min: 30, title: 'Raid Veteran' },
    { min: 20, title: 'Dungeon Breaker' },
    { min: 15, title: 'Iron Seeker' },
    { min: 10, title: 'Gate Walker' },
    { min: 5, title: 'Novice Hunter' },
    { min: 1, title: 'Awakened' }
  ];

  // Manual daily quests. Protein, calories, the day's mission and the weigh-in are automatic.
  const DEFAULT_QUESTS = [
    { id: 'q-warmup', label: 'Warm-up / mobility 10 min' },
    { id: 'q-steps', label: 'Walk 8,000 steps' },
    { id: 'q-sleep', label: 'Sleep 7+ hours' }
  ];

  const L = (id, name, part, bw) => (bw ? { id, name, part, bw: true } : { id, name, part });
  const LIBRARY = [
    L('bench', 'Barbell Bench Press', 'chest'), L('incline-db', 'Incline Dumbbell Press', 'chest'),
    L('db-bench', 'Dumbbell Bench Press', 'chest'), L('cable-fly', 'Cable Fly', 'chest'),
    L('push-up', 'Push-up', 'chest', true), L('dips', 'Dips', 'chest', true),
    L('deadlift', 'Deadlift', 'back'), L('pull-up', 'Pull-up', 'back', true),
    L('chin-up', 'Chin-up', 'back', true), L('bb-row', 'Barbell Row', 'back'),
    L('lat-pulldown', 'Lat Pulldown', 'back'), L('seated-row', 'Seated Cable Row', 'back'),
    L('db-row', 'One-arm Dumbbell Row', 'back'),
    L('ohp', 'Overhead Press', 'shoulders'), L('db-shoulder', 'Dumbbell Shoulder Press', 'shoulders'),
    L('lateral-raise', 'Lateral Raise', 'shoulders'), L('face-pull', 'Face Pull', 'shoulders'),
    L('reverse-fly', 'Reverse Fly', 'shoulders'),
    L('bb-curl', 'Barbell Curl', 'arms'), L('db-curl', 'Dumbbell Curl', 'arms'),
    L('hammer-curl', 'Hammer Curl', 'arms'), L('pushdown', 'Triceps Pushdown', 'arms'),
    L('skull-crusher', 'Skull Crusher', 'arms'), L('close-grip', 'Close-grip Bench Press', 'arms'),
    L('squat', 'Back Squat', 'legs'), L('front-squat', 'Front Squat', 'legs'),
    L('rdl', 'Romanian Deadlift', 'legs'), L('leg-press', 'Leg Press', 'legs'),
    L('lunge', 'Walking Lunge', 'legs'), L('leg-curl', 'Leg Curl', 'legs'),
    L('leg-ext', 'Leg Extension', 'legs'), L('calf-raise', 'Calf Raise', 'legs'),
    L('hip-thrust', 'Hip Thrust', 'legs'),
    L('hanging-leg-raise', 'Hanging Leg Raise', 'core', true), L('ab-wheel', 'Ab Wheel Rollout', 'core', true),
    L('cable-crunch', 'Cable Crunch', 'core'), L('russian-twist', 'Russian Twist', 'core'),
    L('run', 'Running', 'cardio'), L('cycle', 'Cycling', 'cardio'), L('row-erg', 'Rowing Machine', 'cardio'),
    L('incline-walk', 'Incline Walk', 'cardio'), L('stairs', 'Stair Climber', 'cardio'),
    L('swim', 'Swimming', 'cardio'), L('jump-rope', 'Jump Rope', 'cardio'),
    // extra gym moves used by the plan
    L('incline-db-curl', 'Incline Dumbbell Curl', 'arms'), L('oh-tri-ext', 'Overhead Triceps Extension', 'arms'),
    // home moves used by the plan (bw = load is bodyweight + backpack/added kg)
    L('decline-push-up', 'Decline Push-up (feet on a chair)', 'chest', true), L('doorframe-row', 'Door-frame Row', 'back', true),
    L('bottle-lateral-raise', 'Lateral Raise (water bottles)', 'shoulders'),
    L('table-row', 'Table Row (inverted row)', 'back', true), L('pike-push-up', 'Pike Push-up', 'shoulders', true),
    L('elevated-pike', 'Pike Push-up, feet raised', 'shoulders', true), L('band-pull-apart', 'Band Pull-apart', 'shoulders'),
    L('band-face-pull', 'Band Face Pull', 'shoulders'), L('yt-raise', 'Y-T Raise (lying face down)', 'shoulders'),
    L('diamond-push-up', 'Diamond Push-up', 'arms', true), L('close-grip-push-up', 'Close-grip Push-up', 'arms', true),
    L('chair-dips', 'Chair Dips', 'arms', true), L('backpack-curl', 'Backpack Curl', 'arms'),
    L('backpack-hammer', 'Backpack Hammer Curl', 'arms'), L('band-curl', 'Band Curl', 'arms'),
    L('band-oh-ext', 'Band Overhead Triceps Extension', 'arms'),
    L('backpack-squat', 'Backpack Squat', 'legs', true), L('bulgarian', 'Bulgarian Split Squat', 'legs', true),
    L('sl-rdl', 'Single-leg Romanian Deadlift', 'legs', true), L('reverse-lunge', 'Reverse Lunge', 'legs', true),
    L('sl-glute-bridge', 'Single-leg Glute Bridge', 'legs', true), L('sl-calf-raise', 'Single-leg Calf Raise', 'legs', true),
    L('couch-hip-thrust', 'Hip Thrust (back on couch)', 'legs', true), L('step-up', 'Step-up', 'legs', true),
    L('nordic', 'Nordic Curl (lowering)', 'legs', true),
    L('lying-leg-raise', 'Lying Leg Raise', 'core', true), L('dead-bug', 'Dead Bug', 'core', true)
  ];

  /* ---------- small helpers ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parseKey(k) {
    const p = String(k).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function isValidKey(k) {
    return typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && dateKey(parseKey(k)) === k;
  }
  function addDays(k, n) {
    const d = parseKey(k);
    d.setDate(d.getDate() + n);
    return dateKey(d);
  }
  /** whole days from a to b (b - a); DST safe */
  function daysBetween(a, b) {
    return Math.round((parseKey(b) - parseKey(a)) / 86400000);
  }
  /** Monday of the week containing k */
  function weekStart(k) {
    const dow = (parseKey(k).getDay() + 6) % 7;
    return addDays(k, -dow);
  }
  function num(x) {
    const n = Number(x);
    return isFinite(n) && n > 0 ? n : 0;
  }
  function round(n, dp) {
    const f = Math.pow(10, dp || 0);
    return Math.round(n * f) / f;
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function exKey(ex) {
    return ex.id ? String(ex.id) : 'n:' + String(ex.name || '').trim().toLowerCase();
  }

  /* ---------- XP / level / rank ---------- */
  function xpAt(n) {
    n = Math.max(1, Math.floor(n));
    return 100 * (n - 1) + 15 * (n - 1) * (n - 2);
  }
  function levelInfo(xp) {
    xp = Math.max(0, Math.floor(xp || 0));
    let level = 1;
    while (level < 999 && xpAt(level + 1) <= xp) level++;
    const base = xpAt(level), next = xpAt(level + 1);
    return { level, xp, into: xp - base, need: next - base, next, pct: (xp - base) / (next - base) };
  }
  function rankFor(level) {
    return RANKS.find((r) => level >= r.min) || RANKS[RANKS.length - 1];
  }
  function titleFor(level) {
    return (TITLES.find((t) => level >= t.min) || TITLES[TITLES.length - 1]).title;
  }

  /* ---------- lifts ---------- */
  /** Epley estimated one-rep max */
  function e1rm(weight, reps) {
    weight = num(weight); reps = num(reps);
    if (!weight || !reps) return 0;
    return reps === 1 ? weight : weight * (1 + reps / 30);
  }
  const isCardio = (ex) => ex.part === 'cardio';
  function validSets(ex) {
    return (ex.sets || []).filter((s) => (isCardio(ex) ? num(s.min) > 0 || num(s.km) > 0 : num(s.reps) > 0));
  }
  function setLoad(ex, s, bw) {
    return num(s.kg) + (ex.bw ? num(bw) : 0);
  }
  function exerciseSummary(ex, bw) {
    const sets = validSets(ex);
    const out = { sets: sets.length, volume: 0, cardioMin: 0, km: 0, best1RM: 0 };
    for (const s of sets) {
      if (isCardio(ex)) {
        out.cardioMin += num(s.min);
        out.km += num(s.km);
      } else {
        const w = setLoad(ex, s, bw);
        out.volume += w * num(s.reps);
        out.best1RM = Math.max(out.best1RM, e1rm(w, s.reps));
      }
    }
    return out;
  }
  function sessionSummary(ses, bw) {
    const out = { sets: 0, volume: 0, cardioMin: 0, km: 0, parts: [] };
    if (ses.quick) {
      out.parts = (ses.parts || []).slice();
      return out;
    }
    const parts = new Set();
    for (const ex of ses.exercises || []) {
      const s = exerciseSummary(ex, bw);
      if (!s.sets) continue;
      out.sets += s.sets; out.volume += s.volume; out.cardioMin += s.cardioMin; out.km += s.km;
      if (PARTS.includes(ex.part)) parts.add(ex.part);
    }
    out.parts = PARTS.filter((p) => parts.has(p));
    return out;
  }
  function sessionXP(summary, prCount) {
    const lines = [];
    const add = (label, xp) => { if (xp > 0) lines.push({ label, xp: Math.round(xp) }); };
    add('Dungeon cleared', XP.sessionBase);
    add(summary.sets + ' sets × ' + XP.perSet, summary.sets * XP.perSet);
    add('Volume ' + Math.round(summary.volume) + ' kg', Math.min(XP.volumeCap, Math.floor(summary.volume / XP.volumeDiv)));
    add('Cardio ' + Math.round(summary.cardioMin) + ' min', Math.min(XP.cardioCap, Math.floor(summary.cardioMin)));
    add(prCount + ' new record' + (prCount === 1 ? '' : 's'), prCount * XP.perPR);
    return { lines, total: lines.reduce((a, l) => a + l.xp, 0) };
  }

  /* ---------- state ---------- */
  function defaultSettings() {
    return {
      name: 'Hunter', bodyweight: 75,
      quests: DEFAULT_QUESTS.map((q) => ({ id: q.id, label: q.label })), customExercises: [],
      // generic defaults: the user's own stats are entered in the app and stay on the device
      profile: { height: 175, age: 30, sex: 'male', done: false },
      plan: { mode: 'gym', phase: 'cut', start: null, kcalAdjust: 0, adjustedAt: null },
      hunter: { on: false, start: null, cardio: 'rope' }
    };
  }
  function emptyState() {
    return { version: 1, sessions: {}, qlog: {}, food: {}, weights: {}, hunter: {}, settings: defaultSettings() };
  }
  const str = (x, max) => String(x == null ? '' : x).trim().slice(0, max || 80);

  function normalizeExercise(ex) {
    if (!ex || typeof ex !== 'object') return null;
    const part = PARTS.includes(ex.part) ? ex.part : 'chest';
    const out = { id: str(ex.id, 60) || uid('ex'), name: str(ex.name, 60) || 'Exercise', part, sets: [] };
    if (ex.bw) out.bw = true;
    for (const s of Array.isArray(ex.sets) ? ex.sets : []) {
      if (!s || typeof s !== 'object') continue;
      out.sets.push(part === 'cardio' ? { min: num(s.min), km: num(s.km) } : { kg: num(s.kg), reps: Math.floor(num(s.reps)) });
    }
    return out;
  }
  function normalizeSession(ses, id) {
    if (!ses || typeof ses !== 'object' || !isValidKey(ses.date)) return null;
    const createdAt = Number(ses.createdAt) || parseKey(ses.date).getTime();
    if (ses.quick || String(id || ses.id).startsWith('quick-')) {
      const parts = PARTS.filter((p) => Array.isArray(ses.parts) && ses.parts.includes(p));
      const rest = !!ses.rest && !parts.length;
      if (!parts.length && !rest) return null;
      return { id: 'quick-' + ses.date, date: ses.date, quick: true, parts, rest, createdAt };
    }
    const exercises = (Array.isArray(ses.exercises) ? ses.exercises : []).map(normalizeExercise).filter(Boolean);
    const out = { id: str(ses.id || id, 60) || uid('s'), date: ses.date, name: str(ses.name, 60), exercises, createdAt };
    if (PLAN_WEEK.includes(ses.planDay)) out.planDay = ses.planDay;
    return out;
  }
  /** Validate and clean arbitrary JSON into a state. Throws on garbage. */
  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Backup must be a JSON object');
    if (!raw.sessions && !raw.settings && !raw.qlog) throw new Error('No sessions, qlog or settings found');
    const s = emptyState();
    if (raw.sessions && typeof raw.sessions === 'object') {
      for (const id of Object.keys(raw.sessions)) {
        const n = normalizeSession(raw.sessions[id], id);
        if (n) s.sessions[n.id] = n;
      }
    }
    if (raw.qlog && typeof raw.qlog === 'object') {
      for (const k of Object.keys(raw.qlog)) {
        const q = raw.qlog[k];
        if (!isValidKey(k) || !q || !Array.isArray(q.done)) continue;
        const done = [...new Set(q.done.map((x) => str(x, 60)).filter(Boolean))];
        if (done.length) s.qlog[k] = { done, total: Math.max(done.length, Math.floor(num(q.total))) };
      }
    }
    const rs = raw.settings || {};
    if (rs.name != null && str(rs.name, 40)) s.settings.name = str(rs.name, 40);
    const bw = num(rs.bodyweight);
    if (bw >= 20 && bw <= 400) s.settings.bodyweight = round(bw, 1);
    if (Array.isArray(rs.quests)) {
      s.settings.quests = rs.quests
        .filter((q) => q && str(q.label))
        .slice(0, 12)
        .map((q) => ({ id: str(q.id, 60) || uid('q'), label: str(q.label, 80) }));
    }
    if (s.settings.quests.length > 1) {
      // migrate: protein is an automatic quest now
      s.settings.quests = s.settings.quests.filter((q) => !(q.id === 'q-protein' && q.label === 'Hit protein target'));
    }
    if (!s.settings.quests.length) s.settings.quests = defaultSettings().quests;
    const pr = rs.profile || {};
    const h = num(pr.height), age = num(pr.age);
    if (h >= 120 && h <= 230) s.settings.profile.height = round(h, 1);
    if (age >= 13 && age <= 100) s.settings.profile.age = Math.round(age);
    if (pr.sex === 'female' || pr.sex === 'male') s.settings.profile.sex = pr.sex;
    s.settings.profile.done = !!pr.done;
    const pl = rs.plan || {};
    if (pl.mode === 'gym' || pl.mode === 'home') s.settings.plan.mode = pl.mode;
    if (PHASES[pl.phase]) s.settings.plan.phase = pl.phase;
    if (isValidKey(pl.start)) s.settings.plan.start = pl.start;
    if (isValidKey(pl.weekStart)) s.settings.plan.weekStart = pl.weekStart;
    if (isValidKey(pl.adjustedAt)) s.settings.plan.adjustedAt = pl.adjustedAt;
    const adj = Math.round(Number(pl.kcalAdjust) || 0);
    s.settings.plan.kcalAdjust = Math.max(-1500, Math.min(1500, adj));
    const hs = rs.hunter || {};
    s.settings.hunter = { on: !!hs.on, start: isValidKey(hs.start) ? hs.start : null, cardio: HUNTER_CARDIO.some((c) => c.id === hs.cardio) ? hs.cardio : 'rope' };
    if (raw.hunter && typeof raw.hunter === 'object') {
      for (const k of Object.keys(raw.hunter)) {
        const h = raw.hunter[k];
        if (!isValidKey(k) || !h || typeof h !== 'object') continue;
        const o = cleanHunter(h);
        if (o.push || o.sit || o.squat || o.km) s.hunter[k] = o;
      }
    }
    if (raw.weights && typeof raw.weights === 'object') {
      for (const k of Object.keys(raw.weights)) {
        const kg = num(raw.weights[k]);
        if (isValidKey(k) && kg >= 20 && kg <= 400) s.weights[k] = round(kg, 1);
      }
    }
    if (raw.food && typeof raw.food === 'object') {
      for (const k of Object.keys(raw.food)) {
        const f = raw.food[k];
        if (!isValidKey(k) || !f || typeof f !== 'object') continue;
        const done = [...new Set((Array.isArray(f.done) ? f.done : []).filter((id) => foodItem(id)))];
        const extra = (Array.isArray(f.extra) ? f.extra : []).filter((e) => e && (num(e.kcal) || num(e.p)))
          .map((e) => ({ id: str(e.id, 40) || uid('f'), name: str(e.name, 60) || 'Food', kcal: Math.min(5000, Math.round(num(e.kcal))), p: Math.min(500, Math.round(num(e.p))) }));
        if (!done.length && !extra.length) continue;
        const o = { done, extra };
        if (f.target && num(f.target.kcal)) o.target = { kcal: Math.round(num(f.target.kcal)), p: Math.round(num(f.target.p)) };
        s.food[k] = o;
      }
    }
    if (Array.isArray(rs.customExercises)) {
      s.settings.customExercises = rs.customExercises
        .filter((e) => e && str(e.name))
        .map((e) => {
          const o = { id: str(e.id, 60) || uid('cx'), name: str(e.name, 60), part: PARTS.includes(e.part) ? e.part : 'chest', custom: true };
          if (e.bw) o.bw = true;
          return o;
        });
    }
    return s;
  }

  function allExercises(state) {
    return LIBRARY.concat((state && state.settings && state.settings.customExercises) || []);
  }
  function findExercise(state, id) {
    return allExercises(state).find((e) => e.id === id) || null;
  }

  /** One-tap log: toggle a body part (or 'rest') for a date. Mutates and returns state. */
  function toggleQuick(state, date, part, now) {
    const id = 'quick-' + date;
    let s = state.sessions[id];
    if (!s) s = { id, date, quick: true, parts: [], rest: false, createdAt: now || Date.now() };
    if (part === 'rest') {
      if (s.rest) s.rest = false;
      else { s.rest = true; s.parts = []; }
    } else if (PARTS.includes(part)) {
      s.rest = false;
      const i = s.parts.indexOf(part);
      if (i >= 0) s.parts.splice(i, 1);
      else s.parts = PARTS.filter((p) => p === part || s.parts.includes(p));
    }
    if (!s.rest && !s.parts.length) delete state.sessions[id];
    else state.sessions[id] = s;
    return state;
  }

  /** Toggle a daily quest for a date. Mutates and returns state. */
  function toggleDailyQuest(state, date, questId) {
    const total = state.settings.quests.length;
    const q = state.qlog[date] || { done: [], total };
    const i = q.done.indexOf(questId);
    if (i >= 0) q.done.splice(i, 1);
    else q.done.push(questId);
    q.total = total;
    if (q.done.length) state.qlog[date] = q;
    else delete state.qlog[date];
    return state;
  }

  /** Turn a Log-tab draft into a session; null when nothing valid was entered. */
  function sessionFromDraft(draft, createdAt) {
    if (!draft || !isValidKey(draft.date)) return null;
    const exercises = (draft.exercises || [])
      .map(normalizeExercise)
      .filter(Boolean)
      .map((ex) => Object.assign(ex, { sets: validSets(ex) }))
      .filter((ex) => ex.sets.length);
    if (!exercises.length) return null;
    const out = {
      id: draft.id || uid('s'),
      date: draft.date,
      name: str(draft.name, 60),
      exercises,
      createdAt: createdAt || Date.now()
    };
    if (PLAN_WEEK.includes(draft.planDay)) out.planDay = draft.planDay;
    return out;
  }

  function sortedSessions(state) {
    return Object.values(state.sessions).sort(
      (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : 1))
    );
  }

  /** Most recent earlier entry of an exercise, for pre-fill. */
  function lastPerformance(state, key, beforeDate) {
    const list = sortedSessions(state).reverse();
    for (const ses of list) {
      if (ses.quick || (beforeDate && ses.date > beforeDate)) continue;
      const ex = (ses.exercises || []).find((e) => exKey(e) === key && validSets(e).length);
      if (ex) return { date: ses.date, sessionId: ses.id, exercise: ex, sets: validSets(ex) };
    }
    return null;
  }

  function weeklyQuests(w) {
    w = w || { days: 0, weighs: 0, prs: 0 };
    const list = [
      { id: 'w-days', label: 'Train on 4 days', progress: Math.min(w.days || 0, 4), target: 4 },
      { id: 'w-weigh', label: 'Weigh in on 5 days', progress: Math.min(w.weighs || 0, 5), target: 5 },
      { id: 'w-pr', label: 'Set 1 new record', progress: Math.min(w.prs || 0, 1), target: 1 }
    ];
    list.forEach((q) => { q.done = q.progress >= q.target; });
    const doneCount = list.filter((q) => q.done).length;
    const allDone = doneCount === list.length;
    return { list, doneCount, allDone, xp: doneCount * XP.weeklyQuest + (allDone ? XP.weeklyAll : 0) };
  }


  /** Derive everything (XP, PRs, streak, stats) from the raw state. */
  function analyze(state, today) {
    today = today || dateKey();
    const bw = state.settings.bodyweight;
    const list = sortedSessions(state);
    const best = {};
    const sessions = {};
    const days = {};
    const prs = [];
    const exHistory = {};
    const partLast = {};
    const day = (k) => days[k] || (days[k] = { parts: new Set(), rest: false, xp: 0, sessions: [] });
    const totals = { sessions: 0, quick: 0, sets: 0, volume: 0, cardioMin: 0, km: 0, prs: 0, dailyDone: 0 };
    let xpTraining = 0;

    for (const ses of list) {
      const d = day(ses.date);
      d.sessions.push(ses.id);
      const summary = sessionSummary(ses, bw);
      summary.parts.forEach((p) => {
        d.parts.add(p);
        if (!partLast[p] || ses.date > partLast[p]) partLast[p] = ses.date;
      });
      if (ses.quick) {
        if (ses.rest) d.rest = true;
        const xp = summary.parts.length * XP.quickPart;
        sessions[ses.id] = { summary, prs: [], xp: { total: xp, lines: xp ? [{ label: summary.parts.length + ' body part' + (summary.parts.length === 1 ? '' : 's') + ' × ' + XP.quickPart, xp }] : [] } };
        d.xp += xp; xpTraining += xp;
        if (summary.parts.length) totals.quick++;
        continue;
      }
      // best e1RM per exercise in this session
      const sesBest = {};
      for (const ex of ses.exercises || []) {
        if (isCardio(ex)) continue;
        const s = exerciseSummary(ex, bw);
        if (!s.best1RM) continue;
        const k = exKey(ex);
        if (!sesBest[k] || s.best1RM > sesBest[k].value) sesBest[k] = { value: s.best1RM, name: ex.name, bw: !!ex.bw, sets: validSets(ex) };
      }
      const sesPrs = [];
      for (const k of Object.keys(sesBest)) {
        const v = sesBest[k].value;
        const prior = best[k];
        const isPr = prior !== undefined && v > prior + 1e-9;
        if (isPr) {
          const pr = { date: ses.date, sessionId: ses.id, key: k, name: sesBest[k].name, value: v, prev: prior };
          sesPrs.push(pr); prs.push(pr);
        }
        best[k] = prior === undefined ? v : Math.max(prior, v);
        (exHistory[k] || (exHistory[k] = { key: k, name: sesBest[k].name, points: [] })).points.push({
          date: ses.date, sessionId: ses.id, value: v, pr: isPr, bw: sesBest[k].bw, sets: sesBest[k].sets
        });
        exHistory[k].name = sesBest[k].name;
      }
      const xp = sessionXP(summary, sesPrs.length);
      sessions[ses.id] = { summary, prs: sesPrs, xp };
      d.xp += xp.total; xpTraining += xp.total;
      totals.sessions++; totals.sets += summary.sets; totals.volume += summary.volume;
      totals.cardioMin += summary.cardioMin; totals.km += summary.km;
    }
    totals.prs = prs.length;

    // daily quests (manual + automatic)
    let xpDaily = 0;
    const daily = {};
    const qDates = new Set(Object.keys(state.qlog || {}).concat(Object.keys(state.food || {}), Object.keys(state.weights || {}), Object.keys(state.hunter || {}), Object.keys(days)));
    for (const k of qDates) {
      const st = dailyStatus(state, k, days);
      daily[k] = st;
      if (!st.xp) continue;
      xpDaily += st.xp;
      totals.dailyDone += st.doneCount;
      day(k).xp += st.xp;
    }

    // training / active days
    const isTraining = (k) => !!days[k] && days[k].parts.size > 0;
    const isActive = (k) => !!days[k] && (days[k].parts.size > 0 || days[k].rest);
    const trainingDays = Object.keys(days).filter(isTraining).sort();
    const cardioDays = trainingDays.filter((k) => days[k].parts.has('cardio')).length;

    // weekly quests
    const weeks = {};
    const wk = (k) => weeks[k] || (weeks[k] = { start: k, days: 0, partSet: new Set(), prs: 0, weighs: 0 });
    for (const k of trainingDays) {
      const w = wk(weekStart(k));
      w.days++;
      days[k].parts.forEach((p) => w.partSet.add(p));
    }
    for (const pr of prs) wk(weekStart(pr.date)).prs++;
    for (const k of Object.keys(state.weights || {})) wk(weekStart(k)).weighs++;
    let xpWeekly = 0;
    for (const k of Object.keys(weeks)) {
      const w = weeks[k];
      w.parts = w.partSet.size;
      w.quests = weeklyQuests(w);
      xpWeekly += w.quests.xp;
    }

    // streak
    const yesterday = addDays(today, -1);
    let cur = isActive(today) ? today : yesterday;
    let streak = 0;
    while (isActive(cur)) { streak++; cur = addDays(cur, -1); }
    const activeDays = Object.keys(days).filter(isActive).sort();
    let longest = 0, run = 0, prev = null;
    for (const k of activeDays) {
      run = prev && daysBetween(prev, k) === 1 ? run + 1 : 1;
      longest = Math.max(longest, run);
      prev = k;
    }
    const streakLost = !isActive(today) && !isActive(yesterday) && activeDays.some((k) => k < today);

    // attributes
    const top = Object.values(best).sort((a, b) => b - a).slice(0, 3);
    const attrs = {
      STR: 10 + Math.round(top.reduce((a, b) => a + b, 0) / 8),
      END: 10 + Math.round(Math.sqrt(totals.volume) / 10 + trainingDays.length * 0.4),
      AGI: 10 + Math.round(Math.sqrt(totals.cardioMin) * 2 + cardioDays * 0.3),
      VIT: 10 + Math.round(trainingDays.length * 0.8),
      INT: 10 + prs.length * 2,
      SEN: 10 + Math.round(totals.dailyDone * 0.5)
    };

    const totalXP = xpTraining + xpDaily + xpWeekly;
    const lv = levelInfo(totalXP);
    const thisWeek = weeks[weekStart(today)] || { start: weekStart(today), days: 0, parts: 0, prs: 0, weighs: 0, partSet: new Set() };
    if (!thisWeek.quests) thisWeek.quests = weeklyQuests(thisWeek);

    return {
      today, days, daily, sessions, prs, best, exHistory, partLast, weeks, thisWeek,
      todayQuests: daily[today] || dailyStatus(state, today, days),
      trainingDays, activeDays, totals,
      xp: { total: totalXP, training: xpTraining, daily: xpDaily, weekly: xpWeekly },
      level: lv, rank: rankFor(lv.level), title: titleFor(lv.level),
      streak: { current: streak, longest, lost: streakLost, todayActive: isActive(today) },
      attrs
    };
  }

  function daysSince(a, part) {
    const last = a.partLast[part];
    return last ? daysBetween(last, a.today) : null;
  }

  /** The body part left longest (never-trained first); null when everything is done today. */
  function nextUp(a) {
    let pick = null, pickDays = -1;
    for (const p of PARTS) {
      const d = daysSince(a, p);
      if (d === 0) continue;
      const score = d === null ? Infinity : d;
      if (score > pickDays) { pick = p; pickDays = score; }
    }
    return pick ? { part: pick, days: pickDays === Infinity ? null : pickDays } : null;
  }

  /** Compare two analyses around a finished session for the notification window. */
  function finishReport(before, after, ses) {
    const info = after.sessions[ses.id] || { xp: { lines: [], total: 0 }, prs: [] };
    const wk = weekStart(ses.date);
    const wb = (before.weeks[wk] && before.weeks[wk].quests) || weeklyQuests();
    const wa = (after.weeks[wk] && after.weeks[wk].quests) || weeklyQuests();
    const newWeekly = wa.list.filter((q) => q.done && !wb.list.find((b) => b.id === q.id).done);
    const db = before.daily[ses.date], da = after.daily[ses.date];
    return {
      dailyXP: (da ? da.xp : 0) - (db ? db.xp : 0),
      xp: info.xp,
      prs: info.prs,
      weekly: newWeekly,
      weeklyAll: wa.allDone && !wb.allDone,
      weeklyXP: wa.xp - wb.xp,
      gained: after.xp.total - before.xp.total,
      levelBefore: before.level.level,
      levelAfter: after.level.level,
      rankBefore: before.rank.rank,
      rankAfter: after.rank.rank,
      levelUp: after.level.level > before.level.level,
      rankUp: after.rank.rank !== before.rank.rank && after.level.level > before.level.level
    };
  }

  function fmtNum(n, dp) {
    n = round(n || 0, dp == null ? 1 : dp);
    return String(n);
  }
  function fmtSet(ex, s) {
    if (isCardio(ex)) {
      const bits = [];
      if (num(s.min)) bits.push(fmtNum(s.min) + ' min');
      if (num(s.km)) bits.push(fmtNum(s.km, 2) + ' km');
      return bits.join(' / ');
    }
    const kg = num(s.kg);
    const w = ex.bw ? (kg ? 'BW+' + fmtNum(kg) : 'BW') : fmtNum(kg) + 'kg';
    return w + '×' + Math.floor(num(s.reps));
  }

  /* ---------- the goal plan: training ---------- */
  // Mon..Sun: 4-day Upper/Lower split. ua/la/ub/lb = training (every muscle twice a week), walk/rest = recovery.
  const PLAN_WEEK = ['ua', 'la', 'walk', 'ub', 'lb', 'walk', 'rest'];
  const TRAIN_KEYS = ['ua', 'la', 'ub', 'lb'];
  const T = (id, sets, lo, hi, side) => ({ id, sets, lo, hi: hi == null ? lo : hi, side: side || '' });
  const PLAN = {
    gym: {
      ua: { name: 'Upper A', focus: 'Chest + back', ex: [T('bench', 4, 6, 8), T('bb-row', 4, 8, 10), T('incline-db', 3, 8, 12), T('lat-pulldown', 3, 10, 12), T('lateral-raise', 3, 12, 20), T('pushdown', 3, 10, 15), T('db-curl', 3, 10, 15)] },
      la: { name: 'Lower A', focus: 'Squat + core', ex: [T('squat', 4, 6, 8), T('rdl', 3, 8, 10), T('leg-press', 3, 10, 12), T('leg-curl', 3, 10, 15), T('calf-raise', 3, 12, 15), T('hanging-leg-raise', 3, 10, 15)] },
      ub: { name: 'Upper B', focus: 'Shoulders + back', ex: [T('ohp', 4, 6, 8), T('pull-up', 4, 6, 10), T('dips', 3, 8, 12), T('seated-row', 3, 10, 12), T('lateral-raise', 4, 12, 20), T('face-pull', 3, 15, 20), T('hammer-curl', 3, 10, 12), T('skull-crusher', 3, 10, 12)] },
      lb: { name: 'Lower B', focus: 'Hinge + core', ex: [T('deadlift', 3, 5), T('lunge', 3, 10, 10, 'leg'), T('leg-ext', 3, 12, 15), T('leg-curl', 3, 12, 15), T('calf-raise', 3, 15), T('cable-crunch', 3, 12, 15)] },
    },
    home: {} // built below from the gym plan: the same workout, slot by slot, without equipment
  };
  /** Gym exercise → its no-equipment version: [home id, rep low, rep high, per side]. Sets stay the same as the gym slot. */
  const HOME_SWAP = {
    bench: ['push-up', 8, 20], 'bb-row': ['table-row', 8, 15], 'incline-db': ['decline-push-up', 8, 15], 'lat-pulldown': ['doorframe-row', 10, 15],
    'lateral-raise': ['bottle-lateral-raise', 15, 25], pushdown: ['diamond-push-up', 8, 15], 'db-curl': ['backpack-curl', 10, 15],
    squat: ['backpack-squat', 12, 20], rdl: ['couch-hip-thrust', 12, 20], 'leg-press': ['bulgarian', 8, 12, 'leg'], 'leg-curl': ['nordic', 4, 6],
    'calf-raise': ['sl-calf-raise', 15, 20], 'hanging-leg-raise': ['lying-leg-raise', 12, 15],
    ohp: ['elevated-pike', 5, 10], 'pull-up': ['table-row', 8, 15], dips: ['chair-dips', 8, 15], 'seated-row': ['doorframe-row', 10, 15],
    'face-pull': ['yt-raise', 10, 15], 'hammer-curl': ['backpack-hammer', 10, 15], 'skull-crusher': ['close-grip-push-up', 'max', 'max'],
    deadlift: ['sl-rdl', 8, 12, 'leg'], lunge: ['reverse-lunge', 10, 12, 'leg'], 'leg-ext': ['step-up', 10, 12, 'leg'], 'cable-crunch': ['dead-bug', 10, 12, 'side']
  };
  for (const k of Object.keys(PLAN.gym)) {
    const g = PLAN.gym[k];
    PLAN.home[k] = {
      name: g.name, focus: g.focus,
      ex: g.ex.map((t) => {
        const h = HOME_SWAP[t.id];
        // Lower B: a glute bridge instead of a second round of nordics in the same week
        if (k === 'lb' && t.id === 'leg-curl') return Object.assign(T('sl-glute-bridge', t.sets, 12, 15, 'leg'), { swapFor: t.id });
        return Object.assign(T(h[0], t.sets, h[1], h[2], h[3]), { swapFor: t.id });
      })
    };
  }
  const REST_DAYS = {
    walk: { name: 'Walk + recover', focus: 'A 20–30 min walk or easy bike ride' },
    rest: { name: 'Rest day', focus: 'Recover. Food, steps and sleep still count.' }
  };
  const MODE_NOTE = {
    gym: 'Full gym: barbells, dumbbells, cables and machines.',
    home: 'No equipment: your body plus things at home, a chair, a sturdy table, a door frame, a backpack with books and two water bottles. Each exercise replaces the gym one in the same spot.'
  };

  function targetText(t) {
    const reps = t.lo === 'max' ? 'max' : t.lo === t.hi ? String(t.lo) : t.lo + '–' + t.hi;
    return t.sets + ' × ' + reps + (t.side ? ' / ' + t.side : '');
  }
  /**
   * Rest between sets in seconds, from the rep target (the Plan's rule):
   * heavy sets (≤ 8 reps) 2½ min, moderate (≤ 12) 90 s, light / high-rep 60 s, max-rep sets 90 s, cardio none.
   */
  function restSeconds(ex) {
    if (!ex || ex.part === 'cardio') return 0;
    const t = ex.target;
    if (!t || t.lo === 'max') return 90;
    return t.lo <= 8 ? 150 : t.lo <= 12 ? 90 : 60;
  }
  /**
   * Day of the plan week (0–6). Without a chosen start it follows the calendar (Mon = 0). With
   * settings.plan.weekStart the week starts on that date's weekday, so day 7 (rest) can fall on any weekday.
   */
  function planIndex(date, state) {
    const ws = state && state.settings && state.settings.plan && state.settings.plan.weekStart;
    if (ws && isValidKey(ws)) return ((daysBetween(ws, date) % 7) + 7) % 7;
    return (parseKey(date).getDay() + 6) % 7;
  }
  function planDayKey(date, state) {
    return PLAN_WEEK[planIndex(date, state)];
  }
  /** Make a date day 1 of the week: the training plan, its 4-week checkpoints and the Daily Quest start there. */
  function startWeek(state, date) {
    state.settings.plan.start = date;
    state.settings.plan.weekStart = date;
    const h = state.settings.hunter || (state.settings.hunter = { on: true, start: null, cardio: 'rope' });
    h.start = date;
    return state;
  }
  /** What the plan says for a date: training day or recovery. */
  function planDay(state, date) {
    const key = planDayKey(date, state);
    const mode = state.settings.plan.mode;
    const day = PLAN[mode][key];
    if (day) return { key, mode, training: true, name: day.name, focus: day.focus, ex: day.ex };
    return { key, mode, training: false, recovery: true, name: REST_DAYS[key].name, focus: REST_DAYS[key].focus, ex: [] };
  }

  /** Sets to pre-fill for one planned exercise: last session, with +weight when the top of the range was hit. */
  function prescribe(state, t, mode, beforeDate) {
    const def = findExercise(state, t.id) || { id: t.id, name: t.id, part: 'chest' };
    const last = lastPerformance(state, t.id, beforeDate);
    // first time: reps pre-filled with the bottom of the range, so a set can be ticked without typing
    const blank = () => ({ kg: '', reps: t.lo === 'max' ? '10' : String(t.lo) });
    if (!last) return { def, sets: Array.from({ length: t.sets }, blank), hint: '', last: null };
    const ls = last.sets;
    const sets = Array.from({ length: t.sets }, (_, i) => {
      const s = ls[Math.min(i, ls.length - 1)];
      return { kg: num(s.kg) ? String(num(s.kg)) : '', reps: num(s.reps) ? String(Math.floor(num(s.reps))) : '' };
    });
    let hint = '';
    const hitTop = t.lo !== 'max' && ls.length >= t.sets && ls.slice(0, t.sets).every((s) => num(s.reps) >= t.hi);
    if (hitTop) {
      if (mode === 'gym' && !def.bw) {
        const inc = num(ls[0].kg) < 20 ? 1 : 2.5;
        sets.forEach((s) => { s.kg = String(round(num(s.kg) + inc, 2)); s.reps = String(t.lo); });
        hint = '+' + inc + ' kg: you hit ' + t.hi + ' reps on every set last time';
      } else {
        hint = 'You hit ' + t.hi + ' reps on every set last time. Make it harder: more backpack weight, slower lowering or a harder version.';
      }
    }
    return { def, sets, hint, last };
  }

  /** Build a Log draft for a plan day. */
  function planDraft(state, date, key) {
    const mode = state.settings.plan.mode;
    const day = PLAN[mode][key];
    if (!day) return null;
    return {
      date, name: day.name, planDay: key, mode,
      exercises: day.ex.map((t, slot) => makeEx(state, t, mode, date, slot))
    };
  }
  /** A draft exercise for a plan target, pre-filled from your history. */
  function makeEx(state, t, mode, date, slot) {
    const p = prescribe(state, t, mode, date);
    const ex = { k: uid('k'), id: p.def.id, name: p.def.name, part: p.def.part, sets: p.sets, target: { sets: t.sets, lo: t.lo, hi: t.hi, side: t.side }, hint: p.hint };
    if (slot != null) ex.slot = slot;
    if (t.swapFor) { const g = findExercise(state, t.swapFor); if (g) ex.swapFor = g.name; }
    if (p.def.bw) ex.bw = true;
    return ex;
  }
  /** Home exercise → the gym target it stands in for (first plan slot that uses it). */
  const GYM_OF = {};
  for (const k of TRAIN_KEYS) PLAN.home[k].ex.forEach((h, i) => { if (!GYM_OF[h.id]) GYM_OF[h.id] = PLAN.gym[k].ex[i]; });
  /** Which version an exercise can switch to: 'home', 'gym' or null. */
  function swapTarget(ex) {
    return HOME_SWAP[ex.id] ? 'home' : GYM_OF[ex.id] ? 'gym' : null;
  }
  /** One exercise switched to its gym or home version (same number of sets); unchanged if it has none. */
  function swapExercise(state, ex, mode, date) {
    let t = null;
    if (mode === 'home' && HOME_SWAP[ex.id]) {
      const h = HOME_SWAP[ex.id];
      t = Object.assign(T(h[0], ex.sets.length, h[1], h[2], h[3]), { swapFor: ex.id });
    } else if (mode === 'gym' && GYM_OF[ex.id]) {
      const g = GYM_OF[ex.id];
      t = T(g.id, ex.sets.length, g.lo, g.hi, g.side);
    }
    return t ? makeEx(state, t, mode, date, ex.slot) : ex;
  }

  /**
   * Switch a whole draft between gym and home: every exercise with no ticked set yet becomes the
   * other version (plan exercises by slot, others by their swap pair). Ticked exercises stay.
   */
  function switchDraftMode(state, draft, mode) {
    if (!draft || !PLAN[mode]) return draft;
    const plan = PLAN[mode][draft.planDay];
    const st = Object.assign({}, state, { settings: Object.assign({}, state.settings, { plan: Object.assign({}, state.settings.plan, { mode }) }) });
    const fresh = plan ? planDraft(st, draft.date, draft.planDay) : null;
    const exercises = draft.exercises.map((ex) => {
      if (ex.sets.some((x) => x.done)) return ex;
      if (fresh && ex.slot != null && fresh.exercises[ex.slot]) return fresh.exercises[ex.slot];
      return swapExercise(state, ex, mode, draft.date);
    });
    return Object.assign({}, draft, { mode, exercises });
  }

  /* ---------- the goal plan: food ---------- */
  const PHASES = {
    cut: { label: 'Cut', check: 'Belly, no ab outline', rate: 'Lose 0.5–1% of body weight a week', blocks: 0 },
    recomp: { label: 'Recomp', check: 'Flat stomach, abs faint', rate: 'Hold your weight; waist down, lifts up', blocks: 1 },
    gain: { label: 'Lean gain', check: 'Abs clearly visible', rate: 'Gain 0.25–0.5% of body weight a week', blocks: 3 }
  };
  const ACTIVITY = 1.55; // training 4 days a week + walks and daily steps
  const I = (name, qty, unit, aisle, note) => ({ name, qty, unit, aisle, note: note || '' });
  /**
   * Approximate nutrition: [kcal, protein g] per 100 g / 100 ml, or per piece / slice.
   * Standard food-table values (raw weights unless noted). Recipe totals are computed from this.
   */
  const NUTR = {
    'Rolled oats': [379, 13.2], 'Whey protein': [400, 80], 'Banana': [105, 1.3], 'Eggs': [72, 6.3],
    'Egg whites': [52, 10.9], 'Water': [0, 0], 'Chicken breast': [120, 22.5], 'Rice': [360, 6.7],
    'Mixed vegetables': [40, 2.5], 'Olive oil': [820, 0], 'Greek yogurt 0%': [59, 10.3], 'Berries': [50, 0.8],
    'Almonds': [579, 21], 'Salmon fillet': [208, 20.4], 'Potatoes': [77, 2], 'Salad leaves, cucumber, tomato': [18, 1],
    'Lemon': [16, 0.6], 'Wholegrain bread': [100, 5], 'Milk (semi-skimmed)': [47, 3.4], 'Rice cakes': [35, 0.8],
    'Peanut butter': [588, 25], 'Lean beef mince (5% fat)': [137, 21.4], 'Turkey mince': [114, 23.7],
    'Pasta': [371, 13], 'Chopped tomatoes (tin)': [24, 1.2], 'Onion': [40, 1.1], 'Tuna (tin, drained)': [116, 25.5],
    'Tortilla wraps': [180, 5], 'Cottage cheese': [84, 11], 'Pineapple': [50, 0.5], 'Skyr': [63, 11],
    'Muesli (no added sugar)': [360, 10], 'Cod fillet': [82, 18], 'Sweet potatoes': [86, 1.6], 'Firm tofu': [144, 17.3],
    'Egg noodles': [384, 14], 'Soy sauce': [53, 8], 'Frozen peas': [81, 5.4], 'Honey': [304, 0.3],
    'Chicken thighs (boneless, skinless)': [121, 19.7], 'Prawns': [85, 20], 'Spinach': [23, 2.9],
    'Mushrooms': [22, 3.1], 'Kidney beans (tin, drained)': [100, 7], 'Apple': [95, 0.5], 'Avocado': [160, 2]
  };
  const SPICE = (text) => I(text, null, '', 'Pantry');
  const RECIPES = [
    // Breakfasts
    { id: 'm1', name: 'Breakfast', title: 'Protein oats + eggs', mins: 10,
      ing: [I('Rolled oats', 80, 'g', 'Grains & bread'), I('Whey protein', 30, 'g', 'Protein', '1 scoop'), I('Banana', 1, 'pcs', 'Fruit & veg'), I('Eggs', 2, 'pcs', 'Dairy & eggs'), I('Water', 250, 'ml', '')],
      steps: ['Put the oats, 250 ml water and a pinch of salt in a pot (or a large microwave bowl).', 'Simmer 3–4 minutes, stirring (microwave: 2 minutes, stir halfway).', 'Take it off the heat, then stir in the whey. Whey added while boiling goes lumpy; add a splash of water if it gets thick.', 'Slice the banana on top.', 'Boil the eggs 7 minutes for soft or 9 for hard, or fry them in a non-stick pan.'],
      prep: 'Weigh the oats and whey for the week into jars on Sunday.' },
    { id: 'm5', name: 'Breakfast', title: 'Egg + spinach scramble on toast', mins: 10,
      ing: [I('Eggs', 3, 'pcs', 'Dairy & eggs'), I('Egg whites', 150, 'g', 'Dairy & eggs', 'carton'), I('Spinach', 60, 'g', 'Fruit & veg', '2 handfuls'), I('Wholegrain bread', 2, 'slices', 'Grains & bread'), I('Olive oil', 5, 'ml', 'Pantry', '1 tsp'), I('Banana', 1, 'pcs', 'Fruit & veg'), I('Salt, pepper', null, '', '')],
      steps: ['Whisk the eggs and egg whites with salt and pepper.', 'Heat the oil in a non-stick pan on medium. Wilt the spinach for 1 minute.', 'Pour in the eggs and stir slowly for 2–3 minutes until just set. Take them off the heat while still a little wet.', 'Toast the bread and pile the eggs on top. Eat the banana on the side.'],
      prep: 'Egg whites keep about a week in the fridge once opened.' },
    { id: 'm6', name: 'Breakfast', title: 'Overnight protein oats', mins: 5,
      ing: [I('Rolled oats', 70, 'g', 'Grains & bread'), I('Whey protein', 30, 'g', 'Protein', '1 scoop'), I('Milk (semi-skimmed)', 250, 'ml', 'Dairy & eggs'), I('Berries', 100, 'g', 'Fruit & veg', 'frozen is fine'), I('Peanut butter', 15, 'g', 'Pantry', '1 tbsp')],
      steps: ['The night before, mix the oats, whey and milk in a jar or box until no dry powder is left.', 'Put the berries on top, close it and leave it in the fridge overnight.', 'In the morning stir, add the peanut butter and eat it cold (or microwave 90 seconds).'],
      prep: 'Make 2–3 jars at once; they keep 3 days in the fridge.' },
    { id: 'm7', name: 'Breakfast', title: 'Protein pancakes', mins: 15,
      ing: [I('Rolled oats', 60, 'g', 'Grains & bread'), I('Eggs', 2, 'pcs', 'Dairy & eggs'), I('Egg whites', 100, 'g', 'Dairy & eggs', 'carton'), I('Whey protein', 30, 'g', 'Protein', '1 scoop'), I('Banana', 1, 'pcs', 'Fruit & veg'), I('Honey', 10, 'g', 'Pantry', '1 tsp, to serve')],
      steps: ['Blend the oats into a flour (or use a stick blender in a tall cup).', 'Add the eggs, egg whites, whey and half the banana, and blend to a thick batter. Rest it 2 minutes.', 'Heat a non-stick pan on medium-low with a drop of oil wiped round with kitchen paper.', 'Pour small pancakes. Flip when bubbles appear on top, about 2 minutes, then 1 minute more.', 'Serve with the rest of the banana sliced and the honey.'],
      prep: 'Cook a double batch; they reheat in the toaster or 30 seconds in the microwave.' },
    { id: 'm8', name: 'Breakfast', title: 'Skyr muesli bowl + 2 eggs', mins: 10,
      ing: [I('Skyr', 250, 'g', 'Dairy & eggs'), I('Muesli (no added sugar)', 60, 'g', 'Grains & bread'), I('Banana', 1, 'pcs', 'Fruit & veg'), I('Eggs', 2, 'pcs', 'Dairy & eggs')],
      steps: ['Boil the eggs 9 minutes, then cool them in cold water.', 'Spoon the skyr into a bowl, add the muesli and slice the banana on top.', 'Peel the eggs and eat them on the side with a pinch of salt.'],
      prep: 'Boil 6–8 eggs on Sunday; peeled or not, they keep 5 days in the fridge.' },
    // Lunches
    { id: 'm2', name: 'Lunch', title: 'Chicken, rice + veg', mins: 25,
      ing: [I('Chicken breast', 270, 'g', 'Protein', 'raw, ≈200 g cooked'), I('Rice', 85, 'g', 'Grains & bread', 'dry, ≈250 g cooked'), I('Mixed vegetables', 150, 'g', 'Fruit & veg', 'broccoli, peppers or a frozen mix'), I('Olive oil', 10, 'ml', 'Pantry', '1 tbsp'), SPICE('Garlic powder, paprika, salt, pepper')],
      steps: ['Rinse the rice. Bring it to the boil with 170 ml water, put the lid on and cook 12 minutes on the lowest heat. Rest 5 minutes with the lid on.', 'Cut the chicken into strips and season with garlic powder, paprika, salt and pepper.', 'Heat the oil in a frying pan on medium-high. Cook the chicken 6–8 minutes, turning, until no pink is left inside.', 'Add the vegetables for the last 3–4 minutes with a splash of water.', 'Serve over the rice.'],
      prep: 'Cook 2–3 portions at once and keep them in boxes in the fridge for up to 3 days.' },
    { id: 'm9', name: 'Lunch', title: 'Beef bolognese', mins: 30,
      ing: [I('Lean beef mince (5% fat)', 230, 'g', 'Protein'), I('Pasta', 100, 'g', 'Grains & bread', 'dry'), I('Chopped tomatoes (tin)', 200, 'g', 'Pantry', 'half a tin'), I('Onion', 80, 'g', 'Fruit & veg', '1 small'), I('Mushrooms', 100, 'g', 'Fruit & veg'), I('Olive oil', 5, 'ml', 'Pantry', '1 tsp'), SPICE('Garlic, dried oregano, salt, pepper')],
      steps: ['Chop the onion and slice the mushrooms. Crush or chop 1 garlic clove.', 'Heat the oil in a pan on medium-high. Brown the mince 5 minutes, breaking it up.', 'Add the onion, mushrooms and garlic and cook 4 minutes until soft.', 'Add the tomatoes, oregano, salt and pepper. Simmer 10–15 minutes with the lid half on.', 'Meanwhile boil the pasta in salted water for the time on the pack. Drain and mix with the sauce.'],
      prep: 'Make 3–4 portions of sauce at once; it freezes well for a month.' },
    { id: 'm10', name: 'Lunch', title: 'Tuna wraps', mins: 10,
      ing: [I('Tuna (tin, drained)', 224, 'g', 'Protein', '2 tins'), I('Tortilla wraps', 2, 'pcs', 'Grains & bread'), I('Greek yogurt 0%', 60, 'g', 'Dairy & eggs'), I('Salad leaves, cucumber, tomato', 100, 'g', 'Fruit & veg'), I('Avocado', 50, 'g', 'Fruit & veg', '⅓ avocado'), I('Lemon', 0.5, 'pcs', 'Fruit & veg'), SPICE('Salt, pepper, chilli flakes')],
      steps: ['Drain the tuna well and mix it with the yogurt, a squeeze of lemon, salt, pepper and chilli.', 'Warm the wraps 20 seconds in a dry pan or the microwave so they fold without cracking.', 'Mash the avocado and spread it over the wraps.', 'Add the salad and the tuna, fold in the sides and roll up tight.'],
      prep: 'Pack the tuna mix and the salad separately and roll the wraps just before eating.' },
    { id: 'm11', name: 'Lunch', title: 'Turkey chili + rice', mins: 30,
      ing: [I('Turkey mince', 250, 'g', 'Protein'), I('Rice', 80, 'g', 'Grains & bread', 'dry'), I('Chopped tomatoes (tin)', 200, 'g', 'Pantry', 'half a tin'), I('Kidney beans (tin, drained)', 80, 'g', 'Pantry', '⅓ tin'), I('Onion', 80, 'g', 'Fruit & veg', '1 small'), I('Mixed vegetables', 100, 'g', 'Fruit & veg', 'peppers work best'), I('Olive oil', 5, 'ml', 'Pantry', '1 tsp'), SPICE('Chilli powder, cumin, paprika, salt')],
      steps: ['Start the rice as for the chicken bowl: 80 g with 160 ml water, 12 minutes on low with the lid on.', 'Chop the onion and peppers. Heat the oil in a pan on medium-high and brown the turkey 5 minutes.', 'Add the onion, peppers and 1 tsp each of chilli, cumin and paprika. Cook 3 minutes.', 'Add the tomatoes and beans. Simmer 10 minutes until thick, then salt to taste.', 'Serve over the rice.'],
      prep: 'Chili gets better on day 2. Cook a big pot and freeze portions.' },
    { id: 'm12', name: 'Lunch', title: 'Chicken stir-fry noodles', mins: 20,
      ing: [I('Chicken thighs (boneless, skinless)', 250, 'g', 'Protein'), I('Egg noodles', 80, 'g', 'Grains & bread', 'dry'), I('Mixed vegetables', 200, 'g', 'Fruit & veg', 'stir-fry mix'), I('Soy sauce', 20, 'ml', 'Pantry', '1½ tbsp'), I('Honey', 10, 'g', 'Pantry', '1 tsp'), I('Olive oil', 10, 'ml', 'Pantry', '1 tbsp'), SPICE('Garlic, ginger, chilli flakes')],
      steps: ['Cook the noodles for the time on the pack, drain and rinse with cold water.', 'Mix the soy sauce, honey, a crushed garlic clove and a little grated ginger.', 'Cut the chicken into strips. Heat the oil in a wok or large pan on high and cook it 6–7 minutes until browned and cooked through.', 'Add the vegetables and stir-fry 3 minutes.', 'Add the noodles and sauce and toss for 1 minute until hot.'],
      prep: 'Keep a bag of frozen stir-fry veg in the freezer for this one.' },
    // Snacks
    { id: 'm3', name: 'Snack', title: 'Greek yogurt bowl', mins: 2,
      ing: [I('Greek yogurt 0%', 250, 'g', 'Dairy & eggs'), I('Berries', 100, 'g', 'Fruit & veg', 'frozen is fine'), I('Almonds', 20, 'g', 'Pantry')],
      steps: ['Spoon the yogurt into a bowl.', 'Add the berries. Thaw frozen ones in the fridge overnight, or eat them half-frozen.', 'Top with the almonds.'],
      prep: 'No cooking. Works well after training or in the evening.' },
    { id: 'm13', name: 'Snack', title: 'Cottage cheese + pineapple', mins: 2,
      ing: [I('Cottage cheese', 250, 'g', 'Dairy & eggs'), I('Pineapple', 150, 'g', 'Fruit & veg', 'fresh or tinned in juice')],
      steps: ['Spoon the cottage cheese into a bowl.', 'Cut the pineapple into chunks (drain it if tinned) and put it on top.'],
      prep: 'Slow-digesting protein: a good one for the evening.' },
    { id: 'm14', name: 'Snack', title: 'Protein shake + apple', mins: 2,
      ing: [I('Whey protein', 30, 'g', 'Protein', '1 scoop'), I('Milk (semi-skimmed)', 250, 'ml', 'Dairy & eggs'), I('Apple', 1, 'pcs', 'Fruit & veg')],
      steps: ['Shake the whey with the milk in a shaker for 15 seconds.', 'Eat the apple with it.'],
      prep: 'Easy to carry: put the scoop of powder in the shaker and add the milk when you drink it.' },
    { id: 'm15', name: 'Snack', title: 'Skyr, honey + almonds', mins: 2,
      ing: [I('Skyr', 200, 'g', 'Dairy & eggs'), I('Berries', 80, 'g', 'Fruit & veg'), I('Honey', 10, 'g', 'Pantry', '1 tsp'), I('Almonds', 15, 'g', 'Pantry')],
      steps: ['Spoon the skyr into a bowl.', 'Add the berries, drizzle the honey over and top with the almonds.'],
      prep: 'No cooking.' },
    // Dinners
    { id: 'm4', name: 'Dinner', title: 'Salmon, potatoes + salad', mins: 40,
      ing: [I('Salmon fillet', 180, 'g', 'Protein', 'raw'), I('Potatoes', 300, 'g', 'Fruit & veg'), I('Salad leaves, cucumber, tomato', 100, 'g', 'Fruit & veg'), I('Olive oil', 10, 'ml', 'Pantry', '1 tbsp'), I('Lemon', 0.5, 'pcs', 'Fruit & veg'), I('Salt, pepper', null, '', '')],
      steps: ['Heat the oven to 200 °C (air fryer: 190 °C).', 'Cut the potatoes into chunks, toss with half the oil and some salt, and roast 30–35 minutes.', 'For the last 12–15 minutes, add the salmon to the tray skin-side down, seasoned with salt, pepper and a squeeze of lemon. It is done when it flakes easily.', 'Dress the salad with the rest of the oil and lemon.'],
      prep: 'Roast a big tray of potatoes twice a week; they reheat well.' },
    { id: 'm16', name: 'Dinner', title: 'Cod, sweet potato + peas', mins: 35,
      ing: [I('Cod fillet', 250, 'g', 'Protein', 'or any white fish'), I('Sweet potatoes', 350, 'g', 'Fruit & veg'), I('Frozen peas', 150, 'g', 'Fruit & veg'), I('Olive oil', 10, 'ml', 'Pantry', '1 tbsp'), I('Lemon', 0.5, 'pcs', 'Fruit & veg'), SPICE('Paprika, salt, pepper')],
      steps: ['Heat the oven to 200 °C (air fryer: 190 °C).', 'Cut the sweet potatoes into wedges, toss with half the oil, paprika and salt, and roast 25–30 minutes, turning once.', 'For the last 12 minutes, put the cod on the tray, brush it with the rest of the oil and season. It is done when it turns white and flakes.', 'Boil the peas 3 minutes and drain.', 'Squeeze the lemon over the fish.'],
      prep: 'Frozen fish works: cook it from frozen and add 5 minutes.' },
    { id: 'm17', name: 'Dinner', title: 'Chicken thigh tray bake', mins: 40,
      ing: [I('Chicken thighs (boneless, skinless)', 220, 'g', 'Protein'), I('Potatoes', 300, 'g', 'Fruit & veg'), I('Mixed vegetables', 200, 'g', 'Fruit & veg', 'peppers, courgette, red onion'), I('Olive oil', 15, 'ml', 'Pantry', '1½ tbsp'), SPICE('Dried herbs, garlic powder, salt, pepper')],
      steps: ['Heat the oven to 200 °C.', 'Cut the potatoes into small chunks and the vegetables into large pieces.', 'Toss everything with the chicken, oil, herbs, garlic powder, salt and pepper on one tray. Spread it out so it roasts instead of steaming.', 'Roast 35 minutes, turning once, until the potatoes are crisp and the chicken is cooked through.'],
      prep: 'One tray, one wash-up. Double it for tomorrow.' },
    { id: 'm18', name: 'Dinner', title: 'Prawn egg fried rice', mins: 25,
      ing: [I('Prawns', 200, 'g', 'Protein', 'raw, frozen is fine'), I('Rice', 80, 'g', 'Grains & bread', 'dry; day-old cooked rice is best'), I('Eggs', 2, 'pcs', 'Dairy & eggs'), I('Frozen peas', 100, 'g', 'Fruit & veg'), I('Soy sauce', 20, 'ml', 'Pantry', '1½ tbsp'), I('Olive oil', 10, 'ml', 'Pantry', '1 tbsp'), SPICE('Garlic, spring onion, chilli flakes')],
      steps: ['Cook the rice (or use rice cooked the day before and kept in the fridge; it fries better).', 'Heat half the oil in a wok on high. Cook the prawns 2–3 minutes until pink, then take them out.', 'Add the rest of the oil, a crushed garlic clove and the peas. Cook 2 minutes.', 'Push everything to one side, crack in the eggs and scramble them, then mix in.', 'Add the rice and soy sauce and toss 3 minutes until hot. Stir the prawns back in.'],
      prep: 'Cook extra rice at Thursday lunch and use it here.' },
    { id: 'm19', name: 'Dinner', title: 'Crispy tofu, rice + veg', mins: 30,
      ing: [I('Firm tofu', 250, 'g', 'Protein'), I('Rice', 70, 'g', 'Grains & bread', 'dry'), I('Mixed vegetables', 150, 'g', 'Fruit & veg', 'broccoli or pak choi'), I('Soy sauce', 15, 'ml', 'Pantry', '1 tbsp'), I('Olive oil', 10, 'ml', 'Pantry', '1 tbsp'), SPICE('Garlic, ginger, cornflour (optional)')],
      steps: ['Start the rice: 70 g with 140 ml water, 12 minutes on low with the lid on.', 'Press the tofu between kitchen paper for 5 minutes, then cut it into cubes. Toss in 1 tsp cornflour if you have it.', 'Heat the oil in a non-stick pan on medium-high. Fry the tofu 8–10 minutes, turning, until golden on all sides.', 'Add the vegetables, garlic and ginger for 3 minutes, then the soy sauce for the last 30 seconds.', 'Serve over the rice.'],
      prep: 'Pressing the tofu is what makes it crisp. Do not skip it.' }
  ];
  /** Different meals for each day of the week (Mon → Sun): breakfast, lunch, snack, dinner. */
  const WEEK_MENU = [
    ['m1', 'm2', 'm3', 'm4'],
    ['m5', 'm9', 'm13', 'm16'],
    ['m6', 'm10', 'm14', 'm17'],
    ['m7', 'm11', 'm15', 'm18'],
    ['m8', 'm12', 'm3', 'm19'],
    ['m7', 'm10', 'm13', 'm4'],
    ['m5', 'm11', 'm14', 'm17']
  ];
  const BLOCKS = [
    { id: 'b1', name: 'Add-on', title: 'Toast + 2 eggs', mins: 5,
      ing: [I('Wholegrain bread', 2, 'slices', 'Grains & bread'), I('Eggs', 2, 'pcs', 'Dairy & eggs')],
      steps: ['Toast the bread.', 'Scramble the eggs in a non-stick pan on medium heat, about 2 minutes, stirring.'], prep: '' },
    { id: 'b2', name: 'Add-on', title: 'Banana oat shake', mins: 3,
      ing: [I('Milk (semi-skimmed)', 300, 'ml', 'Dairy & eggs'), I('Banana', 1, 'pcs', 'Fruit & veg'), I('Rolled oats', 20, 'g', 'Grains & bread')],
      steps: ['Put everything in a blender and blend for 30 seconds.'], prep: '' },
    { id: 'b3', name: 'Add-on', title: 'Peanut butter rice cakes', mins: 2,
      ing: [I('Rice cakes', 3, 'pcs', 'Grains & bread'), I('Peanut butter', 30, 'g', 'Pantry', '2 tbsp')],
      steps: ['Spread the peanut butter over the rice cakes.'], prep: '' }
  ];
  /** kcal and protein of a recipe from its ingredients. */
  function nutrition(m) {
    let kcal = 0, p = 0;
    for (const it of m.ing) {
      const n = NUTR[it.name];
      if (!n || it.qty == null) continue;
      const f = it.unit === 'g' || it.unit === 'ml' ? it.qty / 100 : it.qty;
      kcal += n[0] * f; p += n[1] * f;
    }
    return { kcal: Math.round(kcal / 5) * 5, p: Math.round(p) };
  }
  for (const m of RECIPES.concat(BLOCKS)) Object.assign(m, nutrition(m));
  const MEALS = RECIPES; // kept as an export name
  const AISLES = ['Protein', 'Dairy & eggs', 'Fruit & veg', 'Grains & bread', 'Pantry'];
  const KITCHEN = [
    { name: 'Kitchen scale', why: 'The most important tool. Weigh your food for the first few weeks until you can judge portions by eye.' },
    { name: 'Pot with a lid', why: 'Rice, oats and boiled eggs.' },
    { name: 'Non-stick frying pan', why: 'Chicken, vegetables and scrambled eggs.' },
    { name: 'Oven tray or air fryer', why: 'Roast potatoes and salmon.' },
    { name: 'Food boxes (4–6)', why: 'Cook lunch for 3 days at once.' },
    { name: 'Tablespoon', why: '1 tbsp of oil ≈ 10 ml. Oil is easy to overpour and adds up fast.' },
    { name: 'Blender', why: 'Only for the banana oat shake (lean gain).', phase: 'gain' }
  ];
  const SWAPS = [
    ['270 g raw chicken breast', '270 g turkey, lean beef (5% fat) or white fish; or 300 g firm tofu'],
    ['180 g salmon', '200 g chicken thigh, or 4 eggs + 100 g egg whites'],
    ['85 g dry rice', '300 g potatoes, 70 g dry pasta or noodles, or 2 wraps'],
    ['80 g oats', '3 slices wholegrain bread, or 80 g muesli without added sugar'],
    ['250 g Greek yogurt 0%', '250 g skyr or cottage cheese, or 1 whey scoop + 200 ml milk'],
    ['10 ml olive oil', '15 g butter, 50 g avocado or 15 g nuts']
  ];

  const round5 = (n) => Math.round(n / 5) * 5;
  const round50 = (n) => Math.round(n / 50) * 50;
  function bmr(profile, kg) {
    return 10 * kg + 6.25 * profile.height - 5 * profile.age + (profile.sex === 'female' ? -161 : 5);
  }
  function weightAvg(state, from, to) {
    const vals = Object.keys(state.weights || {}).filter((k) => k >= from && k <= to).map((k) => state.weights[k]);
    return vals.length ? { avg: vals.reduce((a, b) => a + b, 0) / vals.length, n: vals.length } : null;
  }
  /** Weekly averages and rates of change (kg / week) from the weigh-ins. */
  function weightTrend(state, today) {
    const keys = Object.keys(state.weights || {}).filter((k) => k <= today).sort();
    const w0 = weightAvg(state, addDays(today, -6), today);
    const w1 = weightAvg(state, addDays(today, -13), addDays(today, -7));
    const w2 = weightAvg(state, addDays(today, -20), addDays(today, -14));
    const ok = (w) => w && w.n >= 3;
    const latest = keys.length ? { date: keys[keys.length - 1], kg: state.weights[keys[keys.length - 1]] } : null;
    return {
      latest,
      current: w0 ? round(w0.avg, 1) : latest ? latest.kg : null,
      rate1: ok(w0) && ok(w1) ? round(w0.avg - w1.avg, 2) : null,
      rate2: ok(w1) && ok(w2) ? round(w1.avg - w2.avg, 2) : null,
      entries: keys.map((k) => ({ date: k, kg: state.weights[k] }))
    };
  }
  function currentWeight(state, today) {
    const t = weightTrend(state, today);
    return t.current || state.settings.bodyweight;
  }
  /** Calorie and macro targets for today, from profile, weight, phase and manual adjustments. */
  function dietTargets(state, today) {
    const s = state.settings;
    const kg = currentWeight(state, today);
    const maint = round50(bmr(s.profile, kg) * ACTIVITY);
    const ph = PHASES[s.plan.phase] ? s.plan.phase : 'cut';
    const base = ph === 'gain' ? maint * 1.13 : maint + (ph === 'cut' ? -400 : -100);
    const run = hunterKcal(state, today, kg);
    const kcal = round50(base + (s.plan.kcalAdjust || 0) + run);
    const protein = round5(2.2 * kg);
    const fat = round5((kcal * 0.27) / 9);
    const carbs = Math.max(0, round5((kcal - protein * 4 - fat * 9) / 4));
    const blocks = Math.min(BLOCKS.length, PHASES[ph].blocks + Math.round(run / 300));
    return { kg, maint, kcal, protein, fat, carbs, phase: ph, blocks, run, lo: kcal - 150, hi: kcal + 150 };
  }
  /** Weekday index Mon = 0 … Sun = 6. */
  function weekdayIndex(date) {
    return (parseKey(date).getDay() + 6) % 7;
  }
  /** Menu for a weekday index or a date key: the 4 recipes of that day. */
  function dayMenu(day) {
    const i = typeof day === 'number' ? day : weekdayIndex(day);
    return WEEK_MENU[((i % 7) + 7) % 7].map(foodItem);
  }
  /** Meals of the plan for a phase on a date or weekday (4 meals + add-on blocks). Default: Monday. */
  function planMeals(phase, day, blocks) {
    const n = blocks == null ? (PHASES[phase] || PHASES.cut).blocks : blocks;
    return dayMenu(day == null ? 0 : day).concat(BLOCKS.slice(0, n));
  }
  function foodItem(id) {
    return RECIPES.concat(BLOCKS).find((m) => m.id === id) || null;
  }
  function foodTotals(state, date) {
    const f = (state.food || {})[date] || { done: [], extra: [] };
    let kcal = 0, p = 0;
    for (const id of f.done) { const m = foodItem(id); if (m) { kcal += m.kcal; p += m.p; } }
    for (const e of f.extra) { kcal += num(e.kcal); p += num(e.p); }
    return { kcal: Math.round(kcal), p: Math.round(p), done: f.done, extra: f.extra, target: f.target || null };
  }
  function foodEntry(state, date, target) {
    const f = state.food[date] || (state.food[date] = { done: [], extra: [] });
    if (target) f.target = { kcal: target.kcal, p: target.protein };
    return f;
  }
  function cleanFood(state, date) {
    const f = state.food[date];
    if (f && !f.done.length && !f.extra.length) delete state.food[date];
  }
  /** Tick or untick a planned meal. target = dietTargets(...) at the time, frozen for that day's quests. */
  function toggleFood(state, date, id, target) {
    if (!foodItem(id)) return state;
    const f = foodEntry(state, date, target);
    const i = f.done.indexOf(id);
    if (i >= 0) f.done.splice(i, 1); else f.done.push(id);
    cleanFood(state, date);
    return state;
  }
  function addFood(state, date, item, target) {
    const kcal = Math.min(5000, Math.round(num(item.kcal)));
    const p = Math.min(500, Math.round(num(item.p)));
    if (!kcal && !p) return state;
    foodEntry(state, date, target).extra.push({ id: uid('f'), name: str(item.name, 60) || 'Food', kcal, p });
    return state;
  }
  function removeFood(state, date, id) {
    const f = state.food[date];
    if (f) { f.extra = f.extra.filter((e) => e.id !== id); cleanFood(state, date); }
    return state;
  }
  function setWeight(state, date, kg) {
    kg = num(kg);
    if (!isValidKey(date)) return state;
    if (kg >= 20 && kg <= 400) {
      state.weights[date] = round(kg, 1);
      const keys = Object.keys(state.weights).sort();
      if (keys[keys.length - 1] === date) state.settings.bodyweight = round(kg, 1);
    } else delete state.weights[date];
    return state;
  }

  /** Weekly calorie adjustment from the weight trend; null when no change is needed or data is too thin. */
  function adjustAdvice(state, today) {
    const p = state.settings.plan;
    if (p.adjustedAt && daysBetween(p.adjustedAt, today) < 7) return null;
    const t = weightTrend(state, today);
    const r1 = t.rate1, r2 = t.rate2;
    if (r1 == null) return null;
    const both = (f) => r2 != null && f(r1) && f(r2);
    const fmt = (r) => (r > 0 ? '+' : '') + r.toFixed(1) + ' kg';
    if (p.phase === 'cut') {
      if (r1 < -0.9) return { delta: 150, text: 'You lost ' + fmt(r1) + ' last week, faster than 0.9 kg. Eat 150 kcal more to protect your muscle.' };
      if (both((r) => r > -0.4)) return { delta: -150, text: 'Under 0.4 kg lost for 2 weeks (' + fmt(r2) + ', ' + fmt(r1) + '). Eat 150 kcal less: half the rice at one meal.' };
    } else if (p.phase === 'recomp') {
      if (both((r) => r > 0.25)) return { delta: -150, text: 'Your weight is creeping up (' + fmt(r2) + ', ' + fmt(r1) + '). Eat 150 kcal less.' };
      if (both((r) => r < -0.4)) return { delta: 150, text: 'You are losing weight on a recomp (' + fmt(r2) + ', ' + fmt(r1) + '). Eat 150 kcal more.' };
    } else {
      if (r1 > 0.4) return { delta: -300, text: 'You gained ' + fmt(r1) + ' last week, faster than 0.4 kg. Drop one add-on block (−300 kcal).' };
      if (both((r) => r < 0.1)) return { delta: 300, text: 'No gain for 2 weeks (' + fmt(r2) + ', ' + fmt(r1) + '). Add one add-on block (+300 kcal).' };
    }
    return null;
  }

  /** Progress-photo checkpoint every 28 days from the plan start. */
  function checkpoint(state, today) {
    const start = state.settings.plan.start;
    if (!start || start > today) return { week: 1, day: 0, next: 28, due: false };
    const d = daysBetween(start, today);
    return { week: Math.floor(d / 7) + 1, day: d, next: 28 - (d % 28), due: d > 0 && d % 28 === 0 };
  }

  /** Aggregated shopping list for the weekly menu (Mon → Sun) in a phase, grouped by aisle. */
  function shoppingList(phase, blocks) {
    const map = {};
    const spices = new Set();
    for (let d = 0; d < 7; d++) {
      for (const m of planMeals(phase, d, blocks)) {
        for (const it of m.ing) {
          if (!it.aisle) continue;
          if (it.qty == null) { it.name.split(/,\s*/).forEach((w) => spices.add(w.replace(/\s*\(optional\)/, '').toLowerCase())); continue; }
          const key = it.name + '|' + it.unit;
          const e = map[key] || (map[key] = { key, name: it.name, unit: it.unit, aisle: it.aisle, qty: 0, asNeeded: it.qty == null });
          if (it.qty != null) e.qty += it.qty;
        }
      }
    }
    if (spices.size) {
      const list = [...spices].filter((w) => w !== 'salt' && w !== 'pepper').sort();
      map.spices = { key: 'spices', name: 'Salt, pepper + herbs & spices', unit: '', aisle: 'Pantry', qty: 0, asNeeded: true, note: list.join(', ') };
    }
    const fmt = (e) => {
      if (e.asNeeded) return 'as needed';
      if (e.unit === 'g') return e.qty >= 1000 ? round(Math.ceil(e.qty / 100) / 10, 1) + ' kg' : Math.ceil(e.qty / 10) * 10 + ' g';
      if (e.unit === 'ml') return e.qty >= 1000 ? round(Math.ceil(e.qty / 100) / 10, 1) + ' L' : Math.ceil(e.qty / 10) * 10 + ' ml';
      return Math.ceil(e.qty) + ' ' + e.unit;
    };
    return AISLES.map((a) => ({
      aisle: a,
      items: Object.values(map).filter((e) => e.aisle === a).map((e) => Object.assign(e, { text: fmt(e) }))
    })).filter((g) => g.items.length);
  }

  /* ---------- Hunter's Daily Quest (inspired by the daily quest in Solo Leveling) ----------
   * The story's quest is 100 push-ups, 100 sit-ups, 100 squats and a 10 km run every day.
   * Here it ramps up over 10 weeks to that full quest, with Sunday off for recovery.
   */
  // One-Punch Man style daily routine: reps ramp 15 → 100 over 10 weeks. The cardio (jump rope by default)
  // ramps 6 → 30 min (km = run-km equivalent, 6 min rope each). Not the story's 60 min / 10 km: daily rope
  // that long is a shin-splint risk; jump rope coaches start beginners at 5–10 min and build slowly.
  const HUNTER_LEVELS = [
    { reps: 15, km: 1 }, { reps: 20, km: 1.5 }, { reps: 30, km: 2 }, { reps: 40, km: 2.5 }, { reps: 50, km: 3 },
    { reps: 60, km: 3.5 }, { reps: 70, km: 4 }, { reps: 80, km: 4.5 }, { reps: 90, km: 5 }, { reps: 100, km: 5 }
  ];
  const HUNTER_FIELDS = ['push', 'sit', 'squat', 'km'];
  function cleanHunter(h) {
    return {
      push: Math.min(1000, Math.max(0, Math.round(num(h && h.push)))),
      sit: Math.min(1000, Math.max(0, Math.round(num(h && h.sit)))),
      squat: Math.min(1000, Math.max(0, Math.round(num(h && h.squat)))),
      km: Math.min(60, Math.max(0, round(num(h && h.km), 2)))
    };
  }
  /** Today's quest target: week of the quest, reps for each exercise and km to run; rest on Sundays. */
  function hunterTarget(state, date) {
    const h = state.settings.hunter || {};
    if (!h.start || date < h.start) return null;
    const week = Math.floor(daysBetween(h.start, date) / 7) + 1;
    const lv = HUNTER_LEVELS[Math.min(week, HUNTER_LEVELS.length) - 1];
    const rest = planDayKey(date, state) === 'rest';
    return { week, level: Math.min(week, HUNTER_LEVELS.length), full: week >= HUNTER_LEVELS.length, rest,
      push: rest ? 0 : lv.reps, sit: rest ? 0 : lv.reps, squat: rest ? 0 : lv.reps, km: rest ? 0 : lv.km };
  }
  /** Progress on a date. counts = it is a quest day (or something was logged). */
  function hunterStatus(state, date) {
    const t = hunterTarget(state, date);
    const done = cleanHunter((state.hunter || {})[date]);
    const logged = !!(state.hunter && state.hunter[date]);
    const on = !!(state.settings.hunter && state.settings.hunter.on);
    const counts = !!t && !t.rest && (on || logged);
    const complete = counts && HUNTER_FIELDS.every((f) => done[f] >= t[f]);
    const pct = counts ? HUNTER_FIELDS.reduce((a, f) => a + Math.min(1, done[f] / t[f]), 0) / 4 : 0;
    return { target: t, done, counts, complete, pct };
  }
  function hunterAdd(state, date, field, delta) {
    if (!HUNTER_FIELDS.includes(field) || !isValidKey(date)) return state;
    if (!state.hunter) state.hunter = {};
    const o = cleanHunter(state.hunter[date]);
    const d = Number(delta) || 0; // may be negative (undo)
    o[field] = field === 'km' ? round(Math.max(0, o.km + d), 2) : Math.max(0, o[field] + Math.round(d));
    const c = cleanHunter(o);
    if (c.push || c.sit || c.squat || c.km) state.hunter[date] = c; else delete state.hunter[date];
    return state;
  }
  /**
   * Ways to do the quest's run when you can't run. Each one is logged as "run km": the amount that
   * burns about the same as 1 km of easy running (~6 min at ~10 MET ≈ 60 MET-minutes).
   * MET values from the Compendium of Physical Activities (2024): indoor bike 8.8, rowing machine 7.3,
   * moderate swim ~8, jump rope 8.3–11.8. Elliptical has no Compendium value; ~8 MET is an estimate.
   * per = how much of the activity counts as 1 run km; steps = button sizes in its own unit.
   */
  const HUNTER_CARDIO = [
    { id: 'run', label: 'Run', unit: 'km', per: 1, steps: [-0.5, 0.5, 1], impact: 'high' },
    { id: 'walk', label: 'Walk', unit: 'km', per: 2, steps: [-1, 1, 2], impact: 'low' },
    { id: 'bike', label: 'Bike', unit: 'min', per: 7, steps: [-5, 10, 20], impact: 'low' },
    { id: 'swim', label: 'Swim', unit: 'min', per: 8, steps: [-5, 10, 20], impact: 'none' },
    { id: 'row', label: 'Row', unit: 'min', per: 8, steps: [-5, 10, 20], impact: 'low' },
    { id: 'elliptical', label: 'Elliptical', unit: 'min', per: 8, steps: [-5, 10, 20], impact: 'low' },
    { id: 'rope', label: 'Jump rope', unit: 'min', per: 6, steps: [-2, 3, 5], impact: 'high' }
  ];
  function hunterCardio(id) { return HUNTER_CARDIO.find((c) => c.id === id) || HUNTER_CARDIO[0]; }
  /** Run-km equivalent of an amount of an activity (km for run/walk, minutes for the rest). */
  function cardioToKm(id, amount) { return round((Number(amount) || 0) / hunterCardio(id).per, 2); }
  /** How much of an activity is still needed for a number of run km. */
  function kmToCardio(id, km) { const c = hunterCardio(id); const v = Math.max(0, km) * c.per; return c.unit === 'km' ? round(v, 1) : Math.ceil(round(v, 1)); }
  function setHunterCardio(state, id) {
    const h = state.settings.hunter || (state.settings.hunter = { on: false, start: null, cardio: 'rope' });
    h.cardio = hunterCardio(id).id;
    return state;
  }
  /** Turn the quest on (week 1 starts today) or off. Logged days stay. */
  function setHunter(state, on, date) {
    const h = state.settings.hunter || (state.settings.hunter = { on: false, start: null });
    h.on = !!on;
    if (on && (!h.start || !isValidKey(h.start))) h.start = date;
    return state;
  }
  /** Extra kcal the quest run burns on a date (≈ 0.9 kcal per kg per km), added back to the food target. */
  function hunterKcal(state, date, kg) {
    const h = state.settings.hunter;
    const t = h && h.on ? hunterTarget(state, date) : null;
    return t && !t.rest ? round50(t.km * kg * 0.9) : 0;
  }

  /** Daily quests for a date: 4 automatic ones from the plan (+ the Hunter quest when on) + the editable manual ones. */
  function dailyStatus(state, date, days) {
    const q = state.qlog[date];
    const manualDone = q ? q.done.length : 0;
    const manualTotal = q ? Math.max(q.total, manualDone) : state.settings.quests.length;
    const d = days[date];
    const training = !!d && d.parts.size > 0;
    const active = training || (!!d && d.rest);
    const key = planDayKey(date, state);
    const f = foodTotals(state, date);
    const auto = {
      mission: TRAIN_KEYS.includes(key) ? training : active,
      protein: !!f.target && f.p >= f.target.p,
      kcal: !!f.target && Math.abs(f.kcal - f.target.kcal) <= 150,
      weigh: !!(state.weights && state.weights[date])
    };
    const hq = hunterStatus(state, date);
    if (hq.counts) auto.hunter = hq.complete;
    const autoTotal = Object.keys(auto).length;
    const autoDone = Object.values(auto).filter(Boolean).length;
    const doneCount = manualDone + autoDone;
    const all = doneCount > 0 && manualDone >= manualTotal && autoDone === autoTotal;
    const xp = doneCount * XP.dailyQuest + (all ? XP.dailyAll : 0) + (auto.hunter ? XP.hunter : 0);
    return { auto, autoDone, autoTotal, manualDone, manualTotal, doneCount, all, xp };
  }

  return {
    STORAGE_KEY, DRAFT_KEY, PARTS, PART_LABEL, XP, RANKS, TITLES, DEFAULT_QUESTS, LIBRARY,
    dateKey, parseKey, isValidKey, addDays, daysBetween, weekStart, num, round, escapeHtml, uid, exKey,
    xpAt, levelInfo, rankFor, titleFor, e1rm, isCardio, validSets, exerciseSummary, sessionSummary, sessionXP,
    defaultSettings, emptyState, normalizeState, normalizeSession, allExercises, findExercise,
    toggleQuick, toggleDailyQuest, sessionFromDraft, sortedSessions, lastPerformance,
    weeklyQuests, dailyStatus, analyze, daysSince, nextUp, finishReport, fmtNum, fmtSet,
    PLAN, PLAN_WEEK, TRAIN_KEYS, REST_DAYS, MODE_NOTE, PHASES, MEALS, RECIPES, WEEK_MENU, NUTR, BLOCKS, KITCHEN, SWAPS, ACTIVITY,
    targetText, planDayKey, planIndex, startWeek, planDay, prescribe, planDraft, switchDraftMode, swapExercise, swapTarget, HOME_SWAP, bmr, weightTrend, currentWeight, dietTargets,
    restSeconds, HUNTER_LEVELS, HUNTER_CARDIO, hunterCardio, cardioToKm, kmToCardio, setHunterCardio, hunterTarget, hunterStatus, hunterAdd, setHunter, hunterKcal, planMeals, dayMenu, weekdayIndex, foodItem, foodTotals, toggleFood, addFood, removeFood, setWeight, adjustAdvice, checkpoint, shoppingList
  };
});
