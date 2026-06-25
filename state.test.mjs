import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeState, decodeState, DEFAULT_STATE } from "./time.mjs";

function approxKid(a, b) {
  assert.equal(a.name, b.name);
  assert.ok(Math.abs(a.age - b.age) < 0.01, `kid age ${a.age} vs ${b.age}`);
  assert.ok(Math.abs(a.leaveAge - b.leaveAge) < 0.01);
  assert.ok(Math.abs(a.visitDays - b.visitDays) < 0.01);
  assert.equal(a.preset, b.preset);
}

function approxObj(a, b, label) {
  for (const key of Object.keys(b)) {
    assert.ok(Math.abs(a[key] - b[key]) < 0.01, `${label}.${key}: ${a[key]} vs ${b[key]}`);
  }
}

function approxState(a, b) {
  assert.ok(Math.abs(a.age - b.age) < 0.01, `age ${a.age} vs ${b.age}`);
  assert.ok(Math.abs(a.lifeExp - b.lifeExp) < 0.01, `lifeExp ${a.lifeExp} vs ${b.lifeExp}`);
  assert.equal(a.unit, b.unit);
  assert.equal(a.kids.length, b.kids.length);
  a.kids.forEach((k, i) => approxKid(k, b.kids[i]));
  if (b.parents) approxObj(a.parents, b.parents, "parents");
  if (b.friends) approxObj(a.friends, b.friends, "friends");
  if (b.partner) approxObj(a.partner, b.partner, "partner");
  if (b.facts) approxObj(a.facts, b.facts, "facts");
}

test("round-trip: default demo state", () => {
  const m = DEFAULT_STATE;
  approxState(decodeState(encodeState(m)), m);
});

test("round-trip: multiple kids + custom values", () => {
  const m = {
    age: 41, lifeExp: 92, unit: "years",
    kids: [
      { name: "Ada",  age: 7,    leaveAge: 18, visitDays: 12, preset: "work-from-home" },
      { name: "Theo", age: 2.5,  leaveAge: 16, visitDays: 8,  preset: "childcare + work" },
      { name: "",     age: 0.25, leaveAge: 18, visitDays: 10, preset: "stay-home" },
    ],
  };
  approxState(decodeState(encodeState(m)), m);
});

test("round-trip: all four tracks (kids + parents + friends + partner)", () => {
  const m = {
    age: 44, lifeExp: 88, unit: "months",
    kids: [
      { name: "Mae", age: 6, leaveAge: 18, visitDays: 14, preset: "work-from-home" },
      { name: "Jo",  age: 9, leaveAge: 17, visitDays: 6,  preset: "childcare + work" },
    ],
    parents: { age: 72, lifeExp: 86, daysPerYear: 8 },
    friends: { meetupsPerYear: 18, horizon: 84 },
    partner: { horizon: 90, daysPerYear: 320 },
    facts: { storiesPerWeek: 7, lunchesPerYear: 26, pizzasPerWeek: 2 },
  };
  approxState(decodeState(encodeState(m)), m);
});

test("round-trip: kid name with special chars (~, &, space)", () => {
  const m = {
    age: 30, lifeExp: 85, unit: "weeks",
    kids: [{ name: "A~B & C", age: 5, leaveAge: 18, visitDays: 10, preset: "stay-home" }],
  };
  const back = decodeState(encodeState(m));
  assert.equal(back.kids[0].name, "A~B & C");
});

test("length guard: 3-kid model stays under 1500 chars", () => {
  const m = {
    age: 41, lifeExp: 92, unit: "years",
    kids: [
      { name: "Alexander", age: 7, leaveAge: 18, visitDays: 12, preset: "work-from-home" },
      { name: "Theodora",  age: 2.5, leaveAge: 16, visitDays: 8, preset: "childcare + work" },
      { name: "Wilhelmina", age: 0.25, leaveAge: 18, visitDays: 10, preset: "stay-home" },
    ],
  };
  assert.ok(encodeState(m).length < 1500, `len ${encodeState(m).length}`);
});

test("garbage query clamps to safe defaults: no NaN, no throw", () => {
  const cases = ["", "?", "a=NaN&le=oops&u=99", "k0=~~~~", "%%%bad%%%", "a=-50&le=999"];
  for (const q of cases) {
    const m = decodeState(q);
    assert.ok(Number.isFinite(m.age) && m.age >= 0 && m.age <= 120, `age from "${q}": ${m.age}`);
    assert.ok(Number.isFinite(m.lifeExp) && m.lifeExp >= 1, `lifeExp from "${q}": ${m.lifeExp}`);
    assert.ok(["weeks", "months", "years"].includes(m.unit));
    for (const k of m.kids) {
      assert.ok(Number.isFinite(k.age) && k.age >= 0);
      assert.ok(["stay-home", "work-from-home", "childcare + work"].includes(k.preset));
    }
  }
});

test("leading ? is tolerated", () => {
  const q = encodeState({ ...DEFAULT_STATE, age: 50 });
  assert.equal(decodeState("?" + q).age, 50);
});
