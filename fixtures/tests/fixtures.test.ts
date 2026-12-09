import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { chromium, type Browser } from "playwright";
import { assertUnambiguous, captureOne, parseSeeds, stratifiedSample } from "../capture.ts";
import { SCENES } from "../scenes/index.ts";
import { Rng } from "../src/rng.ts";
import { SCREEN, type Theme } from "../src/types.ts";

describe("Rng", () => {
  it("is deterministic per seed and diverges across seeds", () => {
    const a = Array.from({ length: 5 }, ((r) => () => r.next())(new Rng(7)));
    const b = Array.from({ length: 5 }, ((r) => () => r.next())(new Rng(7)));
    const c = Array.from({ length: 5 }, ((r) => () => r.next())(new Rng(8)));
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
  });
  it("int() stays inclusive in range", () => {
    const r = new Rng(1);
    for (let i = 0; i < 2000; i++) {
      const v = r.int(3, 5);
      assert.ok(v >= 3 && v <= 5);
    }
  });
});

describe("parseSeeds", () => {
  it("parses single, range and list", () => {
    assert.deepEqual(parseSeeds("4"), [4]);
    assert.deepEqual(parseSeeds("1..3,9"), [1, 2, 3, 9]);
    assert.throws(() => parseSeeds("3..1"));
    assert.throws(() => parseSeeds("x"));
  });
});

describe("stratifiedSample", () => {
  it("covers every group before repeating one, deterministically", () => {
    const items = [...Array(20).fill("a"), "b", "c"].map((g, i) => ({ g, i }));
    const pick = (seed: number) => stratifiedSample(new Rng(seed), items, (x) => x.g, 4);
    const got = pick(3);
    assert.deepEqual(new Set(got.map((x) => x.g)), new Set(["a", "b", "c"]));
    assert.deepEqual(got, pick(3));
    assert.equal(stratifiedSample(new Rng(1), items, (x) => x.g, 99).length, items.length);
  });
});

describe("scenes", () => {
  for (const [name, scene] of Object.entries(SCENES)) {
    it(`${name}: light/dark twins share layout and targets`, () => {
      const build = (theme: Theme) =>
        scene.build({ seed: 11, theme, rng: new Rng(11), screen: SCREEN });
      const light = build("light");
      const dark = build("dark");
      assert.deepEqual(light.targets, dark.targets);
      const body = (html: string) => html.slice(html.indexOf('<div class="menubar"'));
      assert.equal(body(light.html), body(dark.html));
      assertUnambiguous(light.targets);
    });
  }
});

describe("capture (Chromium)", () => {
  let browser: Browser;
  const out = mkdtempSync(join(tmpdir(), "rs-fixture-"));
  before(async () => {
    browser = await chromium.launch();
  });
  after(async () => {
    await browser.close();
  });

  const opts = (seed: number, scale: number, outDir: string) => ({
    scene: "spreadsheet",
    seed,
    theme: "dark" as const,
    scale,
    outDir,
    perScene: 12,
    capturedAt: "2026-12-09T00:00:00Z",
    writeHtml: false,
  });

  it("is byte-identical across repeated renders of the same seed", async () => {
    const a = JSON.parse(readFileSync(await captureOne(browser, opts(5, 2, mkdtempSync(join(out, "a")))), "utf8"));
    const b = JSON.parse(readFileSync(await captureOne(browser, opts(5, 2, mkdtempSync(join(out, "b")))), "utf8"));
    assert.equal(a.image_sha256, b.image_sha256);
    assert.deepEqual(a.targets, b.targets);
  });

  for (const scale of [1, 2]) {
    it(`emits in-bounds logical boxes and physical PNG size at scale ${scale}`, async () => {
      const m = JSON.parse(readFileSync(await captureOne(browser, opts(3, scale, mkdtempSync(join(out, `s${scale}`)))), "utf8"));
      assert.equal(m.screen.physical_w, SCREEN.w * scale);
      assert.equal(m.screen.physical_h, SCREEN.h * scale);
      assert.ok(m.targets.length > 0);
      for (const t of m.targets) {
        const [x1, y1, x2, y2] = t.bbox_logical;
        assert.ok(x1 >= 0 && y1 >= 0 && x2 <= SCREEN.w && y2 <= SCREEN.h && x2 > x1 && y2 > y1, t.target_id);
      }
    });
  }

  for (const name of Object.keys(SCENES)) {
    it(`${name}: renders deterministically with verified targets`, async () => {
      const o = (d: string) => ({ ...opts(2, 2, mkdtempSync(join(out, `${name}-${d}`))), scene: name });
      const a = JSON.parse(readFileSync(await captureOne(browser, o("a")), "utf8"));
      const b = JSON.parse(readFileSync(await captureOne(browser, o("b")), "utf8"));
      assert.equal(a.image_sha256, b.image_sha256);
      assert.ok(a.stats.verified >= 20, `${name}: only ${a.stats.verified} verified targets`);
      assert.equal(a.targets.length, 12);
    });
  }

  it("logical boxes do not depend on scale factor", async () => {
    const one = JSON.parse(readFileSync(await captureOne(browser, opts(9, 1, mkdtempSync(join(out, "x1")))), "utf8"));
    const two = JSON.parse(readFileSync(await captureOne(browser, opts(9, 2, mkdtempSync(join(out, "x2")))), "utf8"));
    assert.deepEqual(one.targets, two.targets);
  });
});
