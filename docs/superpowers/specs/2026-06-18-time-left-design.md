# Time Left — Design Spec (v1)

*Companion web app for Video 36 ("FI Update as a Family of 4"). Inspired by Tim Urban's "The Tail End" (Wait But Why, 2015).*

Date: 2026-06-18

---

## 1. Purpose & framing

Make the scarcity of time **felt, not argued**. The video's emotional center is the Time/Money/Health triangle and the line *"Time and health only spend down. Money's the only one I can grow back."*

**The app answers one question:** *"How much time do you actually have left with the people you love?"* The intro poses exactly that. The user picks who (kid / parents / friends / partner), enters their age + life choices, and the app answers with a concrete falling count. The **presence toggle and current age are the levers** — change a lever, watch the number move. That is the whole point: your choices change the answer.

**Hero metric = a concrete count, not a percentage.** Big number = weekends / days / times left (e.g. "≈ 1,100 weekends before he leaves home"). The "% already spent" is a small supporting caption underneath. The count is more visceral, more screenshot-able, and leaves something to hold rather than feeling hopeless.

Audience: parents arriving on a phone from a link. Must look good as a screenshot. Tone: reflective, gentle, never preachy.

## 2. Build & hosting

- **Self-contained shipped `dist/index.html`** — vanilla JS (pure ESM), no framework, no runtime npm dependencies. The math lives in `time.mjs`; `build.mjs` inlines it into `src/index.html` (at the `<!--INLINE:time.mjs-->` marker, `export` keywords stripped) to produce a single `dist/index.html` that opens by double-click and drops onto any static host (GitHub Pages / Netlify / Vercel drag-drop). Source stays split so the math is testable via `node --test`; the shipped file is self-contained. (Playwright is a dev-only dependency for the smoke test, never shipped.)
- All logic client-side. **No state is stored anywhere** — no `localStorage`, no cookies, no IndexedDB, no remote/network calls. The URL query string is the only persistence; a shared link fully reproduces a view.
- Lives at `/Users/yingyingtan/Projects/youtube/apps/time-left/` (its own git repo).

## 3. Structure — one scrolling page, three modules

Progressive but everything stays visible on scroll. A curious user can jump straight to any module; inputs live-update their grids.

### Module 1 — Your life in weeks
The classic Tail End life grid. 52 columns × `lifeExpectancy` rows (~85 → 4,420 dots). Filled = weeks lived, hollow = ahead, one amber dot = this week. Unit toggle: weeks / months / years.

**Live headline above the grid:** *how much you have left* — "≈ X days / weeks / years left." The number reflects the current unit toggle and updates as age / life expectancy change. This is the personal "days left" counter (distinct from Module 3, which counts activities).

Inputs: birth date *or* age (current age is the required input here); life expectancy (default **85**, slider 70–100).

### Module 2 — The people
A depleting dot grid per relationship, each with a headline "% already spent." This module *is* the triangle made literal.

1. **Your kids** (anchor, one per child). Modulated by a **presence choice** — `stay-home / work-from-home / childcare + work` — which swaps the hours-per-day-per-phase values and visibly refills/empties the dots. This is where the video's confession lives: spending choices are really *time* choices.
   - Inputs per child: name (optional), current age (decimals/months allowed), leaves-home age (default 18), visit-days/year after leaving (default 10).
   - Lead visualization: **weekends left at home** = `(leaveAge − childAge) × 52` depleting dots, with milestone bands (toddler / preschool / primary / secondary). Toggle: **% of in-person time used** (100-dot grid from the hours model).
2. **Your parents** — the most sobering. Inputs: their current age, days/year you see them now. `daysRemaining = (lifespan − theirAge) × daysPerYear`. Headline echoes Tim Urban: most in-person parent time is spent by 18.
3. **Childhood / school friends** — a group in its "final 7%." Input: meetups/year now + their/your shared horizon.
4. **Your partner / spouse** — days together remaining over a shared lifespan. Completes the family picture.

### Module 3 — Fun facts (time left, sweet + cheeky)
Playful "time left" facts, each with its **assumption shown in small text** so it's honest and fun. Big count + small dot strip + emoji. Mix tender and cheeky so it balances the heavy modules — this is the shareable, tag-a-friend part. Defaults (editable frequency where relevant):
- 🎄 Christmases with the kids at home
- ☀️ Summer holidays before they're teens
- 📚 Bedtime stories left
- 🍜 Sunday lunches with your parents
- 📺 Times you could rewatch *Friends* (236 eps, 1/day) in your life
- 🍕 More pizzas / favorite-meal counts

All facts derive from age + life-expectancy (Module 1) and the relationship inputs (Module 2); none are hard-coded numbers.

### Reflection / share (footer of page)
The kids milestone ladder (ages 1/3/5/7/12/18 → % used), one reflective line, "Save image" + "Copy link", and the plain privacy statement.

## 4. Calculation engine (build & verify FIRST)

Pure functions in `time.mjs` (split out so they're testable via `node --test`). Build and sanity-check before any UI.

**Calibration is a locked oracle (±2):** the numbers below are the test's source of truth. If the hours model can't hit them, adjust `PHASES`/`PRESETS` to match — do not relax the test.

### 4.1 Kids — hours model (from brief §8)
```js
// "Very present" default; presets swap the numbers
const PHASES = [
  { from: 0,  to: 3,  hoursPerDay: 12 },
  { from: 3,  to: 6,  hoursPerDay: 8  },
  { from: 6,  to: 12, hoursPerDay: 5  },
  { from: 12, to: 18, hoursPerDay: 3  },
];
const TAIL = { visitDaysPerYear: 10, hoursPerVisitDay: 8 };

const PRESETS = {
  "stay-home":          { 0:12, 3:8, 6:5, 12:3 },
  "work-from-home":     { 0:8,  3:6, 6:5, 12:3 },
  "childcare + work":   { 0:5,  3:5, 6:4, 12:3 },
};
```
Functions: `hoursAtAge`, `totalLifetimeHours`, `hoursUsed`, `pctUsed` (per brief §8.2). `parentAgeNow` comes from Module 1; fallback 35 with an "approximate" note if skipped.

**Calibration check (do not let a refactor break this):** "stay-home" preset → ~93% of in-person time used by age 18. Milestone ladder with these defaults ≈ age 1 → 10% · 3 → 31% · 5 → 45% · 7 → 56% · 12 → 78% · 18 → 93%.

### 4.2 Parents / friends / partner — days model
```js
function daysRemaining(otherAge, sharedHorizon, daysPerYear) {
  return Math.max(0, (sharedHorizon - otherAge)) * daysPerYear;
}
// partner: shared lifespan; parents/friends: their horizon
```

### 4.3 Life grid
`weeksTotal = lifeExpectancy * 52`; `weeksLived = floor((today − birthDate)/week)`; fill first `weeksLived`.

## 5. Visual & UX

- Mobile-first, single column, generous whitespace, editorial type. Looks intentional, not a template.
- Dot states: spent (solid muted ink), remaining (15% opacity), **now** (one warm amber dot, slightly larger). Milestone/phase bands as low-saturation tints. Works light + dark.
- Animation — two triggers, same engine:
  - **Module reveal:** when a module scrolls into view (IntersectionObserver) or is tapped into, its dots stagger-fill into place rather than appearing all at once (~400–700ms across the grid). The first impression of each module is the dots filling up.
  - **Input change:** dots fill/unfill with a ~300–500ms stagger. This is when the point lands.
  - Respect `prefers-reduced-motion` (instant, no stagger) for both.
- Tooltips: tap (mobile) / hover (desktop), one line — date, age, or milestone.
- Accessibility: each grid has an `aria-label` summary + text equivalent (% and counts). Never pure decoration.
- Performance: life grid on `<canvas>`; relationship + activity grids as SVG (small enough). Recompute is instant — pure functions, no network. Never render NaN, negatives, or 4,000 DOM nodes.

## 6. Share & privacy

- **Save as image:** current section → 1080×1350 portrait PNG (canvas `toBlob`; inline a minimal renderer rather than a heavy lib if feasible). Bake in title + headline number so the screenshot stands alone.
- **Shareable link:** all inputs encoded in URL query string (`?age=3&life=85&kids=...`); a link reproduces the exact view. The URL is the **only** persistence — no storage of any kind. No server.
- **Privacy:** stated plainly in footer — everything runs in the browser, nothing is stored or leaves the device.

## 7. Naming

**Locked for v1:** title **"Time Left,"** subtitle *"for the years that matter,"* accent color one warm amber. No naming decisions left open for implementation.

## 8. Edge cases

Child age ≥ leave-home age (show mostly-full grid + gentle message). Parent/partner age ≥ horizon → clamp to 0, no negatives. Babies in months/decimals. Absurd inputs clamped at sliders. Leap-year approximation is fine.

## 9. Out of scope (v1)

Accounts, server storage, multi-language, saving profiles remotely. ("What if" comparison sliders, per-child pinned notes, and EN/中文 localization are v2 candidates.)

---

*Source concept: Tim Urban, "The Tail End," Wait But Why (2015). Relationship "% spent" insight and the kids in-person-hours model are extensions for this app.*
