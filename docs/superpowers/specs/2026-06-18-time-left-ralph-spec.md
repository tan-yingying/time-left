# Time Left — Ralph Implementation Spec

Companion app for Video 36. Full design: `2026-06-18-time-left-design.md` (read it first).

**Stack constraint:** no framework, no npm dependencies. Pure ESM + Node's built-in test runner (`node --test`). The math lives in `time.mjs`; a `build.mjs` script inlines it into a self-contained `dist/index.html` (so the shipped file opens by double-click, while the source stays testable). Source of truth for UI is `src/index.html` with a `<!--INLINE:time.mjs-->` marker.

## Verification (all phases)
- `node --test` — calc engine tests pass
- `node build.mjs` — produces `dist/index.html` with no error, time.mjs inlined (no remaining `<!--INLINE` marker, no `import`/`export` left in output)
- `node smoke.mjs` — headless Chrome (Playwright, dev-only dependency) loads `dist/index.html` via `file://`, asserts **zero console errors**, the life-grid `<canvas>` exists, and each module's hero headline element is present and non-empty. This is the UI gate.
- Manual browser check (Ying eyeballs `dist/index.html`) — final visual polish only

**State & privacy constraint:** all state lives in the **URL query string only**. No `localStorage`, no cookies, no network calls. A shared link fully reproduces a view.

**Layout:** fully responsive, verified at iPhone portrait (~390px) AND desktop (~1280px). Mobile-first is the design anchor (matches the 1080×1350 share image); desktop must not break.

## Success Criteria (all phases)
- `node --test` exits 0
- `node build.mjs` exits 0 and `dist/index.html` is self-contained (opens via `file://`, no module imports, no external network calls)
- No `NaN`, negative dots, or thrown errors for any clamped input

---

## Spec 1: Calc engine + tests
### Requirements
- `time.mjs` exporting pure functions: `hoursAtAge`, `totalLifetimeHours`, `hoursUsed`, `pctUsed`, `daysRemaining`, `lifeWeeks({birth, lifeExp})`, `milestoneLadder(opts)`.
- `PHASES`, `TAIL`, `PRESETS` ({stay-home, work-from-home, childcare + work}) as exported constants per design §4.1.
- Input clamping helpers: never return `NaN`, negatives, or values past life expectancy.
- `time.test.mjs` asserting the calibration: stay-home preset → `pctUsed` at age 18 is 0.90–0.95; milestone ladder ≈ {1:10, 3:31, 5:45, 7:56, 12:78, 18:93} (±2 each).
- Edge-case tests: childAge ≥ leaveAge (clamped, no negative), parentAge ≥ horizon (daysRemaining = 0), age 0 and life-exp boundaries.
### Success Criteria
- All verification commands pass; calibration test green.
### Ralph Command
`/ralph-loop:ralph-loop "Read docs/superpowers/specs/2026-06-18-time-left-ralph-spec.md and implement Spec 1 (calc engine + tests). Build the math first, prove the calibration." --max-iterations 50 --completion-promise "node --test exits 0"`

---

## Spec 2: Module 1 — life grid + days-left + build pipeline
### Prerequisites: Spec 1 complete (time.mjs tested).
### Requirements
- `build.mjs`: reads `src/index.html`, replaces `<!--INLINE:time.mjs-->` with the contents of `time.mjs` (stripped of `export` keywords) inside a `<script type="module">`-free inline block, writes `dist/index.html`. Idempotent; exits non-zero on missing marker or file.
- `src/index.html` skeleton: mobile-first, single column, light/dark, editorial type, amber accent. Three module sections stubbed.
- **Prefilled demo on first load** (when no URL params): sample family (parent 37, kids 3 & 1.5, parents 68) so grids + counts render immediately. User edits over it. `smoke.mjs` relies on this demo to assert rendering.
- `smoke.mjs` added in this phase (Playwright headless, dev-only).
- Module 1: age + life-expectancy (slider 70–100, default 85) inputs; canvas life grid (52 cols × lifeExp rows); spent/remaining/now dot states; weeks/months/years unit toggle.
- Live "≈ X days / weeks / years left" headline above the grid, reacting to inputs + unit toggle.
- URL query-string encode/decode for Module 1 inputs.
### Success Criteria
- `node build.mjs` produces self-contained `dist/index.html`; life grid renders correct lived/remaining counts for a known birth date; headline matches the unit.
### Ralph Command
`/ralph-loop:ralph-loop "Read the ralph spec and implement Spec 2 (build pipeline + Module 1). Verify build.mjs output is self-contained." --max-iterations 30 --completion-promise "node --test exits 0, node build.mjs exits 0, node smoke.mjs exits 0"`

---

## Spec 3: Module 2 — the people
### Prerequisites: Spec 2 complete.
### Requirements
- Each track's **hero display = concrete count** (big), with **"% already spent" as a small caption** beneath. Count leads, not percentage.
- Kids track (repeatable): name optional, age (decimals/months), leave-home age (default 18), visit-days/year (default 10); presence toggle (stay-home / WFH / childcare) that swaps PRESETS and re-animates the dots AND the hero count; SVG grid; lead count = "weekends left" with milestone bands; toggle = "% in-person used" 100-dot grid.
- Parents track: their age + days/year seen → hero = `daysRemaining` ("≈ N more times you'll see them").
- Friends track: meetups/year + horizon → hero = remaining meetups.
- Partner track: shared lifespan + days/year together → hero = days remaining.
- Changing a lever (presence toggle or current age) visibly moves the hero count — this is the core interaction.
- All four added to URL state.
### Success Criteria
- Changing the kids presence toggle visibly changes the headline %; all tracks clamp gracefully at edge inputs; `node --test` + `node build.mjs` pass.
### Ralph Command
`/ralph-loop:ralph-loop "Read the ralph spec and implement Spec 3 (Module 2, four relationship tracks)." --max-iterations 35 --completion-promise "node --test exits 0, node build.mjs exits 0, node smoke.mjs exits 0"`

---

## Spec 4: Module 3 + share + animation polish
### Prerequisites: Spec 3 complete.
### Requirements
- Module 3 "fun facts" (sweet + cheeky): Christmases at home / summer holidays / bedtime stories / Sunday lunches with parents / Friends-rewatches (236 eps, 1/day) / pizzas; each = remaining count (big type) + emoji + **visible assumption in small text** + SVG dot strip; editable frequency inputs; all derived from age + life-exp (Module 1) and Module 2 inputs (no hard-coded numbers).
- Animation engine: stagger-fill on module reveal (IntersectionObserver) + fill/unfill on input change; `prefers-reduced-motion` → instant.
- Save-as-image: current section → 1080×1350 PNG via canvas `toBlob`, baked-in title + headline.
- Reflection footer: milestone ladder, one reflective line, Save image + Copy link, plain privacy statement.
- Full URL round-trip: a shared link reproduces the exact view.
- Accessibility: each grid has `aria-label` + text equivalent.
### Success Criteria
- All modules animate on reveal; PNG export downloads at 1080×1350; copied link reproduces state on reload; reduced-motion respected; `node --test` + `node build.mjs` pass.
### Ralph Command
`/ralph-loop:ralph-loop "Read the ralph spec and implement Spec 4 (Module 3, share, animation, a11y). Final self-contained build." --max-iterations 30 --completion-promise "node --test exits 0, node build.mjs exits 0, node smoke.mjs exits 0"`
