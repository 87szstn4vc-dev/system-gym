// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');

const strength = (id, name, part, sets, extra) => Object.assign({ id, name, part, sets }, extra || {});
function session(id, date, exercises, createdAt) {
  return { id, date, name: '', exercises, createdAt: createdAt || C.parseKey(date).getTime() };
}

test('xpAt follows the spec formula', () => {
  assert.equal(C.xpAt(1), 0);
  assert.equal(C.xpAt(2), 100);
  assert.equal(C.xpAt(3), 230);
  assert.equal(C.xpAt(10), 900 + 15 * 9 * 8);
});

test('levelInfo maps XP to levels at the thresholds', () => {
  assert.equal(C.levelInfo(0).level, 1);
  assert.equal(C.levelInfo(99).level, 1);
  assert.equal(C.levelInfo(100).level, 2);
  assert.equal(C.levelInfo(229).level, 2);
  assert.equal(C.levelInfo(230).level, 3);
  const li = C.levelInfo(150);
  assert.equal(li.into, 50);
  assert.equal(li.need, 130);
});

test('ranks and titles by level', () => {
  assert.equal(C.rankFor(1).rank, 'E');
  assert.equal(C.rankFor(9).rank, 'E');
  assert.equal(C.rankFor(10).rank, 'D');
  assert.equal(C.rankFor(20).rank, 'C');
  assert.equal(C.rankFor(35).rank, 'B');
  assert.equal(C.rankFor(50).rank, 'A');
  assert.equal(C.rankFor(75).rank, 'S');
  assert.equal(C.rankFor(100).rank, 'National');
  assert.equal(typeof C.titleFor(1), 'string');
  assert.notEqual(C.titleFor(1), C.titleFor(50));
});

test('Epley estimated 1RM', () => {
  assert.equal(C.e1rm(100, 1), 100);
  assert.equal(C.e1rm(100, 0), 0);
  assert.ok(Math.abs(C.e1rm(100, 10) - 133.333) < 0.01);
});

test('date helpers', () => {
  assert.equal(C.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(C.daysBetween('2026-03-01', '2026-03-31'), 30); // crosses DST in many zones
  assert.equal(C.weekStart('2026-12-19'), '2026-12-14'); // Saturday -> Monday
  assert.equal(C.weekStart('2026-12-14'), '2026-12-14');
  assert.equal(C.weekStart('2026-12-20'), '2026-12-14'); // Sunday belongs to the same week
  assert.ok(C.isValidKey('2026-02-28'));
  assert.ok(!C.isValidKey('2026-02-30'));
});

test('escapeHtml escapes all specials', () => {
  assert.equal(C.escapeHtml('<b a="1">\'&'), '&lt;b a=&quot;1&quot;&gt;&#39;&amp;');
});

test('one-tap logging toggles parts, rest is exclusive, empty logs are removed', () => {
  const s = C.emptyState();
  C.toggleQuick(s, '2026-12-19', 'legs');
  C.toggleQuick(s, '2026-12-19', 'chest');
  assert.deepEqual(s.sessions['quick-2026-12-19'].parts, ['chest', 'legs']);
  let a = C.analyze(s, '2026-12-19');
  assert.equal(a.xp.training, 50);
  C.toggleQuick(s, '2026-12-19', 'legs');
  assert.equal(C.analyze(s, '2026-12-19').xp.training, 25);
  C.toggleQuick(s, '2026-12-19', 'rest');
  assert.equal(s.sessions['quick-2026-12-19'].rest, true);
  assert.deepEqual(s.sessions['quick-2026-12-19'].parts, []);
  C.toggleQuick(s, '2026-12-19', 'rest');
  assert.equal(s.sessions['quick-2026-12-19'], undefined);
});

test('session XP formula with caps', () => {
  const sum = { sets: 5, volume: 20000, cardioMin: 90, parts: ['legs'] };
  const xp = C.sessionXP(sum, 2);
  // 40 + 5*8 + min(150, 200) + min(60, 90) + 2*25
  assert.equal(xp.total, 40 + 40 + 150 + 60 + 50);
  const small = C.sessionXP({ sets: 3, volume: 1550, cardioMin: 0 }, 0);
  assert.equal(small.total, 40 + 24 + 15);
});

test('PRs only beat an earlier session, bodyweight counts for bw exercises', () => {
  const s = C.emptyState();
  s.settings.bodyweight = 80;
  s.sessions.a = session('a', '2026-12-01', [strength('bench', 'Bench', 'chest', [{ kg: 100, reps: 5 }])]);
  s.sessions.b = session('b', '2026-12-03', [strength('bench', 'Bench', 'chest', [{ kg: 100, reps: 5 }])]);
  s.sessions.c = session('c', '2026-12-05', [strength('bench', 'Bench', 'chest', [{ kg: 102.5, reps: 5 }]),
    strength('pull-up', 'Pull-up', 'back', [{ kg: 0, reps: 10 }], { bw: true })]);
  const a = C.analyze(s, '2026-12-05');
  assert.equal(a.sessions.a.prs.length, 0, 'first ever is not a PR');
  assert.equal(a.sessions.b.prs.length, 0, 'tie is not a PR');
  assert.equal(a.sessions.c.prs.length, 1);
  assert.equal(a.sessions.c.prs[0].key, 'bench');
  assert.equal(a.sessions.c.summary.volume, 102.5 * 5 + 80 * 10);
  assert.ok(Math.abs(a.best['pull-up'] - 80 * (1 + 10 / 30)) < 1e-9);
  assert.equal(a.exHistory.bench.points.length, 3);
  assert.equal(a.exHistory.bench.points[2].pr, true);
});

test('streak: rest days keep it, a gap loses it (penalty zone)', () => {
  const s = C.emptyState();
  C.toggleQuick(s, '2026-12-15', 'legs');
  C.toggleQuick(s, '2026-12-16', 'rest');
  C.toggleQuick(s, '2026-12-17', 'chest');
  let a = C.analyze(s, '2026-12-18');
  assert.equal(a.streak.current, 3, 'yesterday still counts before today is logged');
  assert.equal(a.streak.lost, false);
  a = C.analyze(s, '2026-12-19');
  assert.equal(a.streak.current, 0);
  assert.equal(a.streak.lost, true);
  assert.equal(a.streak.longest, 3);
  C.toggleQuick(s, '2026-12-19', 'back');
  a = C.analyze(s, '2026-12-19');
  assert.equal(a.streak.current, 1);
  assert.equal(a.streak.lost, false);
});

test('weekly quests: train 4 days, weigh in 5 days, 1 record; 60 each + 100 for all', () => {
  const s = C.emptyState();
  s.sessions.a = session('a', '2026-12-07', [strength('squat', 'Squat', 'legs', [{ kg: 100, reps: 5 }])]);
  s.sessions.b = session('b', '2026-12-14', [strength('squat', 'Squat', 'legs', [{ kg: 110, reps: 5 }])]);
  ['2026-12-15', '2026-12-17', '2026-12-18'].forEach((d) => C.toggleQuick(s, d, 'chest'));
  ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'].forEach((d, i) => C.setWeight(s, d, 85 - i * 0.1));
  const a = C.analyze(s, '2026-12-19');
  const w = a.weeks['2026-12-14'].quests;
  assert.equal(w.allDone, true);
  assert.equal(w.xp, 60 * 3 + 100);
  assert.equal(a.thisWeek.start, '2026-12-14');
  assert.equal(a.weeks['2026-12-07'].quests.doneCount, 0);
  assert.equal(s.settings.bodyweight, 84.6, 'latest weigh-in becomes bodyweight');
});

test('daily quests: manual + automatic, +15 each, +25 when all cleared', () => {
  const s = C.emptyState();
  const d = '2026-12-21'; // Monday = Upper A training day
  s.settings.quests.forEach((q) => C.toggleDailyQuest(s, d, q.id));
  let a = C.analyze(s, d);
  assert.equal(a.xp.daily, 3 * 15);
  assert.equal(a.todayQuests.auto.mission, false);
  C.setWeight(s, d, 85);
  C.toggleQuick(s, d, 'chest');
  const t = C.dietTargets(s, d);
  // eat exactly the targets via a manual entry
  C.addFood(s, d, { name: 'All day', kcal: t.kcal, p: t.protein }, t);
  a = C.analyze(s, d);
  assert.deepEqual(a.todayQuests.auto, { mission: true, protein: true, kcal: true, weigh: true });
  assert.equal(a.xp.daily, 7 * 15 + 25);
  // the food target is frozen for that day even if the plan changes later
  s.settings.plan.phase = 'gain';
  assert.equal(C.analyze(s, d).todayQuests.auto.kcal, true);
  s.settings.quests.forEach((q) => C.toggleDailyQuest(s, d, q.id));
  assert.equal(s.qlog[d], undefined);
});

test('recovery days: mission is cleared by logging rest', () => {
  const s = C.emptyState();
  const wed = '2026-12-23';
  assert.equal(C.planDay(s, wed).key, 'walk');
  C.toggleQuick(s, wed, 'rest');
  assert.equal(C.analyze(s, wed).todayQuests.auto.mission, true);
  const mon = '2026-12-21';
  C.toggleQuick(s, mon, 'rest');
  assert.equal(C.analyze(s, mon).todayQuests.auto.mission, false, 'rest does not clear a training mission');
});

test('sessionFromDraft drops empty sets and exercises', () => {
  const ses = C.sessionFromDraft({
    date: '2026-12-19', name: 'Push',
    exercises: [
      { id: 'bench', name: 'Bench', part: 'chest', sets: [{ kg: 60, reps: 8 }, { kg: '', reps: '' }] },
      { id: 'ohp', name: 'OHP', part: 'shoulders', sets: [{ kg: 40, reps: 0 }] },
      { id: 'run', name: 'Run', part: 'cardio', sets: [{ min: 20, km: 4 }] }
    ]
  }, 1);
  assert.equal(ses.exercises.length, 2);
  assert.equal(ses.exercises[0].sets.length, 1);
  assert.equal(C.sessionFromDraft({ date: '2026-12-19', exercises: [] }), null);
});

test('finishReport detects level up, PRs and weekly completions', () => {
  const s = C.emptyState();
  s.sessions.a = session('a', '2026-12-14', [strength('bench', 'Bench', 'chest', [{ kg: 60, reps: 5 }])]);
  C.toggleQuick(s, '2026-12-15', 'legs');
  const before = C.analyze(s, '2026-12-16');
  const ses = session('b', '2026-12-16', [strength('bench', 'Bench', 'chest', [{ kg: 80, reps: 5 }, { kg: 80, reps: 5 }])], 99);
  s.sessions.b = ses;
  const after = C.analyze(s, '2026-12-16');
  const r = C.finishReport(before, after, ses);
  assert.equal(r.prs.length, 1);
  assert.ok(r.weekly.some((q) => q.id === 'w-pr'));
  assert.equal(r.dailyXP, 15, 'mission cleared on a recovery day by training');
  assert.equal(r.gained, after.xp.total - before.xp.total);
  assert.equal(r.levelUp, r.levelAfter > r.levelBefore);
});

test('nextUp picks never-trained, then the longest rested part', () => {
  const s = C.emptyState();
  C.PARTS.forEach((p, i) => C.toggleQuick(s, C.addDays('2026-12-19', -(i + 1)), p));
  let a = C.analyze(s, '2026-12-19');
  assert.equal(C.nextUp(a).part, 'cardio');
  assert.equal(C.nextUp(a).days, 7);
  C.toggleQuick(s, '2026-12-19', 'cardio');
  a = C.analyze(s, '2026-12-19');
  assert.equal(C.nextUp(a).part, 'core');
  assert.equal(C.daysSince(a, 'cardio'), 0);
});

test('lastPerformance finds the latest earlier entry', () => {
  const s = C.emptyState();
  s.sessions.a = session('a', '2026-12-01', [strength('bench', 'Bench', 'chest', [{ kg: 60, reps: 5 }])]);
  s.sessions.b = session('b', '2026-12-08', [strength('bench', 'Bench', 'chest', [{ kg: 65, reps: 5 }])]);
  assert.equal(C.lastPerformance(s, 'bench').sets[0].kg, 65);
  assert.equal(C.lastPerformance(s, 'bench', '2026-12-05').sets[0].kg, 60);
  assert.equal(C.lastPerformance(s, 'squat'), null);
});

test('normalizeState validates backups and survives a JSON round trip', () => {
  assert.throws(() => C.normalizeState(null));
  assert.throws(() => C.normalizeState([]));
  assert.throws(() => C.normalizeState({ foo: 1 }));
  const s = C.emptyState();
  s.settings.name = 'Jin';
  C.toggleQuick(s, '2026-12-19', 'arms');
  s.sessions.x = session('x', '2026-12-18', [strength('bench', 'Bench', 'chest', [{ kg: 50, reps: 10 }])]);
  C.toggleDailyQuest(s, '2026-12-19', 'q-sleep');
  const back = C.normalizeState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(C.analyze(back, '2026-12-19').xp, C.analyze(s, '2026-12-19').xp);
  assert.equal(back.settings.name, 'Jin');
  const dirty = C.normalizeState({ sessions: { bad: { date: 'nope' }, y: { date: '2026-12-01', exercises: [{ name: '<x>', part: 'zzz', sets: [{ kg: -5, reps: 'a' }] }] } } });
  assert.equal(Object.keys(dirty.sessions).length, 1);
  assert.equal(dirty.sessions.y.exercises[0].part, 'chest');
  assert.equal(dirty.sessions.y.exercises[0].sets[0].kg, 0);
});

test('attributes grow with training', () => {
  const s = C.emptyState();
  const base = C.analyze(s, '2026-12-19').attrs;
  assert.deepEqual(base, { STR: 10, END: 10, AGI: 10, VIT: 10, INT: 10, SEN: 10 });
  s.sessions.a = session('a', '2026-12-18', [
    strength('squat', 'Squat', 'legs', [{ kg: 140, reps: 1 }]),
    strength('run', 'Run', 'cardio', [{ min: 25, km: 5 }])
  ]);
  const at = C.analyze(s, '2026-12-19').attrs;
  assert.ok(at.STR > 10 && at.AGI > 10 && at.END > 10 && at.VIT > 10);
});

test('diet targets follow Mifflin-St Jeor × 1.55 and the phase', () => {
  const s = C.emptyState();
  s.settings.profile = { height: 180, age: 30, sex: 'male', done: true };
  s.settings.bodyweight = 80;
  // BMR = 800 + 1125 - 150 + 5 = 1780; × 1.55 = 2759 -> 2750
  let t = C.dietTargets(s, '2026-12-19');
  assert.equal(t.maint, 2750);
  assert.equal(t.kcal, 2350);
  assert.equal(t.protein, 175);
  assert.equal(t.protein * 4 + t.fat * 9 + t.carbs * 4 <= t.kcal + 20, true);
  s.settings.plan.phase = 'recomp';
  assert.equal(C.dietTargets(s, '2026-12-19').kcal, 2650);
  s.settings.plan.phase = 'gain';
  assert.equal(C.dietTargets(s, '2026-12-19').kcal, 3100);
  assert.equal(C.dietTargets(s, '2026-12-19').blocks, 3);
  s.settings.plan.kcalAdjust = -150;
  assert.equal(C.dietTargets(s, '2026-12-19').kcal, 2950);
  s.settings.profile.sex = 'female';
  assert.equal(C.dietTargets(s, '2026-12-19').maint, 2500); // (1780-166)*1.55 = 2501.7
});

test('weight trend and weekly calorie advice', () => {
  const s = C.emptyState();
  const today = '2026-12-21';
  // three weeks: 86.0 -> 85.9 -> 85.8 averages (losing 0.1 kg/week on a cut)
  for (let i = 0; i < 21; i++) C.setWeight(s, C.addDays(today, -i), 85.8 + Math.floor(i / 7) * 0.1);
  const tr = C.weightTrend(s, today);
  assert.equal(tr.rate1, -0.1);
  assert.equal(tr.rate2, -0.1);
  let adv = C.adjustAdvice(s, today);
  assert.equal(adv.delta, -150);
  s.settings.plan.adjustedAt = C.addDays(today, -3);
  assert.equal(C.adjustAdvice(s, today), null, 'no advice within a week of an adjustment');
  s.settings.plan.adjustedAt = null;
  s.settings.plan.phase = 'gain';
  assert.equal(C.adjustAdvice(s, today).delta, 300);
  assert.equal(C.setWeight(s, today, 'x').weights[today], undefined);
});

test('plan days, prescriptions and progression', () => {
  const s = C.emptyState();
  assert.equal(C.planDayKey('2026-12-21'), 'ua');
  assert.equal(C.planDayKey('2026-12-27'), 'rest');
  // 4-day Upper/Lower split: Mon upper, Tue lower, Wed walk, Thu upper, Fri lower, Sat walk, Sun rest
  assert.deepEqual(C.PLAN_WEEK, ['ua', 'la', 'walk', 'ub', 'lb', 'walk', 'rest']);
  assert.equal(C.PLAN_WEEK.filter((k) => C.TRAIN_KEYS.includes(k)).length, 4);
  assert.equal(C.planDay(s, '2026-12-26').training, false); // Saturday: walk + recover
  for (const mode of ['gym', 'home']) assert.deepEqual(Object.keys(C.PLAN[mode]), ['ua', 'la', 'ub', 'lb']);
  assert.equal(C.targetText({ sets: 3, lo: 10, hi: 10, side: 'leg' }), '3 × 10 / leg');
  assert.equal(C.targetText({ sets: 2, lo: 'max', hi: 'max', side: '' }), '2 × max');
  let d = C.planDraft(s, '2026-12-21', 'ua');
  assert.equal(d.planDay, 'ua');
  assert.equal(d.exercises[0].id, 'bench');
  assert.equal(d.exercises[0].sets.length, 4);
  assert.deepEqual(d.exercises[0].sets[0], { kg: '', reps: '6' }); // first time: reps pre-filled
  // last bench: 4 × 8 at 60 kg -> top of 6–8 hit -> +2.5 kg, reps back to 6
  s.sessions.x = session('x', '2026-12-14', [strength('bench', 'Barbell Bench Press', 'chest', [1, 2, 3, 4].map(() => ({ kg: 60, reps: 8 })))]);
  d = C.planDraft(s, '2026-12-21', 'ua');
  assert.deepEqual(d.exercises[0].sets[0], { kg: '62.5', reps: '6' });
  assert.match(d.exercises[0].hint, /\+2\.5 kg/);
  const ses = C.sessionFromDraft(d, 5);
  assert.equal(ses.planDay, 'ua');
  s.settings.plan.mode = 'home';
  d = C.planDraft(s, '2026-12-21', 'ua');
  assert.equal(d.exercises[0].id, 'push-up');
  for (const mode of ['gym', 'home']) for (const k of Object.keys(C.PLAN[mode]))
    for (const t of C.PLAN[mode][k].ex) assert.ok(C.findExercise(s, t.id), mode + ' ' + k + ' ' + t.id + ' in library');
});

test('food log, shopping list and checkpoint', () => {
  const s = C.emptyState();
  const d = '2026-12-19';
  const t = C.dietTargets(s, d);
  C.toggleFood(s, d, 'm1', t);
  C.toggleFood(s, d, 'm2', t);
  C.addFood(s, d, { name: '<script>', kcal: 100, p: 5 }, t);
  let f = C.foodTotals(s, d);
  assert.equal(f.kcal, C.foodItem('m1').kcal + C.foodItem('m2').kcal + 100);
  assert.equal(f.p, C.foodItem('m1').p + C.foodItem('m2').p + 5);
  assert.equal(f.target.kcal, t.kcal);
  C.toggleFood(s, d, 'm1', t);
  C.toggleFood(s, d, 'm2', t);
  C.removeFood(s, d, f.extra[0].id);
  assert.equal(s.food[d], undefined);
  const cut = C.shoppingList('cut');
  const item = (list, name) => list.flatMap((g) => g.items).find((i) => i.name === name);
  assert.equal(item(cut, 'Eggs').text, '16 pcs');
  assert.equal(item(cut, 'Chicken breast').text, '270 g');
  assert.equal(item(cut, 'Wholegrain bread').text, '4 slices');
  assert.equal(item(cut, 'Salt, pepper + herbs & spices').text, 'as needed');
  assert.equal(cut.flatMap((g) => g.items).filter((i) => i.asNeeded).length, 1);
  const gain = C.shoppingList('gain');
  assert.equal(item(gain, 'Eggs').text, '30 pcs');
  assert.equal(item(gain, 'Banana').text, '13 pcs');
  assert.equal(C.planMeals('recomp').length, 5);
  assert.equal(C.planMeals('cut', '2026-12-21')[0].id, 'm1'); // Monday
  assert.equal(C.planMeals('cut', '2026-12-22')[0].id, 'm5'); // Tuesday
  s.settings.plan.start = '2026-11-21';
  const cp = C.checkpoint(s, d);
  assert.equal(cp.due, true);
  assert.equal(cp.week, 5);
  assert.equal(C.checkpoint(s, '2026-12-20').next, 27);
});

test('backups keep plan, profile, food and weights; old quests migrate', () => {
  const s = C.emptyState();
  s.settings.profile = { height: 190, age: 25, sex: 'male', done: true };
  s.settings.plan = { mode: 'home', phase: 'gain', start: '2026-12-01', kcalAdjust: 150, adjustedAt: '2026-12-10' };
  C.setWeight(s, '2026-12-19', 84.4);
  C.toggleFood(s, '2026-12-19', 'm3', C.dietTargets(s, '2026-12-19'));
  const back = C.normalizeState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.settings.profile, s.settings.profile);
  assert.deepEqual(back.settings.plan, s.settings.plan);
  assert.equal(back.weights['2026-12-19'], 84.4);
  assert.deepEqual(back.food['2026-12-19'].done, ['m3']);
  const old = C.normalizeState({ settings: { quests: [{ id: 'q-warmup', label: 'Warm-up' }, { id: 'q-protein', label: 'Hit protein target' }] } });
  assert.deepEqual(old.settings.quests.map((q) => q.id), ['q-warmup']);
  assert.equal(old.settings.profile.done, false);
});

test('weekly menu: different every day, balanced, all ingredients known', () => {
  const totals = [];
  const seen = new Set();
  for (let d = 0; d < 7; d++) {
    const menu = C.dayMenu(d);
    assert.deepEqual(menu.map((m) => m.name), ['Breakfast', 'Lunch', 'Snack', 'Dinner']);
    const sig = menu.map((m) => m.id).join();
    assert.ok(!seen.has(sig), 'day ' + d + ' repeats another day');
    seen.add(sig);
    if (d) assert.notEqual(menu[1].id, C.dayMenu(d - 1)[1].id, 'lunch repeats on consecutive days');
    totals.push({ kcal: menu.reduce((n, m) => n + m.kcal, 0), p: menu.reduce((n, m) => n + m.p, 0) });
  }
  const avg = totals.reduce((n, t) => n + t.kcal, 0) / 7;
  for (const t of totals) {
    assert.ok(Math.abs(t.kcal - avg) <= 100, 'day within 100 kcal of the weekly average: ' + t.kcal);
    assert.ok(t.p >= 190, 'protein ' + t.p);
  }
  for (const m of C.RECIPES.concat(C.BLOCKS)) {
    assert.ok(m.kcal > 0 && m.p > 0 && m.steps.length, m.id);
    for (const i of m.ing) if (i.qty != null) assert.ok(C.NUTR[i.name], m.id + ': no nutrition for ' + i.name);
  }
  assert.equal(new Set(C.RECIPES.map((m) => m.id)).size, C.RECIPES.length);
  assert.deepEqual([...new Set(C.WEEK_MENU.flat())].sort(), C.RECIPES.map((m) => m.id).sort());
});

test('rest timer length follows the rep target', () => {
  assert.equal(C.restSeconds({ part: 'chest', target: { sets: 4, lo: 6, hi: 8 } }), 150);
  assert.equal(C.restSeconds({ part: 'arms', target: { sets: 3, lo: 10, hi: 12 } }), 90);
  assert.equal(C.restSeconds({ part: 'shoulders', target: { sets: 4, lo: 15, hi: 20 } }), 60);
  assert.equal(C.restSeconds({ part: 'chest', target: { sets: 2, lo: 'max', hi: 'max' } }), 90);
  assert.equal(C.restSeconds({ part: 'back' }), 90);
  assert.equal(C.restSeconds({ part: 'cardio' }), 0);
  const d = C.planDraft(C.emptyState(), '2026-12-21', 'ua');
  assert.equal(C.restSeconds(d.exercises[0]), 150); // bench 4 × 6–8
});

test('every exercise has a picture', () => {
  const Pics = require('../pics.js');
  for (const e of C.LIBRARY) {
    assert.ok(Pics.BY_ID[e.id], 'no picture mapped for ' + e.id);
    assert.ok(Pics.names.includes(Pics.pick(e)), e.id);
    assert.match(Pics.svg(e), /^<svg class="pic[^>]*viewBox="0 0 80 60"/);
  }
  assert.equal(Pics.pick({ id: 'cx1', name: 'Cable lateral raise', part: 'shoulders' }), 'raise-side');
  assert.equal(Pics.pick({ id: 'cx2', name: 'Mystery move', part: 'legs' }), 'squat');
});

test('home version: the same workout slot by slot, without equipment', () => {
  const s = C.emptyState();
  const noKit = /band|cable|machine|barbell|dumbbell/i;
  for (const k of C.TRAIN_KEYS) {
    const g = C.PLAN.gym[k].ex, h = C.PLAN.home[k].ex;
    assert.equal(h.length, g.length, k);
    h.forEach((t, i) => {
      assert.equal(t.sets, g[i].sets, k + ' slot ' + i);
      assert.equal(t.swapFor, g[i].id);
      const def = C.findExercise(s, t.id);
      assert.ok(def, t.id + ' in library');
      assert.ok(!noKit.test(def.name), def.name + ' needs equipment');
    });
  }
  // switching a draft keeps ticked exercises, swaps the rest by slot, and back again
  let d = C.planDraft(s, '2026-12-21', 'ua');
  assert.equal(d.mode, 'gym');
  d.exercises[0].sets[0].done = true;
  d = C.switchDraftMode(s, d, 'home');
  assert.equal(d.mode, 'home');
  assert.equal(d.exercises[0].id, 'bench'); // ticked: stays
  assert.equal(d.exercises[1].id, 'table-row');
  assert.equal(d.exercises[1].swapFor, 'Barbell Row');
  assert.equal(d.exercises[2].id, 'decline-push-up');
  d = C.switchDraftMode(s, d, 'gym');
  assert.equal(d.exercises[1].id, 'bb-row');
  assert.equal(d.exercises[1].swapFor, undefined);
});

test('swap one exercise or a whole custom workout between gym and home', () => {
  const s = C.emptyState();
  const bench = { k: 'a', id: 'bench', name: 'Barbell Bench Press', part: 'chest', sets: [{ kg: '60', reps: '8' }, { kg: '60', reps: '8' }, { kg: '60', reps: '8' }] };
  assert.equal(C.swapTarget(bench), 'home');
  const home = C.swapExercise(s, bench, 'home', '2026-12-21');
  assert.equal(home.id, 'push-up');
  assert.equal(home.sets.length, 3);
  assert.equal(home.swapFor, 'Barbell Bench Press');
  assert.equal(C.swapTarget(home), 'gym');
  assert.equal(C.swapExercise(s, home, 'gym', '2026-12-21').id, 'bench');
  assert.equal(C.swapTarget({ id: 'run', part: 'cardio' }), null);
  // a workout built by hand (no plan day) switches too, ticked exercises stay
  const draft = { date: '2026-12-21', name: '', exercises: [bench, { k: 'b', id: 'squat', name: 'Back Squat', part: 'legs', sets: [{ kg: '80', reps: '6', done: true }] }] };
  const d = C.switchDraftMode(s, draft, 'home');
  assert.equal(d.exercises[0].id, 'push-up');
  assert.equal(d.exercises[1].id, 'squat');
});

test("Hunter's Daily Quest: ramp, Sunday rest, progress, XP, calories, backup", () => {
  const s = C.emptyState();
  const mon = '2026-12-21';
  assert.equal(C.hunterTarget(s, mon), null); // off
  C.setHunter(s, true, mon);
  let t = C.hunterTarget(s, mon);
  assert.deepEqual([t.week, t.push, t.sit, t.squat, t.km], [1, 15, 15, 15, 1]); // starts at 15 reps, 6 min rope
  assert.equal(C.hunterTarget(s, '2026-12-27').rest, true); // Sunday off
  t = C.hunterTarget(s, C.addDays(mon, 7 * 9));
  assert.deepEqual([t.week, t.push, t.km, t.full], [10, 100, 5, true]); // 100 reps + 30 min rope from week 10
  assert.equal(C.hunterTarget(s, C.addDays(mon, 7 * 30)).km, 5);
  assert.equal(C.kmToCardio('rope', 5), 30);
  for (let i = 1; i < C.HUNTER_LEVELS.length; i++) assert.ok(C.HUNTER_LEVELS[i].reps >= C.HUNTER_LEVELS[i - 1].reps && C.HUNTER_LEVELS[i].km >= C.HUNTER_LEVELS[i - 1].km);
  // progress and completion
  let st = C.hunterStatus(s, mon);
  assert.equal(st.counts, true);
  assert.equal(st.complete, false);
  C.hunterAdd(s, mon, 'push', 20); C.hunterAdd(s, mon, 'sit', 20); C.hunterAdd(s, mon, 'squat', 25); C.hunterAdd(s, mon, 'km', 0.5);
  assert.equal(C.hunterStatus(s, mon).complete, false);
  C.hunterAdd(s, mon, 'km', 0.5);
  st = C.hunterStatus(s, mon);
  assert.equal(st.complete, true);
  const day = C.analyze(s, mon).todayQuests;
  assert.equal(day.autoTotal, 5);
  assert.equal(day.auto.hunter, true);
  assert.ok(day.xp >= C.XP.hunter + C.XP.dailyQuest);
  C.hunterAdd(s, mon, 'push', -500);
  assert.equal(s.hunter[mon].push, 0);
  // the run is added back to the food target
  const kg = C.dietTargets(s, mon).kg;
  assert.equal(C.dietTargets(s, mon).run, Math.round((1 * kg * 0.9) / 50) * 50);
  C.setHunter(s, false, mon);
  assert.equal(C.dietTargets(s, mon).run, 0);
  assert.equal(C.analyze(s, mon).todayQuests.autoTotal, 5); // logged day still counts after turning it off
  // backup round trip
  C.setHunter(s, true, mon);
  const back = C.normalizeState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.settings.hunter, { on: true, start: mon, cardio: 'rope' });
  assert.equal(back.hunter[mon].km, 1);
  assert.equal(C.normalizeState({ settings: {} }).settings.hunter.on, false);
});

test('Hunter quest: activities other than running count as run km', () => {
  assert.equal(C.cardioToKm('run', 1), 1);
  assert.equal(C.cardioToKm('walk', 2), 1);
  assert.equal(C.cardioToKm('bike', 70), 10);
  assert.equal(C.cardioToKm('swim', 20), 2.5);
  assert.equal(C.cardioToKm('rope', -2), -0.33);
  assert.equal(C.kmToCardio('rope', C.cardioToKm('rope', 5) + C.cardioToKm('rope', 3)), 8); // minutes add up exactly
  assert.equal(C.kmToCardio('bike', 1.5), 11); // rounds minutes up
  assert.equal(C.kmToCardio('walk', 1.5), 3);
  assert.equal(C.kmToCardio('row', -1), 0);
  assert.equal(C.hunterCardio('nope').id, 'run');
  for (const c of C.HUNTER_CARDIO) assert.ok(c.per > 0 && c.steps.length === 3 && c.steps[0] < 0);
  const s = C.emptyState();
  C.setHunterCardio(s, 'swim');
  assert.equal(s.settings.hunter.cardio, 'swim');
  assert.equal(C.normalizeState(JSON.parse(JSON.stringify(s))).settings.hunter.cardio, 'swim');
  assert.equal(C.normalizeState({ settings: { hunter: { cardio: '<x>' } } }).settings.hunter.cardio, 'rope');
});

test('Week can start on any day: day 1 = the chosen date, day 7 = rest', () => {
  const s = C.emptyState();
  assert.equal(C.planDayKey('2026-12-20', s), 'rest'); // calendar week: Sunday is rest
  C.setHunter(s, true, '2026-12-14');
  C.startWeek(s, '2026-12-20'); // a Sunday
  assert.equal(C.planIndex('2026-12-20', s), 0);
  assert.equal(C.planDayKey('2026-12-20', s), 'ua');
  assert.equal(C.planDayKey('2026-12-26', s), 'rest'); // day 7 is the Saturday
  assert.equal(C.planDayKey('2026-12-27', s), 'ua'); // next week starts Sunday again
  assert.equal(C.planDay(s, '2026-12-21').key, 'la');
  const t = C.hunterTarget(s, '2026-12-20');
  assert.deepEqual([t.week, t.rest, t.push], [1, false, 15]); // quest day, week 1
  assert.equal(C.hunterTarget(s, '2026-12-26').rest, true);
  assert.equal(C.hunterTarget(s, '2026-12-27').week, 2);
  assert.equal(s.settings.plan.start, '2026-12-20');
  assert.equal(C.normalizeState(JSON.parse(JSON.stringify(s))).settings.plan.weekStart, '2026-12-20');
});
