// Time Left — calc engine (Spec 1)
// Pure ESM. Tested directly via `node --test`, loaded directly by the browser.
// One source of truth, no build step.

// ── Reference data (locked, §4.1) ───────────────────────────────────────────
export const PHASES = [
  { from: 0,  to: 3,  hoursPerDay: 12 },
  { from: 3,  to: 6,  hoursPerDay: 8  },
  { from: 6,  to: 12, hoursPerDay: 5  },
  { from: 12, to: 18, hoursPerDay: 3  },
];

export const TAIL = { visitDaysPerYear: 10, hoursPerVisitDay: 8 };

export const PRESETS = {
  "stay-home":        { 0: 12, 3: 8, 6: 5, 12: 3 },
  "work-from-home":   { 0: 8,  3: 6, 6: 5, 12: 3 },
  "childcare + work": { 0: 5,  3: 5, 6: 4, 12: 3 },
};

const DAYS_PER_YEAR = 365;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// ── Clamping helpers — never NaN, never negative ────────────────────────────
export function num(v, fallback = 0) {
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

export function clamp(v, lo, hi, fallback = lo) {
  let n = num(v, fallback);
  if (n < lo) n = lo;
  if (n > hi) n = hi;
  return n;
}

// ── Preset → effective phases ───────────────────────────────────────────────
function presetPhases(presetName) {
  const p = PRESETS[presetName] || PRESETS["stay-home"];
  return PHASES.map((ph) => ({
    from: ph.from,
    to: ph.to,
    hoursPerDay: num(p[ph.from], ph.hoursPerDay),
  }));
}

// hoursPerDay of in-person time at a given child age (0 once they've left home).
export function hoursAtAge(age, presetName = "stay-home") {
  const a = clamp(age, 0, 18);
  for (const ph of presetPhases(presetName)) {
    if (a >= ph.from && a < ph.to) return ph.hoursPerDay;
  }
  return 0;
}

// Cumulative in-person hours from age 0 up to childAge (capped at leaveAge).
export function hoursUsed(childAge, opts = {}) {
  const presetName = opts.preset ?? "stay-home";
  const leaveAge = clamp(opts.leaveAge ?? 18, 0, 18);
  const upTo = clamp(childAge, 0, leaveAge);
  let total = 0;
  for (const ph of presetPhases(presetName)) {
    const lo = Math.min(Math.max(upTo, ph.from), ph.to);
    const yearsInBand = Math.max(0, lo - ph.from);
    total += yearsInBand * DAYS_PER_YEAR * ph.hoursPerDay;
  }
  return total;
}

// Years of post-18 visit tail (the denominator's "rest of life" piece).
export function tailYears(opts = {}) {
  const childAge = clamp(opts.childAge ?? 0, 0, 18);
  const leaveAge = clamp(opts.leaveAge ?? 18, 0, 18);
  const parentAgeNow = num(opts.parentAgeNow, 35);
  const parentLifeExp = num(opts.parentLifeExp, 85);
  const parentAgeAtLeave = parentAgeNow + (leaveAge - childAge);
  return Math.max(0, parentLifeExp - parentAgeAtLeave);
}

// Total lifetime in-person hours = hours-through-leaveAge + post-18 visit tail.
export function totalLifetimeHours(opts = {}) {
  const leaveAge = clamp(opts.leaveAge ?? 18, 0, 18);
  const through = hoursUsed(leaveAge, opts);
  const tail = tailYears(opts) * TAIL.visitDaysPerYear * TAIL.hoursPerVisitDay;
  return through + tail;
}

// Fraction of total lifetime in-person hours already used by a given child age.
export function pctUsed(childAge, opts = {}) {
  const total = totalLifetimeHours(opts);
  if (!(total > 0)) return 0;
  const frac = hoursUsed(childAge, opts) / total;
  return clamp(frac, 0, 1);
}

// Milestone ladder: { age: roundedPercent } for the canonical milestone ages.
export function milestoneLadder(opts = {}) {
  const ages = opts.ages ?? [1, 3, 5, 7, 12, 18];
  const out = {};
  for (const age of ages) out[age] = Math.round(pctUsed(age, opts) * 100);
  return out;
}

// ── Days model (§4.2) ───────────────────────────────────────────────────────
export function daysRemaining(otherAge, sharedHorizon, daysPerYear) {
  const years = Math.max(0, num(sharedHorizon) - num(otherAge));
  return years * Math.max(0, num(daysPerYear));
}

// ── Life grid (§4.3) ────────────────────────────────────────────────────────
export function lifeWeeks({ birth, lifeExp, now } = {}) {
  const exp = clamp(lifeExp, 1, 120, 85);
  const weeksTotal = Math.round(exp * 52);
  const birthMs = birth instanceof Date ? birth.getTime() : Date.parse(birth);
  const nowMs = now instanceof Date ? now.getTime() : (now != null ? Date.parse(now) : NaN);
  let weeksLived = 0;
  if (Number.isFinite(birthMs) && Number.isFinite(nowMs)) {
    weeksLived = Math.floor((nowMs - birthMs) / WEEK_MS);
  }
  weeksLived = clamp(weeksLived, 0, weeksTotal);
  return { weeksTotal, weeksLived, weeksRemaining: weeksTotal - weeksLived };
}
