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

// ── Locked URL schema (contract — Specs 3–4 extend ADDITIVELY only) ──────────
// Stable short keys. Kids are an indexed group: k0, k1, ... each "~"-joined as
//   name~age~leaveAge~visitDays~presetIndex
// Module 1 keys: a=age, le=lifeExp, u=unit index. Never rename/repurpose keys.
export const UNITS = ["weeks", "months", "years"];
export const PRESET_LIST = ["stay-home", "work-from-home", "childcare + work"];

export const DEFAULT_STATE = {
  age: 37,
  lifeExp: 85,
  unit: "weeks",
  kids: [
    { name: "", age: 3, leaveAge: 18, visitDays: 10, preset: "stay-home" },
  ],
  // Module 2 tracks (Spec 3) — additive to the locked schema.
  parents: { age: 68, lifeExp: 85, daysPerYear: 10 },
  friends: { meetupsPerYear: 12, horizon: 85 },
  partner: { horizon: 85, daysPerYear: 300 },
  // Module 3 editable frequencies (Spec 4) — additive.
  facts: { storiesPerWeek: 5, lunchesPerYear: 52, pizzasPerWeek: 1 },
};

// Weekends still at home with a child before they leave (§4.3).
export function weekendsLeft(kid = {}, opts = {}) {
  const age = clamp(kid.age, 0, 18, 0);
  const leaveAge = clamp(kid.leaveAge ?? 18, 0, 18, 18);
  return Math.round(Math.max(0, leaveAge - age) * 52);
}

function fmtNum(n) {
  const x = num(n, 0);
  return String(Math.round(x * 100) / 100);
}

function encKidName(name) {
  return encodeURIComponent(String(name ?? "")).replace(/~/g, "%7E");
}
function decKidName(s) {
  try { return decodeURIComponent(String(s ?? "")); } catch { return ""; }
}

export function encodeState(model = {}) {
  const m = { ...DEFAULT_STATE, ...model };
  const p = new URLSearchParams();
  p.set("a", fmtNum(m.age));
  p.set("le", fmtNum(m.lifeExp));
  p.set("u", String(Math.max(0, UNITS.indexOf(m.unit))));
  const kids = Array.isArray(m.kids) ? m.kids : [];
  kids.forEach((k, i) => {
    p.set("k" + i, [
      encKidName(k.name),
      fmtNum(k.age),
      fmtNum(k.leaveAge),
      fmtNum(k.visitDays),
      Math.max(0, PRESET_LIST.indexOf(k.preset)),
    ].join("~"));
  });
  const pr = m.parents;
  if (pr) p.set("pr", [fmtNum(pr.age), fmtNum(pr.lifeExp), fmtNum(pr.daysPerYear)].join("~"));
  const fr = m.friends;
  if (fr) p.set("fr", [fmtNum(fr.meetupsPerYear), fmtNum(fr.horizon)].join("~"));
  const pt = m.partner;
  if (pt) p.set("pt", [fmtNum(pt.horizon), fmtNum(pt.daysPerYear)].join("~"));
  const fa = m.facts;
  if (fa) p.set("m3", [fmtNum(fa.storiesPerWeek), fmtNum(fa.lunchesPerYear), fmtNum(fa.pizzasPerWeek)].join("~"));
  return p.toString();
}

export function decodeState(query = "") {
  let p;
  try {
    const q = typeof query === "string" ? query.replace(/^\?/, "") : query;
    p = new URLSearchParams(q);
  } catch {
    p = new URLSearchParams();
  }
  const m = {
    age: DEFAULT_STATE.age,
    lifeExp: DEFAULT_STATE.lifeExp,
    unit: DEFAULT_STATE.unit,
    kids: DEFAULT_STATE.kids.map((k) => ({ ...k })),
    parents: { ...DEFAULT_STATE.parents },
    friends: { ...DEFAULT_STATE.friends },
    partner: { ...DEFAULT_STATE.partner },
    facts: { ...DEFAULT_STATE.facts },
  };
  if (p.has("a")) m.age = clamp(p.get("a"), 0, 120, DEFAULT_STATE.age);
  if (p.has("le")) m.lifeExp = clamp(p.get("le"), 1, 120, DEFAULT_STATE.lifeExp);
  if (p.has("u")) m.unit = UNITS[Math.round(clamp(p.get("u"), 0, UNITS.length - 1, 0))];

  const kids = [];
  for (let i = 0; p.has("k" + i); i++) {
    const parts = String(p.get("k" + i)).split("~");
    kids.push({
      name: decKidName(parts[0]),
      age: clamp(parts[1], 0, 18, 3),
      leaveAge: clamp(parts[2], 0, 18, 18),
      visitDays: clamp(parts[3], 0, 365, 10),
      preset: PRESET_LIST[Math.round(clamp(parts[4], 0, PRESET_LIST.length - 1, 0))],
    });
  }
  if (kids.length) m.kids = kids;

  if (p.has("pr")) {
    const [a, le, d] = String(p.get("pr")).split("~");
    m.parents = {
      age: clamp(a, 0, 120, DEFAULT_STATE.parents.age),
      lifeExp: clamp(le, 1, 120, DEFAULT_STATE.parents.lifeExp),
      daysPerYear: clamp(d, 0, 365, DEFAULT_STATE.parents.daysPerYear),
    };
  }
  if (p.has("fr")) {
    const [mpy, h] = String(p.get("fr")).split("~");
    m.friends = {
      meetupsPerYear: clamp(mpy, 0, 365, DEFAULT_STATE.friends.meetupsPerYear),
      horizon: clamp(h, 1, 120, DEFAULT_STATE.friends.horizon),
    };
  }
  if (p.has("pt")) {
    const [h, d] = String(p.get("pt")).split("~");
    m.partner = {
      horizon: clamp(h, 1, 120, DEFAULT_STATE.partner.horizon),
      daysPerYear: clamp(d, 0, 366, DEFAULT_STATE.partner.daysPerYear),
    };
  }
  if (p.has("m3")) {
    const [s, l, z] = String(p.get("m3")).split("~");
    m.facts = {
      storiesPerWeek: clamp(s, 0, 21, DEFAULT_STATE.facts.storiesPerWeek),
      lunchesPerYear: clamp(l, 0, 365, DEFAULT_STATE.facts.lunchesPerYear),
      pizzasPerWeek: clamp(z, 0, 21, DEFAULT_STATE.facts.pizzasPerWeek),
    };
  }
  return m;
}

// ── Life grid (§4.3) ────────────────────────────────────────────────────────
export function lifeWeeks({ birth, lifeExp, now, age } = {}) {
  const exp = clamp(lifeExp, 1, 120, 85);
  const weeksTotal = Math.round(exp * 52);
  let weeksLived = 0;
  if (age != null) {
    weeksLived = Math.floor(clamp(age, 0, 120, 0) * 52);
  } else {
    const birthMs = birth instanceof Date ? birth.getTime() : Date.parse(birth);
    const nowMs = now instanceof Date ? now.getTime() : (now != null ? Date.parse(now) : NaN);
    if (Number.isFinite(birthMs) && Number.isFinite(nowMs)) {
      weeksLived = Math.floor((nowMs - birthMs) / WEEK_MS);
    }
  }
  weeksLived = clamp(weeksLived, 0, weeksTotal);
  return { weeksTotal, weeksLived, weeksRemaining: weeksTotal - weeksLived };
}

// ── Module 3 fun facts + share image (Spec 4) ───────────────────────────────
// Years of life remaining for the person.
export function yearsLeft(age, lifeExp) {
  return Math.max(0, num(lifeExp) - num(age));
}

// A "this many times left" count = events-per-year × years remaining.
// All derived (no hard-coded lifetime totals); the per-year rate is the
// visible assumption shown next to each fact.
export function funFactCount(perYear, age, lifeExp) {
  return Math.floor(yearsLeft(age, lifeExp) * Math.max(0, num(perYear)));
}

// Events that only happen while a child is still at home (Christmases, summers).
export function untilLeaveHomeCount(perYear, childAge, leaveAge = 18) {
  const yrs = Math.max(0, clamp(leaveAge, 0, 18, 18) - clamp(childAge, 0, 18, 0));
  return Math.floor(yrs * Math.max(0, num(perYear)));
}

// Locked share-image size (portrait, matches the 1080×1350 social frame).
export const SHARE = { width: 1080, height: 1350 };

// Build the share canvas from an injected factory so it is unit-testable in
// Node (pass a plain stub) and real in the browser (pass () => document.createElement("canvas")).
export function createShareCanvas(makeCanvas) {
  const c = makeCanvas();
  c.width = SHARE.width;
  c.height = SHARE.height;
  return c;
}
