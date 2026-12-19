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
  assert.equal(a.xp.total, 50);
  C.toggleQuick(s, '2026-12-19', 'legs');
  assert.equal(C.analyze(s, '2026-12-19').xp.total, 25);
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

test('weekly quests derive from logs and award 60 each + 100 for all', () => {
  const s = C.emptyState();
  // Week of Mon 2026-12-14
  s.sessions.a = session('a', '2026-12-07', [strength('squat', 'Squat', 'legs', [{ kg: 100, reps: 5 }])]);
  s.sessions.b = session('b', '2026-12-14', [strength('squat', 'Squat', 'legs', [{ kg: 110, reps: 5 }])]);
  C.toggleQuick(s, '2026-12-15', 'chest');
  C.toggleQuick(s, '2026-12-15', 'back');
  C.toggleQuick(s, '2026-12-16', 'arms');
  C.toggleQuick(s, '2026-12-16', 'core');
  const a = C.analyze(s, '2026-12-19');
  const w = a.weeks['2026-12-14'].quests;
  assert.equal(w.allDone, true);
  assert.equal(w.xp, 60 * 3 + 100);
  assert.equal(a.thisWeek.start, '2026-12-14');
  const lastWeek = a.weeks['2026-12-07'].quests;
  assert.equal(lastWeek.doneCount, 0);
});

test('daily quests: +15 each, +25 when all cleared', () => {
  const s = C.emptyState();
  const d = '2026-12-19';
  s.settings.quests.forEach((q, i) => { if (i < 3) C.toggleDailyQuest(s, d, q.id); });
  assert.equal(C.analyze(s, d).xp.daily, 45);
  C.toggleDailyQuest(s, d, s.settings.quests[3].id);
  assert.equal(C.analyze(s, d).xp.daily, 60 + 25);
  s.settings.quests.forEach((q) => C.toggleDailyQuest(s, d, q.id));
  assert.equal(s.qlog[d], undefined);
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
  assert.ok(r.weekly.some((q) => q.id === 'w-days'));
  assert.ok(r.weekly.some((q) => q.id === 'w-pr'));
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
