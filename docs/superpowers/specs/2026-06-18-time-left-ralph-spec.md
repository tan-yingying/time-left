# Time Left — Ralph Implementation Spec

Companion app for Video 36. Full design: `2026-06-18-time-left-design.md` (read it first).

## Run mode
Implement as **4 sequential Ralph loops**, one per spec, in order. Ying eyeballs the running app and reviews after each loop before starting the next. This is deliberate: a wrong URL schema or module shape in an early phase must not silently calcify into later phases with no human checkpoint. Each phase must leave the codebase fully working (tests + smoke green) before the next begins.

## Hosting & build (no build step)
The app is **served from a static host (GitHub Pages)**, not opened from the filesystem. So there is **no build step, no inlining, no `dist/`**:
- Ship two files together: `index.html` + `time.mjs`.
- `index.html` loads the math as a real ES module: `<script type="module"> import { ... } from './time.mjs'; ...`.
- `time.mjs` keeps its `export` keywords (tested directly via `node --test`, loaded directly by the browser). One source of truth, no transform to keep in sync, no export-stripping regex.
- **Why this changed:** the earlier `build.mjs` + `<!--INLINE:time.mjs-->` + export-strip machinery was accidental complexity (and `file://` breaks ES-module CORS anyway). Hosting removes the need for a single-file bundle entirely.

**Stack constraint:** no framework, **no npm runtime dependencies**. Pure ESM + Node's built-in test runner (`node --test`). Playwright is the **only** dev dependency, used by `smoke.mjs` (never shipped, never imported by the app).

## Reference data (merged from design doc §4 — Ralph does NOT need to cross-reference)

### Kids hours model (§4.1) — locked calibration oracle
```js
const PHASES = [
  { from: 0,  to: 3,  hoursPerDay: 12 },
  { from: 3,  to: 6,  hoursPerDay: 8  },
  { from: 6,  to: 12, hoursPerDay: 5  },
  { from: 12, to: 18, hoursPerDay: 3  },
];
const TAIL = { visitDaysPerYear: 10, hoursPerVisitDay: 8 };
const PRESETS = {
  "stay-home":        { 0:12, 3:8, 6:5, 12:3 },
  "work-from-home":   { 0:8,  3:6, 6:5, 12:3 },
  "childcare + work": { 0:5,  3:5, 6:4, 12:3 },
};
```
`parentAgeNow` comes from Module 1; fallback **35** with an "approximate" note if skipped.

### The 93% is real — and here is exactly why (READ THIS before touching the oracle)
`pctUsed` is **not** hours-through-18 ÷ hours-through-18 (that would trivially be 100%). The denominator is **total lifetime in-person hours, which includes the post-18 visit tail**:

```
hoursThrough18 (stay-home) = 3·365·12 + 3·365·8 + 6·365·5 + 6·365·3 = 39,420
tailHours = tailYears · TAIL.visitDaysPerYear · TAIL.hoursPerVisitDay
totalLifetimeHours = hoursThrough18 + tailHours
pctUsed(age) = hoursUsed(age) / totalLifetimeHours
tailYears = max(0, parentLifeExp − parentAgeAtChildLeavesHome)
          = max(0, parentLifeExp − (parentAgeNow + (leaveAge − childAge)))
```

With a **37-year tail** (e.g. parentLifeExp 85, parent age 48 when the child turns 18): tailHours = 37·10·8 = 2,960; totalLifetimeHours = 42,380. The whole ladder then falls out within ±1:

| Age | Cumulative hours | ÷ 42,380 | Ladder |
|-----|------------------|----------|--------|
| 1   | 4,380            | 10.3%    | 10     |
| 3   | 13,140           | 31.0%    | 31     |
| 5   | 18,980           | 44.8%    | 45     |
| 7   | 23,725           | 56.0%    | 56     |
| 12  | 32,850           | 77.5%    | 78     |
| 18  | 39,420           | 93.0%    | 93     |

The ladder and the PHASES are **consistent**, not contradictory — provided the tail is in the denominator. The oracle below is therefore satisfiable by the literal PHASES; do not "fix" the model by dropping the tail.

### Calibration oracle (locked, ±2) — the test's source of truth
Canonical fixture (pin all inputs so the test is deterministic):
`{ preset: "stay-home", childAge: 0, leaveAge: 18, parentAgeNow: 30, parentLifeExp: 85 }` → parentAgeAtChildLeavesHome = 48 → **tailYears = 37**.

Assert against that fixture:
- `pctUsed` at age 18 ∈ **0.90–0.95**.
- Full milestone ladder ≈ **{1:10, 3:31, 5:45, 7:56, 12:78, 18:93}** (±2 each).
- **Preset ordering (anti-overfit guard):** at age 5, `pctUsed(stay-home) > pctUsed(work-from-home) > pctUsed(childcare + work)`. This prevents the loop from satisfying one anchor point by mangling the shared model.
- **Toggle-delta sign:** switching stay-home → childcare lowers the early-age `pctUsed` (more time still "ahead"). Assert the sign, not just the magnitude.

> The oracle is locked. If a refactor makes the model miss these numbers, fix the **model**, never the test. (Note: this is enforced socially here, but the *real* enforcement is that the numbers above are arithmetically correct for the literal PHASES — a correct implementation passes.)

### Days model (§4.2)
```js
function daysRemaining(otherAge, sharedHorizon, daysPerYear) {
  return Math.max(0, (sharedHorizon - otherAge)) * daysPerYear;
}
// partner: shared lifespan · parents/friends: their horizon
```

### Life grid (§4.3)
`weeksTotal = lifeExpectancy * 52` · `weeksLived = floor((today − birthDate)/week)` · fill first `weeksLived`. Kids weekends-at-home = `(leaveAge − childAge) × 52`.

### Visual constants (§5)
- Dot states: spent = solid muted ink · remaining = 15% opacity · **now** = one warm amber dot, slightly larger. Phase/milestone bands = low-saturation tints. Light + dark.
- Animation: module-reveal stagger-fill ~400–700ms (IntersectionObserver); input-change fill/unfill ~300–500ms stagger. `prefers-reduced-motion` → instant.
- Life grid on `<canvas>`; relationship + activity grids as SVG. Never render NaN, negatives, or 4,000 DOM nodes.
- Prefilled demo defaults: parent 37, kids 3 & 1.5, parents 68, lifeExp 85.
- Save-as-image: 1080×1350 portrait PNG via canvas `toBlob`, baked-in title + headline.
- **Editorial type is a requirement, not decoration:** a real (non-system-default) display/serif face must be loaded and applied to headlines; the warm amber accent must be present. The smoke test asserts this (see below) so the loop can't ship an unstyled default-font page.

## Locked decisions (override anything looser in the design doc)
- **Naming:** ship "Time Left" + subtitle "for the years that matter" + one warm amber accent. No naming decisions for Ralph.
- **State:** URL query string ONLY. No `localStorage`, no cookies, no IndexedDB, no network. (Overrides design §2's "optional localStorage.") A shared link is the only persistence.
- **URL schema is a locked contract (set in Spec 2, never broken after):** define a single `encodeState(model) ⇄ decodeState(query)` pair in `time.mjs` with a stable, documented key scheme (short keys; kids as an indexed/repeatable group, e.g. `k0=...&k1=...`). Specs 3–4 extend it **additively only** (new optional keys, never renamed/repurposed). A `state.test.mjs` asserts round-trip equality `decode(encode(x)) ≈ x` for representative models including multiple kids.
- **URL length guard:** `encodeState` must keep a 3-kid demo model under ~1,500 chars; if state would exceed it, drop optional/defaulted fields rather than truncate. A test asserts the demo stays under the cap and that a decode of a truncated/garbage query clamps to safe defaults (no NaN, no throw).
- **Calibration is a locked oracle (±2):** see the oracle block above. The numbers are arithmetically correct for the literal PHASES; a correct model passes them. Fix the model, never the test.

## Verification (all phases)
- `node --test` — calc-engine + state round-trip tests pass. **Hard gate.**
- `node smoke.mjs` — starts a tiny zero-dependency Node static server (built-in `http`), serves `index.html` + `time.mjs` over `http://localhost`, loads it in headless Chromium (Playwright), and asserts: **zero console errors**, the life-grid `<canvas>` exists and has non-zero pixels drawn, each module's hero headline element is present and non-empty, headline font-family is a loaded non-system-default face, and `prefers-reduced-motion` is honored. **Hard gate** — `smoke.mjs` must actually RUN and PASS. If Chromium is missing it must **fail with a clear install hint** (`npx playwright install chromium`), NOT skip. (One-time local install; Ying runs these loops attended.)
- Manual browser check (Ying eyeballs the live app at mobile + desktop) — final visual/emotional polish. This is in addition to, not instead of, the gates.

**State & privacy constraint:** all state lives in the **URL query string only**. No `localStorage`, no cookies, no IndexedDB, no network calls of any kind. A shared link fully reproduces a view. The footer privacy line states this plainly.

**Layout:** fully responsive, verified at iPhone portrait (~390px) AND desktop (~1280px). Mobile-first is the design anchor (matches the 1080×1350 share image); desktop must not break.

## Success Criteria (all phases)
- `node --test` exits 0 and `node smoke.mjs` exits 0 (smoke actually ran against a real browser).
- App loads over `http://` with zero console errors; `index.html` imports `./time.mjs` as a module; no external network calls.
- No `NaN`, negative dots, or thrown errors for any clamped or garbage input (including a malformed URL query).

---

## Spec 1: Calc engine + tests
### Requirements
- `time.mjs` exporting pure functions: `hoursAtAge`, `totalLifetimeHours` (**includes the post-18 tail**), `hoursUsed`, `pctUsed`, `daysRemaining`, `lifeWeeks({birth, lifeExp})`, `milestoneLadder(opts)`.
- `PHASES`, `TAIL`, `PRESETS` ({stay-home, work-from-home, childcare + work}) as exported constants per §4.1 above.
- Input clamping helpers: never return `NaN`, negatives, or values past life expectancy.
- `time.test.mjs` asserting the locked oracle against the canonical fixture: `pctUsed` at 18 ∈ 0.90–0.95; ladder ≈ {1:10, 3:31, 5:45, 7:56, 12:78, 18:93} (±2 each); preset ordering at age 5 (stay-home > WFH > childcare); toggle-delta sign.
- Edge-case tests: childAge ≥ leaveAge (clamped, no negative), parentAge ≥ horizon (daysRemaining = 0), age 0 and life-exp boundaries, tailYears = 0 (parent already past lifeExp at child's leave age → no negative, no divide-by-zero).
### Success Criteria
- `node --test` exits 0; calibration + edge tests green.
### Ralph Command
`/ralph-loop:ralph-loop "Read docs/superpowers/specs/2026-06-18-time-left-ralph-spec.md and implement Spec 1 (calc engine + tests). The 93% ladder is arithmetically correct for the literal PHASES once the post-18 tail is in totalLifetimeHours — implement that, do not relax the oracle." --max-iterations 50 --completion-promise "node --test exits 0"`

---

## Spec 2: Module 1 — life grid + days-left + URL schema
### Prerequisites: Spec 1 complete (time.mjs tested).
### Requirements
- `index.html`: mobile-first, single column, light/dark, **editorial type with a loaded display face + amber accent**, three module sections stubbed. Loads `./time.mjs` via `<script type="module">`. No build step.
- **Locked URL schema:** `encodeState`/`decodeState` in `time.mjs` (stable short keys, kids as indexed group). `state.test.mjs` asserts round-trip equality and the length guard. This schema is the contract Specs 3–4 extend additively.
- **Prefilled demo on first load** (no URL params): parent 37, kids 3 & 1.5, parents 68 → grids + counts render immediately. `smoke.mjs` relies on this demo.
- `smoke.mjs` added in this phase: zero-dep static server + Playwright headless, asserting the full checklist in Verification (console-clean, canvas drawn, headlines present, real font, reduced-motion). Hard gate.
- Module 1: age + life-expectancy (slider 70–100, default 85); canvas life grid (52 cols × lifeExp rows); spent/remaining/now dot states; weeks/months/years unit toggle.
- Live "≈ X days / weeks / years left" headline above the grid, reacting to inputs + unit toggle.
### Success Criteria
- `node --test` + `node smoke.mjs` pass; life grid renders correct lived/remaining counts for a known birth date; headline matches the unit; URL round-trip reproduces Module 1 state.
### Ralph Command
`/ralph-loop:ralph-loop "Read the ralph spec and implement Spec 2 (Module 1 + locked URL schema + smoke harness). Lock encodeState/decodeState as the contract for later specs." --max-iterations 30 --completion-promise "node --test exits 0, node smoke.mjs exits 0"`

---

## Spec 3: Module 2 — the people
### Prerequisites: Spec 2 complete (URL schema locked).
### Requirements
- Each track's **hero display = concrete count** (big), with **"% already spent" as a small caption** beneath. Count leads, not percentage.
- Kids track (repeatable): name optional, age (decimals/months), leave-home age (default 18), visit-days/year (default 10); presence toggle (stay-home / WFH / childcare) that swaps PRESETS and re-animates the dots AND the hero count; SVG grid; lead count = "weekends left" with milestone bands; toggle = "% in-person used" 100-dot grid.
- Parents track: their age + days/year seen → hero = `daysRemaining` ("≈ N more times you'll see them").
- Friends track: meetups/year + horizon → hero = remaining meetups.
- Partner track: shared lifespan + days/year together → hero = days remaining.
- Changing a lever (presence toggle or current age) visibly moves the hero count — this is the core interaction.
- All four tracks added to URL state **additively** (extend the locked schema; do not rename existing keys). Update `state.test.mjs` round-trip to cover multiple kids + all tracks, still under the length cap.
### Success Criteria
- Changing the kids presence toggle visibly changes the headline % (and matches the preset-ordering oracle); all tracks clamp gracefully at edge inputs; URL round-trip reproduces all four tracks; `node --test` + `node smoke.mjs` pass.
### Ralph Command
`/ralph-loop:ralph-loop "Read the ralph spec and implement Spec 3 (Module 2, four relationship tracks). Extend the locked URL schema additively only." --max-iterations 35 --completion-promise "node --test exits 0, node smoke.mjs exits 0"`

---

## Spec 4: Module 3 + share + animation polish
### Prerequisites: Spec 3 complete.
### Requirements
- Module 3 "fun facts" (sweet + cheeky): Christmases at home / summer holidays / bedtime stories / Sunday lunches with parents / Friends-rewatches (236 eps, 1/day) / pizzas; each = remaining count (big type) + emoji + **visible assumption in small text** + SVG dot strip; editable frequency inputs; all derived from age + life-exp (Module 1) and Module 2 inputs (no hard-coded numbers).
- Animation engine: stagger-fill on module reveal (IntersectionObserver) + fill/unfill on input change; `prefers-reduced-motion` → instant.
- Save-as-image: current section → 1080×1350 PNG via canvas `toBlob`, baked-in title + headline. (A `node --test` unit checks the export helper computes a 1080×1350 canvas; smoke confirms the button wires up without console error.)
- Reflection footer: milestone ladder, one reflective line, Save image + Copy link, plain privacy statement.
- Full URL round-trip: a shared link reproduces the exact view (all modules), still under the length cap.
- Accessibility: each grid has `aria-label` + text equivalent.
### Success Criteria
- All modules animate on reveal; PNG export produces a 1080×1350 blob; copied link reproduces state on reload; reduced-motion respected; `node --test` + `node smoke.mjs` pass.
### Ralph Command
`/ralph-loop:ralph-loop "Read the ralph spec and implement Spec 4 (Module 3, share, animation, a11y). Final polish; full URL round-trip under the length cap." --max-iterations 30 --completion-promise "node --test exits 0, node smoke.mjs exits 0"`
