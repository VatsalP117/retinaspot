import assert from "node:assert/strict";
import { test } from "node:test";
import { SCENES } from "../scenes/index.ts";
import { Rng } from "../src/rng.ts";
import type { SceneSpec, Theme } from "../src/types.ts";

const build = (id: string, seed: number, theme: Theme): SceneSpec => {
  const scene = SCENES[id];
  if (!scene) throw new Error(id);
  return scene.build({ seed, theme, rng: new Rng(seed) });
};

for (const id of Object.keys(SCENES)) {
  test(`${id}: deterministic per (seed, theme)`, () => {
    assert.deepEqual(build(id, 5, "dark"), build(id, 5, "dark"));
  });

  test(`${id}: different seeds give different scenes`, () => {
    assert.notEqual(build(id, 1, "light").bodyHtml, build(id, 2, "light").bodyHtml);
  });

  test(`${id}: every task target appears exactly once and instructions are unique`, () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const spec = build(id, seed, "light");
      assert.ok(spec.tasks.length >= 4, "too few tasks");
      for (const t of spec.tasks) {
        const n = spec.bodyHtml.split(`data-rs-target="${t.target}"`).length - 1;
        assert.equal(n, 1, `seed ${seed}: target ${t.target} appears ${n} times`);
      }
      const ins = spec.tasks.map((t) => t.instruction);
      assert.equal(new Set(ins).size, ins.length, `seed ${seed}: duplicate instruction`);
    }
  });
}
