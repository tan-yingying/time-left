import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PHASES, TAIL, PRESETS,
  hoursAtAge, hoursUsed, totalLifetimeHours, tailYears,
  pctUsed, milestoneLadder, daysRemaining, lifeWeeks, clamp,
} from "./time.mjs";

// Canonical locked fixture (pin every input → deterministic).
const FIX = { preset: "stay-home", childAge: 0, leaveAge: 18, parentAgeNow: 30, parentLifeExp: 85 };

test("constants exported per §4.1", () => {
  assert.equal(PHASES.length, 4);
  assert.deepEqual(TAIL, { visitDaysPerYear: 10, hoursPerVisitDay: 8 });
  assert.deepEqual(Object.keys(PRESETS).sort(),
    ["childcare + work", "stay-home", "work-from-home"]);
});

test("hoursThrough18 (stay-home) = 39,420", () => {
  assert.equal(hoursUsed(18, FIX), 39420);
});

test("tailYears = 37 for canonical fixture", () => {
  assert.equal(tailYears(FIX), 37);
});

test("totalLifetimeHours = 42,380 (tail in denominator)", () => {
  assert.equal(totalLifetimeHours(FIX), 39420 + 2960);
});

test("pctUsed at 18 ∈ 0.90–0.95", () => {
  const p = pctUsed(18, FIX);
  assert.ok(p >= 0.90 && p <= 0.95, `got ${p}`);
});

test("milestone ladder ≈ {1:10,3:31,5:45,7:56,12:78,18:93} (±2)", () => {
  const expected = { 1: 10, 3: 31, 5: 45, 7: 56, 12: 78, 18: 93 };
  const got = milestoneLadder(FIX);
  for (const age of Object.keys(expected)) {
    assert.ok(Math.abs(got[age] - expected[age]) <= 2,
      `age ${age}: got ${got[age]}, want ${expected[age]}±2`);
  }
});

test("preset ordering at age 5: stay-home > WFH > childcare", () => {
  const sh = pctUsed(5, { ...FIX, preset: "stay-home" });
  const wfh = pctUsed(5, { ...FIX, preset: "work-from-home" });
  const cc = pctUsed(5, { ...FIX, preset: "childcare + work" });
  assert.ok(sh > wfh && wfh > cc, `sh=${sh} wfh=${wfh} cc=${cc}`);
});

test("toggle-delta sign: stay-home → childcare lowers early-age pctUsed", () => {
  const before = pctUsed(3, { ...FIX, preset: "stay-home" });
  const after = pctUsed(3, { ...FIX, preset: "childcare + work" });
  assert.ok(after - before < 0, `delta ${after - before} should be negative`);
});

test("hoursAtAge reads the right band", () => {
  assert.equal(hoursAtAge(0, "stay-home"), 12);
  assert.equal(hoursAtAge(4, "stay-home"), 8);
  assert.equal(hoursAtAge(8, "stay-home"), 5);
  assert.equal(hoursAtAge(15, "stay-home"), 3);
  assert.equal(hoursAtAge(20, "stay-home"), 0);
});

// ── Edge cases ──────────────────────────────────────────────────────────────
test("childAge ≥ leaveAge: clamped, no negative, pct ≤ 1", () => {
  const p = pctUsed(25, FIX);
  assert.ok(p >= 0 && p <= 1, `got ${p}`);
  assert.ok(hoursUsed(25, FIX) >= 0);
});

test("daysRemaining: parentAge ≥ horizon → 0", () => {
  assert.equal(daysRemaining(70, 68, 5), 0);
  assert.equal(daysRemaining(68, 68, 5), 0);
  assert.equal(daysRemaining(60, 68, 5), 40);
});

test("tailYears = 0 when parent already past lifeExp at child's leave age", () => {
  const opts = { ...FIX, parentAgeNow: 80, parentLifeExp: 85 }; // 80+18 = 98 > 85
  assert.equal(tailYears(opts), 0);
  const p = pctUsed(10, opts);
  assert.ok(Number.isFinite(p) && p >= 0 && p <= 1, `got ${p}`);
});

test("garbage / NaN inputs never produce NaN", () => {
  assert.equal(clamp("nonsense", 0, 10, 5), 5);
  assert.ok(Number.isFinite(pctUsed(NaN, FIX)));
  assert.ok(Number.isFinite(hoursUsed(undefined, FIX)));
  assert.ok(Number.isFinite(totalLifetimeHours({})));
});

test("age 0 boundary: pctUsed = 0", () => {
  assert.equal(pctUsed(0, FIX), 0);
});

test("lifeWeeks: deterministic with explicit now, clamps within bounds", () => {
  const w = lifeWeeks({ birth: "1989-01-01", lifeExp: 85, now: "2026-01-01" });
  assert.equal(w.weeksTotal, Math.round(85 * 52));
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const expectedLived = Math.floor((Date.parse("2026-01-01") - Date.parse("1989-01-01")) / WEEK_MS);
  assert.equal(w.weeksLived, expectedLived); // ~37 years of weeks
  assert.ok(expectedLived > 1900 && expectedLived < 1960, `sanity: ${expectedLived}`);
  assert.ok(w.weeksLived <= w.weeksTotal && w.weeksLived >= 0);
  assert.equal(w.weeksRemaining, w.weeksTotal - w.weeksLived);
});

test("lifeWeeks: missing/garbage birth → weeksLived 0, no NaN", () => {
  const w = lifeWeeks({ birth: "not-a-date", lifeExp: 85 });
  assert.equal(w.weeksLived, 0);
  assert.ok(Number.isFinite(w.weeksTotal));
});
