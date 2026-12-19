# The System gym tracker

Mobile-first installable PWA: a gym log styled like a hunter's "System" status window.
Plain HTML/CSS/JS. **No build step, no dependencies.** Serve the folder statically (GitHub Pages).

## Files
- `index.html` – shell: top bar, `<main>`, bottom tab bar, sheet/modal/toast containers, iOS meta tags.
- `styles.css` – single dark, minimal theme. Recolor the whole app with `--accent` (and `--accent-soft`, heatmap rgba values).
- `core.js` – **pure logic only** (no DOM, no storage). UMD: `window.Core` in the browser, `require()` in Node.
- `app.js` – UI: rendering, event delegation, localStorage. Depends on `core.js`.
- `sw.js` – offline cache (stale-while-revalidate, everything precached at install). **Bump `VERSION` whenever any cached file changes.**
- `fonts/` – bundled Barlow 400/500/600 and Chakra Petch 500/600/700 (latin woff2, SIL OFL; licenses alongside). No external requests: keep it that way so the app works fully offline. A new weight needs a file, an `@font-face` in styles.css and an entry in `sw.js` FILES.
- `manifest.webmanifest`, `icons/` (192, 512, 180 apple-touch).
- `tests/core.test.js` – Node tests for core.js.

## Commands
- Test: `node --test tests/core.test.js`
- Local run: `python3 -m http.server 8000` then open http://localhost:8000

## Data (localStorage key `system.gym.v1`)
`{ version, sessions: {id: session}, qlog: {"YYYY-MM-DD": {done: [questId], total}}, settings: {name, bodyweight, quests, customExercises} }`
- One-tap logs: session id `quick-<date>`, `{quick: true, parts: [...], rest: bool}`.
- Full sessions: `{id, date, name, exercises: [{id, name, part, bw?, sets: [{kg, reps}] | [{min, km}]}], createdAt}`.
- Log draft lives separately in `system.gym.draft.v1`.
- XP, levels, PRs, streaks, quests and attributes are **derived** by `Core.analyze()`, never stored, so undo/delete always stays consistent.

## Rules
- XP: `xpAt(n) = 100*(n-1) + 15*(n-1)*(n-2)`; session = 40 + 8/set + min(150, vol/100) + min(60, cardio min) + 25/PR; quick part +25; daily quest +15 (+25 all); weekly quest +60 (+100 all three).
- PR = higher Epley e1RM than any *earlier* session of that exercise (first-ever is not a PR). Bodyweight exercises use bodyweight + added kg.
- Ranks: E 1, D 10, C 20, B 35, A 50, S 75, National 100. Rest days keep the streak; penalty zone is flavor only.
- Escape all user text with `Core.escapeHtml` before putting it in HTML.
- Never re-render while an input is focused: typing updates the draft and only the sticky bar / list container.
- Tap targets ≥ 44px, `aria-pressed` on toggles, respect `prefers-reduced-motion` and safe-area insets.
- Keep logic in core.js and cover it with tests.
