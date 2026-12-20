/* The System — little exercise pictures: stick figures drawn as inline SVG (no image files, works offline).
 * Pics.svg(exercise) returns markup for an 80×60 picture. Classes: pb = body, pp = equipment (accent), pf = furniture/floor.
 */
(function (root) {
  'use strict';
  const L = (pts, cls) => '<polyline class="' + (cls || 'pb') + '" points="' + pts.join(' ').replace(/(\d+) (\d+)/g, '$1,$2') + '"/>';
  const H = (x, y) => '<circle class="ph" cx="' + x + '" cy="' + y + '" r="4.6"/>';
  const C = (x, y, r, cls) => '<circle class="' + (cls || 'pp') + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
  const R = (x, y, w, h, cls) => '<rect class="' + (cls || 'pf') + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="1.5"/>';
  const FLOOR = L([4, 57, 76, 57], 'pf');
  const bar = (x1, x2, y) => L([x1, y, x2, y], 'pp') + R(x1 - 1, y - 6, 4, 12, 'ppf') + R(x2 - 3, y - 6, 4, 12, 'ppf');
  const db = (x, y, vertical) => vertical
    ? L([x, y - 5, x, y + 5], 'pp') + R(x - 3, y - 7, 6, 3, 'ppf') + R(x - 3, y + 4, 6, 3, 'ppf')
    : L([x - 5, y, x + 5, y], 'pp') + R(x - 7, y - 3, 3, 6, 'ppf') + R(x + 4, y - 3, 3, 6, 'ppf');
  const stand = L([40, 33, 35, 56]) + L([40, 33, 45, 56]) + L([40, 16, 40, 33]) + H(40, 10);

  const P = {
    'press-lie': R(12, 37, 44, 4) + L([16, 41, 16, 56], 'pf') + L([52, 41, 52, 56], 'pf') + H(14, 32) + L([19, 34, 46, 34]) + L([46, 34, 57, 38, 60, 56]) + L([22, 34, 23, 24, 23, 14]) + bar(9, 37, 14),
    'press-incline': L([14, 24, 46, 42], 'pf') + L([40, 39, 40, 56], 'pf') + H(17, 18) + L([21, 23, 42, 36]) + L([42, 36, 54, 38, 56, 56]) + L([24, 25, 27, 15, 28, 7]) + db(28, 6),
    'pushup': FLOOR + H(61, 30) + L([56, 33, 14, 54]) + L([55, 34, 55, 44, 55, 56]),
    'pike': FLOOR + L([58, 56, 50, 40]) + L([50, 40, 38, 20]) + L([38, 20, 20, 56]) + H(55, 45),
    'dip': L([28, 31, 62, 31], 'pf') + L([58, 31, 58, 56], 'pf') + H(44, 10) + L([44, 16, 44, 36]) + L([44, 36, 49, 46, 40, 52]) + L([44, 18, 35, 25, 44, 31]),
    'hinge': FLOOR + H(57, 19) + L([32, 30, 52, 22]) + L([32, 30, 36, 43, 34, 56]) + L([51, 23, 50, 33, 49, 42]) + C(49, 46, 9) + C(49, 46, 2, 'ppf'),
    'sl-hinge': FLOOR + H(63, 26) + L([36, 30, 58, 28]) + L([36, 30, 37, 43, 36, 56]) + L([36, 30, 14, 26]) + L([56, 29, 56, 40]) + db(56, 43, true),
    'pullup': L([18, 5, 62, 5], 'pf') + H(40, 13) + L([40, 19, 31, 13, 31, 5]) + L([40, 19, 49, 13, 49, 5]) + L([40, 18, 40, 36]) + L([40, 36, 37, 47, 40, 57]) + L([40, 36, 43, 47, 40, 57]),
    'row-bent': FLOOR + H(57, 21) + L([30, 30, 52, 24]) + L([30, 30, 34, 43, 32, 56]) + L([50, 25, 42, 31, 49, 38]) + C(49, 45, 8) + C(49, 45, 2, 'ppf'),
    'row-seat': FLOOR + R(22, 45, 16, 4) + L([66, 18, 66, 57], 'pf') + H(36, 18) + L([30, 45, 34, 24]) + L([30, 45, 46, 43, 60, 47]) + L([34, 26, 24, 31, 37, 33]) + L([37, 33, 66, 33], 'pp'),
    'row-inv': L([22, 16, 66, 16], 'pf') + L([62, 16, 62, 57], 'pf') + FLOOR + H(51, 28) + L([46, 30, 10, 54]) + L([46, 30, 44, 23, 44, 16]),
    'press-oh': H(40, 11) + L([40, 17, 40, 33]) + L([40, 33, 35, 56]) + L([40, 33, 45, 56]) + L([40, 18, 30, 12, 30, 4]) + L([40, 18, 50, 12, 50, 4]) + bar(21, 59, 4),
    'raise-side': stand + L([40, 18, 29, 19, 18, 20]) + L([40, 18, 51, 19, 62, 20]) + db(16, 20, true) + db(64, 20, true),
    'face-pull': L([68, 4, 68, 57], 'pf') + H(38, 10) + L([36, 16, 36, 33]) + L([36, 33, 31, 56]) + L([36, 33, 41, 56]) + L([36, 18, 29, 13, 45, 12]) + L([45, 12, 68, 12], 'pp'),
    'curl': H(39, 10) + L([38, 16, 38, 33]) + L([38, 33, 34, 56]) + L([38, 33, 43, 56]) + L([38, 18, 38, 31, 48, 23]) + db(49, 21, true),
    'pushdown': L([64, 4, 64, 57], 'pf') + H(39, 10) + L([38, 16, 38, 33]) + L([38, 33, 34, 56]) + L([38, 33, 43, 56]) + L([38, 18, 40, 30, 48, 38]) + L([48, 38, 64, 6], 'pp'),
    'oh-ext': H(44, 15) + L([42, 21, 41, 36]) + L([41, 36, 37, 56]) + L([41, 36, 46, 56]) + L([42, 22, 36, 6, 26, 14]) + db(24, 15, true),
    'squat': FLOOR + L([20, 21, 54, 13], 'pp') + C(22, 20, 7) + C(22, 20, 1.8, 'ppf') + H(48, 9) + L([30, 37, 42, 16]) + L([30, 37, 47, 41, 43, 56]) + L([42, 18, 45, 25, 50, 14]),
    'lunge': FLOOR + H(40, 10) + L([40, 16, 40, 33]) + L([40, 33, 52, 40, 52, 56]) + L([40, 33, 31, 52, 19, 56]) + L([40, 18, 41, 30]) + db(41, 33, true),
    'bridge': FLOOR + R(6, 32, 13, 4) + L([10, 36, 10, 57], 'pf') + H(11, 28) + L([17, 33, 40, 30]) + L([40, 30, 52, 32, 55, 56]) + C(40, 23, 6) + C(40, 23, 1.6, 'ppf'),
    'calf': FLOOR + R(31, 50, 18, 7) + H(40, 6) + L([40, 12, 40, 29]) + L([40, 29, 39, 44, 42, 50]) + L([40, 29, 41, 44, 44, 50]) + L([40, 14, 40, 26]) + L([62, 44, 62, 24], 'pp') + L([56, 30, 62, 23, 68, 30], 'pp'),
    'nordic': FLOOR + R(8, 52, 10, 5, 'ppf') + L([12, 54, 30, 56]) + L([30, 56, 42, 38]) + L([42, 38, 56, 22]) + H(60, 18) + L([55, 24, 62, 32, 66, 40]),
    'leg-ext': R(22, 38, 18, 5) + L([24, 43, 24, 57], 'pf') + L([22, 38, 20, 14], 'pf') + H(29, 12) + L([29, 18, 30, 38]) + L([30, 38, 46, 38, 62, 32]) + C(63, 33, 3.5) + L([29, 21, 37, 30, 42, 33]),
    'roll': FLOOR + H(58, 31) + L([22, 56, 36, 41]) + L([36, 41, 54, 35]) + L([54, 36, 61, 45, 66, 50]) + C(67, 51, 5),
    'hang-raise': L([28, 4, 52, 4], 'pf') + H(45, 14) + L([40, 4, 40, 17]) + L([40, 17, 40, 34]) + L([40, 34, 62, 33]),
    'lying-raise': FLOOR + H(12, 51) + L([17, 54, 38, 54]) + L([38, 54, 52, 29]) + L([19, 55, 32, 56]),
    'crunch': FLOOR + L([62, 4, 62, 14], 'pf') + L([40, 56, 40, 38]) + L([40, 56, 26, 56]) + L([40, 38, 52, 30, 57, 38]) + H(58, 43) + L([56, 37, 62, 14], 'pp'),
    'twist': FLOOR + H(49, 24) + L([36, 52, 46, 30]) + L([36, 52, 52, 44, 62, 50]) + L([45, 32, 56, 38]) + db(58, 39, true),
    'run': H(43, 10) + L([41, 16, 38, 33]) + L([38, 33, 50, 40, 48, 53]) + L([38, 33, 30, 44, 20, 42]) + L([40, 19, 48, 25, 54, 20]) + L([40, 19, 32, 24, 28, 31]) + L([8, 20, 18, 20], 'pp') + L([4, 28, 16, 28], 'pp') + L([8, 36, 18, 36], 'pp'),
    'bike': C(20, 45, 10) + C(60, 45, 10) + L([20, 45, 36, 30, 56, 30, 60, 45], 'pf') + L([36, 30, 40, 45], 'pf') + H(56, 12) + L([36, 26, 52, 16]) + L([52, 17, 58, 28]) + L([36, 26, 46, 34, 40, 45]),
    'swim': '<path class="pp" d="M4 40 q6 -5 12 0 t12 0 t12 0 t12 0 t12 0 t12 0"/>' + H(57, 29) + L([20, 32, 52, 30]) + L([50, 30, 70, 24]) + L([20, 32, 8, 29]) + L([20, 32, 9, 36])
  };

  const BY_ID = {
    bench: 'press-lie', 'db-bench': 'press-lie', 'close-grip': 'press-lie', 'cable-fly': 'press-lie', 'skull-crusher': 'press-lie',
    'incline-db': 'press-incline', 'push-up': 'pushup', 'decline-push-up': 'pushup', 'doorframe-row': 'row-inv', 'bottle-lateral-raise': 'raise-side', 'diamond-push-up': 'pushup', 'close-grip-push-up': 'pushup',
    'pike-push-up': 'pike', 'elevated-pike': 'pike', dips: 'dip', 'chair-dips': 'dip',
    deadlift: 'hinge', rdl: 'hinge', 'sl-rdl': 'sl-hinge',
    'pull-up': 'pullup', 'chin-up': 'pullup', 'lat-pulldown': 'pullup',
    'bb-row': 'row-bent', 'db-row': 'row-bent', 'seated-row': 'row-seat', 'row-erg': 'row-seat', 'table-row': 'row-inv',
    ohp: 'press-oh', 'db-shoulder': 'press-oh',
    'lateral-raise': 'raise-side', 'reverse-fly': 'raise-side', 'yt-raise': 'raise-side', 'band-pull-apart': 'raise-side',
    'face-pull': 'face-pull', 'band-face-pull': 'face-pull',
    'bb-curl': 'curl', 'db-curl': 'curl', 'hammer-curl': 'curl', 'incline-db-curl': 'curl', 'backpack-curl': 'curl', 'backpack-hammer': 'curl', 'band-curl': 'curl',
    pushdown: 'pushdown', 'oh-tri-ext': 'oh-ext', 'band-oh-ext': 'oh-ext',
    squat: 'squat', 'front-squat': 'squat', 'leg-press': 'squat', 'backpack-squat': 'squat',
    lunge: 'lunge', 'reverse-lunge': 'lunge', bulgarian: 'lunge', 'step-up': 'lunge',
    'hip-thrust': 'bridge', 'couch-hip-thrust': 'bridge', 'sl-glute-bridge': 'bridge',
    'calf-raise': 'calf', 'sl-calf-raise': 'calf', 'leg-curl': 'nordic', nordic: 'nordic', 'leg-ext': 'leg-ext',
    'ab-wheel': 'roll', 'hanging-leg-raise': 'hang-raise', 'lying-leg-raise': 'lying-raise', 'dead-bug': 'lying-raise',
    'cable-crunch': 'crunch', 'russian-twist': 'twist',
    run: 'run', 'incline-walk': 'run', stairs: 'run', 'jump-rope': 'run', cycle: 'bike', swim: 'swim'
  };
  const BY_PART = { chest: 'pushup', back: 'row-bent', shoulders: 'press-oh', arms: 'curl', legs: 'squat', core: 'lying-raise', cardio: 'run' };
  // custom exercises: guess from the name
  const WORDS = [
    [/incline/i, 'press-incline'], [/bench|chest press|fly/i, 'press-lie'], [/push-?up/i, 'pushup'], [/dip/i, 'dip'],
    [/deadlift|rdl|hinge|good morning/i, 'hinge'], [/pull-?up|chin|pulldown/i, 'pullup'], [/row/i, 'row-bent'],
    [/shoulder press|overhead|ohp|military/i, 'press-oh'], [/raise/i, 'raise-side'], [/face pull/i, 'face-pull'],
    [/curl/i, 'curl'], [/tricep|pushdown|extension/i, 'pushdown'], [/squat|leg press/i, 'squat'], [/lunge|split|step/i, 'lunge'],
    [/thrust|bridge|glute/i, 'bridge'], [/calf/i, 'calf'], [/plank|crunch|sit-?up/i, 'crunch'],
    [/run|walk|stair|jog|sprint/i, 'run'], [/bike|cycl|spin/i, 'bike'], [/swim/i, 'swim']
  ];

  function pick(ex) {
    if (!ex) return 'pushup';
    if (BY_ID[ex.id]) return BY_ID[ex.id];
    const w = WORDS.find((x) => x[0].test(ex.name || ''));
    return w ? w[1] : BY_PART[ex.part] || 'pushup';
  }
  function svg(ex, cls) {
    return '<svg class="pic ' + (cls || '') + '" viewBox="0 0 80 60" aria-hidden="true" focusable="false">' + P[pick(ex)] + '</svg>';
  }

  root.Pics = { svg, pick, names: Object.keys(P), BY_ID };
  if (typeof module !== 'undefined') module.exports = root.Pics;
})(typeof window !== 'undefined' ? window : globalThis);
