# The System gym tracker

Mobile-first installable PWA: a gym log styled like a hunter's "System" status window, built around one goal plan
(lean + muscular): a 4-day training plan (gym or home), a diet with phases, a weekly menu (different meals each day) with recipes and a shopping list, daily weigh-ins and quests.
Plain HTML/CSS/JS. **No build step, no dependencies.** Serve the folder statically (GitHub Pages).

## Files
- `index.html` – shell: top bar, `<main>`, bottom tab bar, sheet/modal/toast containers, iOS meta tags.
- `styles.css` – single dark, minimal theme. Recolor the whole app with `--accent` (and `--accent-soft`, heatmap rgba values).
- `pics.js` – `Pics.svg(exercise)`: little stick-figure SVG pictures (80×60, no image files). Every library exercise maps to a picture in `BY_ID` (a test checks it); custom exercises are guessed from their name, then their body part. A new library exercise needs a `BY_ID` entry.
- `core.js` – **pure logic only** (no DOM, no storage). UMD: `window.Core` in the browser, `require()` in Node.
  Holds the plan data too: `PLAN` (gym/home days: a 4-day Upper/Lower split, ua/la/ub/lb), `PLAN_WEEK` (Mon Upper A, Tue Lower A, Wed walk, Thu Upper B, Fri Lower B, Sat walk, Sun rest), `PHASES`, `RECIPES`/`BLOCKS` (recipes with ingredients + steps), `WEEK_MENU` (Mon→Sun recipe ids per slot), `NUTR` (kcal/protein per 100 g·ml or per piece), `KITCHEN`, `SWAPS`.
  Recipe kcal/protein are computed from `NUTR` at load; every ingredient with a quantity needs a `NUTR` entry (a test checks it). Keep each menu day within ~100 kcal of the weekly average and ≥190 g protein. Keep the ids of existing recipes stable (they are stored in `food[date].done`).
- `app.js` – UI: rendering, event delegation, localStorage. Depends on `core.js`.
- `sw.js` – offline cache: pages network-first, files cache-first with background refresh, everything precached at install. **Whenever any cached file changes, bump `VERSION` in sw.js and the `?v=` on the file URLs in sw.js and index.html (and the version shown in Settings, app.js).** iPhone home-screen apps hold on to old caches; versioned URLs are what make updates land. Settings → Update app clears the cache by hand.
- Fonts: the system font stack (San Francisco on iPhone). No font files and no external requests, so the app works fully offline.
- `manifest.webmanifest`, `icons/` (192, 512, 180 apple-touch).
- `tests/core.test.js` – Node tests for core.js.

## Commands
- Test: `node --test tests/core.test.js`
- Local run: `python3 -m http.server 8000` then open http://localhost:8000

## UI rules
- Apple-style: iOS dark colours, large titles, rounded cards, sentence-case headings. No typing for everyday use: numbers use `stepper()` (tap or hold − / +, see `stepDef`), choices use `seg()`, sets are ticked with ✓ and only ticked sets are saved.
- Rest timer: ticking a set starts it (`C.restSeconds`: ≤ 8 reps 150 s, ≤ 12 reps 90 s, higher 60 s, max-rep 90 s, cardio none). Stored as `draft.rest = {end, total}` so it survives closing the app; beeps (Web Audio, unlocked by the tap; sound setting in `system.gym.sound`), vibrates where supported, and holds a screen wake lock while running.
- Gym / Home: `PLAN.home` is built from `PLAN.gym` slot by slot via `HOME_SWAP` (no equipment: bodyweight, chair, table, door frame, backpack, water bottles; same sets, own rep ranges). The switch sits on the Plan tab and, pinned while scrolling, on the Quest tab; `switchDraftMode` swaps a whole workout (plan exercises by slot, others by their `HOME_SWAP` pair) and keeps exercises that already have ticked sets. Each unticked card also has a ⇄ button (`swapExercise`) to switch just that exercise.
- Hunter's Daily Quest (inspired by Solo Leveling's daily quest: 100 push-ups, 100 sit-ups, 100 squats, 10 km run): opt-in on the Plan tab, card on Today with tap counters. `HUNTER_LEVELS` ramps from 20 reps + 2 km (week 1) to the full quest at week 10; Sunday (plan `rest`) is off. Counts as a 5th automatic daily quest (+`XP.hunter` bonus when cleared); a missed day shows the Penalty Zone notice and resets the quest streak, no extra reps. The run (≈ 0.9 kcal/kg/km) is added to the calorie target and covered by extra add-on blocks. Keep the ramp and the rest day: the full routine cold is an injury risk. Don't copy the story's text or names beyond the short reference.
- Can't run: `HUNTER_CARDIO` (run, walk, bike, swim, row, elliptical, jump rope) lets the quest's run be done another way. The pick is `settings.hunter.cardio`; amounts are converted to run-km equivalents (`cardioToKm`, `per` = amount that equals 1 km of easy running, ~60 MET-min, Compendium of Physical Activities) and stored in `hunter[date].km` as before.
- The Daily Quest is the One-Punch Man style routine (100 push-ups / sit-ups / squats + cardio): reps ramp 15 → 100 over 10 weeks, cardio defaults to jump rope (`system.gym.opm` switches existing users once) and ramps 6 → 30 min (`HUNTER_LEVELS.km` = run-km equivalent, 6 min rope each). Keep the rope cap: 60 min of daily rope is a shin-splint risk. The cardio row shows the chosen activity's own unit.
- The Daily Quest is the main programme, switched on once for everyone (`system.gym.questmain`). Its window is styled like the System screens in Solo Leveling (blue glowing panel, QUEST INFO header, GOAL list with [done/goal] counters, red penalty warning), with our own wording.
- Look: one System theme everywhere (the last block in styles.css): deep navy, glowing blue frames, letter-spaced uppercase titles, framed buttons. Restyle there, not per screen.
- Week start: `settings.plan.weekStart` makes any date day 1 of the plan week (`planIndex`, `startWeek`); day 7 is rest and the quest's rest day. Setup and Settings → "Start my week today" set it, along with the plan and quest start.
- Tab bar (keep it simple): Quest (`quest`, the default: only the System-style quest window + a collapsed Quest info), Train (`log`: Gym/Home switch, today's workout, other workouts, collapsed weekly plan & rules), Food (meals, recipes, shopping, goal & calories at the bottom), Stats (status, weigh-in, charts; Quests and History are sub-views). Quests (from the level row on Today) and History (from Stats) are sub-views.

## Tabs
Quest (setup on first run, System quest window, Quest info: cardio pick, 10-week table, on/off) · Train (Gym/Home switch, today's workout, other workouts, weekly plan & rules; during a workout: pre-filled sets with steppers and ✓, rest timer) · Food (meals, weekly menu with day picker + recipes, one-tap other foods, shopping list, kitchen kit, swaps, goal & calories) · Stats (status, checkpoint, weigh-in stepper, bodyweight, skills, recent clears, attributes; Quests and History are sub-views).

## Data (localStorage key `system.gym.v1`)
`{ version, hunter: {date: {push, sit, squat, km}}, sessions: {id: session}, qlog: {"YYYY-MM-DD": {done: [questId], total}}, food: {date: {done: [mealId], extra: [{id,name,kcal,p}], target: {kcal,p}}}, weights: {date: kg}, settings: {name, bodyweight, quests, customExercises, profile: {height, age, sex, done}, plan: {mode, phase, start, weekStart, kcalAdjust, adjustedAt}, hunter: {on, start, cardio}} }`
- `food[date].target` freezes that day's calorie/protein target so later plan changes don't rewrite past quests.
- Shopping-list ticks live in `system.gym.shop.v1` (reset each Monday).
- **Never put a real person's stats in the code**: defaults are generic; users enter theirs in the app (the repo is public).
- One-tap logs: session id `quick-<date>`, `{quick: true, parts: [...], rest: bool}`.
- Full sessions: `{id, date, name, exercises: [{id, name, part, bw?, sets: [{kg, reps}] | [{min, km}]}], createdAt}`.
- Log draft lives separately in `system.gym.draft.v1`.
- XP, levels, PRs, streaks, quests and attributes are **derived** by `Core.analyze()`, never stored, so undo/delete always stays consistent.

## Rules
- XP: `xpAt(n) = 100*(n-1) + 15*(n-1)*(n-2)`; session = 40 + 8/set + min(150, vol/100) + min(60, cardio min) + 25/PR; quick part +25; daily quest +15 (+25 all); weekly quest +60 (+100 all three).
- Daily quests = 4 automatic (mission of the plan day, protein target, calories within ±150, weigh-in) + editable manual ones. Weekly: train 4 days, weigh in 5 days, 1 record.
- Diet: Mifflin-St Jeor × 1.55; cut −400, recomp −100, lean gain ×1.13 (+ manual `kcalAdjust`); protein 2.2 g/kg; fat 27% of kcal. Weekly advice from 7-day weigh-in averages (`adjustAdvice`).
- Progression: when the last session hit the top of the rep range on every set, the plan draft adds +2.5 kg (+1 kg under 20 kg) in gym mode, or suggests a harder variation at home.
- PR = higher Epley e1RM than any *earlier* session of that exercise (first-ever is not a PR). Bodyweight exercises use bodyweight + added kg.
- Ranks: E 1, D 10, C 20, B 35, A 50, S 75, National 100. Rest days keep the streak; penalty zone is flavor only.
- Escape all user text with `Core.escapeHtml` before putting it in HTML.
- Never re-render while an input is focused: typing updates the draft and only the sticky bar / list container.
- Tap targets ≥ 44px, `aria-pressed` on toggles, respect `prefers-reduced-motion` and safe-area insets.
- Keep logic in core.js and cover it with tests.
