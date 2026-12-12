import assert from "node:assert/strict";
import { test } from "node:test";
import { Rng } from "../src/rng.ts";

test("same seed gives the same stream", () => {
  const a = new Rng(42);
  const b = new Rng(42);
  for (let i = 0; i < 100; i++) assert.equal(a.next(), b.next());
});

test("nearby seeds diverge immediately", () => {
  assert.notEqual(new Rng(1).next(), new Rng(2).next());
});

test("stream is pinned (guards against accidental algorithm changes)", () => {
  const r = new Rng(7);
  const got = [r.int(0, 999), r.int(0, 999), r.int(0, 999)];
  assert.deepEqual(got, PINNED);
});

test("int stays in range and sample is distinct", () => {
  const r = new Rng(3);
  for (let i = 0; i < 1000; i++) {
    const v = r.int(-2, 5);
    assert.ok(v >= -2 && v <= 5 && Number.isInteger(v));
  }
  const s = r.sample([...Array(20).keys()], 10);
  assert.equal(new Set(s).size, 10);
});

test("rejects invalid seeds", () => {
  assert.throws(() => new Rng(-1));
  assert.throws(() => new Rng(1.5));
});

const PINNED = [80, 403, 838];
