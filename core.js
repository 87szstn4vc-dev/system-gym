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
    cardioCap: 60, perPR: 25, dailyQuest: 15, dailyAll: 25, weeklyQuest: 60, weeklyAll: 100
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

  const DEFAULT_QUESTS = [
    { id: 'q-warmup', label: 'Warm-up / mobility 10 min' },
    { id: 'q-protein', label: 'Hit protein target' },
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
    L('swim', 'Swimming', 'cardio'), L('jump-rope', 'Jump Rope', 'cardio')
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
    return { name: 'Hunter', bodyweight: 75, quests: DEFAULT_QUESTS.map((q) => ({ id: q.id, label: q.label })), customExercises: [] };
  }
  function emptyState() {
    return { version: 1, sessions: {}, qlog: {}, settings: defaultSettings() };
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
    return { id: str(ses.id || id, 60) || uid('s'), date: ses.date, name: str(ses.name, 60), exercises, createdAt };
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
    return {
      id: draft.id || uid('s'),
      date: draft.date,
      name: str(draft.name, 60),
      exercises,
      createdAt: createdAt || Date.now()
    };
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
    w = w || { days: 0, parts: 0, prs: 0 };
    const list = [
      { id: 'w-days', label: 'Train on 3 days', progress: Math.min(w.days, 3), target: 3 },
      { id: 'w-parts', label: 'Hit 5 different body parts', progress: Math.min(w.parts, 5), target: 5 },
      { id: 'w-pr', label: 'Set 1 new record', progress: Math.min(w.prs, 1), target: 1 }
    ];
    list.forEach((q) => { q.done = q.progress >= q.target; });
    const doneCount = list.filter((q) => q.done).length;
    const allDone = doneCount === list.length;
    return { list, doneCount, allDone, xp: doneCount * XP.weeklyQuest + (allDone ? XP.weeklyAll : 0) };
  }

  function dailyQuestXP(q) {
    if (!q || !q.done || !q.done.length) return 0;
    return q.done.length * XP.dailyQuest + (q.total > 0 && q.done.length >= q.total ? XP.dailyAll : 0);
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

    // daily quests
    let xpDaily = 0;
    for (const k of Object.keys(state.qlog || {})) {
      const q = state.qlog[k];
      const xp = dailyQuestXP(q);
      xpDaily += xp;
      totals.dailyDone += (q.done || []).length;
      day(k).xp += xp;
    }

    // training / active days
    const isTraining = (k) => !!days[k] && days[k].parts.size > 0;
    const isActive = (k) => !!days[k] && (days[k].parts.size > 0 || days[k].rest);
    const trainingDays = Object.keys(days).filter(isTraining).sort();
    const cardioDays = trainingDays.filter((k) => days[k].parts.has('cardio')).length;

    // weekly quests
    const weeks = {};
    const wk = (k) => weeks[k] || (weeks[k] = { start: k, days: 0, partSet: new Set(), prs: 0 });
    for (const k of trainingDays) {
      const w = wk(weekStart(k));
      w.days++;
      days[k].parts.forEach((p) => w.partSet.add(p));
    }
    for (const pr of prs) wk(weekStart(pr.date)).prs++;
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
    const thisWeek = weeks[weekStart(today)] || { start: weekStart(today), days: 0, parts: 0, prs: 0, partSet: new Set() };
    if (!thisWeek.quests) thisWeek.quests = weeklyQuests(thisWeek);

    return {
      today, days, sessions, prs, best, exHistory, partLast, weeks, thisWeek,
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
    return {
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

  return {
    STORAGE_KEY, DRAFT_KEY, PARTS, PART_LABEL, XP, RANKS, TITLES, DEFAULT_QUESTS, LIBRARY,
    dateKey, parseKey, isValidKey, addDays, daysBetween, weekStart, num, round, escapeHtml, uid, exKey,
    xpAt, levelInfo, rankFor, titleFor, e1rm, isCardio, validSets, exerciseSummary, sessionSummary, sessionXP,
    defaultSettings, emptyState, normalizeState, normalizeSession, allExercises, findExercise,
    toggleQuick, toggleDailyQuest, sessionFromDraft, sortedSessions, lastPerformance,
    weeklyQuests, dailyQuestXP, analyze, daysSince, nextUp, finishReport, fmtNum, fmtSet
  };
});
