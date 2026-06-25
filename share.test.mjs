import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SHARE, createShareCanvas, yearsLeft, funFactCount, untilLeaveHomeCount,
} from "./time.mjs";

test("share image size is 1080×1350 portrait", () => {
  assert.deepEqual(SHARE, { width: 1080, height: 1350 });
});

test("createShareCanvas computes a 1080×1350 canvas via injected factory", () => {
  const stub = { width: 0, height: 0 };
  const c = createShareCanvas(() => stub);
  assert.equal(c.width, 1080);
  assert.equal(c.height, 1350);
});

test("yearsLeft never negative", () => {
  assert.equal(yearsLeft(37, 85), 48);
  assert.equal(yearsLeft(90, 85), 0);
  assert.equal(yearsLeft("oops", 85), 85);
});

test("funFactCount = perYear × yearsLeft, floored, never negative", () => {
  assert.equal(funFactCount(1, 37, 85), 48);       // 48 Christmases
  assert.equal(funFactCount(52, 37, 85), 48 * 52); // weekly
  assert.equal(funFactCount(1, 90, 85), 0);
  assert.ok(Number.isFinite(funFactCount(NaN, 37, 85)));
});

test("untilLeaveHomeCount counts only while child is home", () => {
  assert.equal(untilLeaveHomeCount(1, 3, 18), 15); // 15 Christmases left at home
  assert.equal(untilLeaveHomeCount(1, 18, 18), 0);
  assert.equal(untilLeaveHomeCount(1, 20, 18), 0); // clamped, no negative
});
