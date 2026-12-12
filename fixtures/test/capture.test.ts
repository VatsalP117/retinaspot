/**
 * Hit-test and occlusion verification against hand-built pages with known geometry.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { Browser, Page } from "playwright";
import { launchBrowser, pageHtml, verifyTasks } from "../src/capture.ts";
import { SCREEN, type TaskSpec } from "../src/types.ts";

let browser: Browser;
let page: Page;

before(async () => {
  browser = await launchBrowser();
  const ctx = await browser.newContext({
    viewport: { width: SCREEN.logicalW, height: SCREEN.logicalH },
    deviceScaleFactor: 2,
  });
  page = await ctx.newPage();
});
after(async () => browser.close());

const task = (target: string): TaskSpec => ({ target, instruction: target, role: "button", label: null });

const BODY = `
<div style="position:absolute;left:100px;top:50px;width:40px;height:20px;background:#08f" data-rs-target="clear">OK</div>
<div style="position:absolute;left:300px;top:50px;width:40px;height:20px;background:#08f" data-rs-target="covered"></div>
<div style="position:absolute;left:280px;top:40px;width:100px;height:60px;background:#000;z-index:5"></div>
<div style="position:absolute;left:500px;top:50px;width:40px;height:40px;background:#08f" data-rs-target="half"></div>
<div style="position:absolute;left:528px;top:30px;width:60px;height:80px;background:#000;z-index:5"></div>
<div style="position:absolute;left:1450px;top:50px;width:40px;height:20px;background:#08f" data-rs-target="offscreen"></div>
<div style="position:absolute;left:700px;top:50px;width:0;height:20px" data-rs-target="empty"></div>
<div data-rs-target="dup"></div><div data-rs-target="dup"></div>
<div style="position:absolute;left:800px;top:50px;width:12px;height:12px;border-radius:50%;background:#f55" data-rs-target="circle"></div>
<button style="position:absolute;left:900px;top:50px;width:24px;height:24px" data-rs-target="svgbtn">
  <svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 2h12v12H2z" fill="#333"/></svg></button>
<div style="position:absolute;left:1000px;top:50px;width:30px;height:20px;visibility:hidden" data-rs-target="hidden"></div>
<div style="position:absolute;left:1100px;top:50.5px;width:33.25px;height:20px;background:#ccc" data-rs-target="frac">x</div>
`;

test("keeps visible targets with exact logical boxes and rejects the rest with reasons", async () => {
  await page.setContent(pageHtml(BODY, "", "light"));
  const ids = ["clear", "covered", "half", "offscreen", "empty", "dup", "circle", "svgbtn", "hidden", "frac", "nope"];
  const { targets, rejected } = await verifyTasks(page, ids.map(task));
  const kept = Object.fromEntries(targets.map((t) => [t.target, t]));
  const why = Object.fromEntries(rejected.map((r) => [r.target, r.reason]));

  assert.deepEqual(kept.clear?.bbox_logical, [100, 50, 140, 70]);
  assert.equal(kept.clear?.icon_only, false);
  assert.equal(why.covered, "center-occluded");
  assert.match(why.half ?? "", /^partially-occluded/);
  assert.equal(why.offscreen, "off-screen");
  assert.equal(why.empty, "zero-area");
  assert.equal(why.dup, "duplicate-target-id");
  assert.equal(why.hidden, "invisible");
  assert.equal(why.nope, "missing");
  // Rounded 12pt circle must not count its transparent corners as occluded.
  assert.deepEqual(kept.circle?.bbox_logical, [800, 50, 812, 62]);
  // Clicking an SVG child still counts as hitting the button.
  assert.equal(kept.svgbtn?.icon_only, true);
  // Sub-point geometry is preserved (2 decimals), not rounded to whole points.
  assert.deepEqual(kept.frac?.bbox_logical, [1100, 50.5, 1133.25, 70.5]);
  assert.equal(targets.length + rejected.length, ids.length);
});

test("refuses a scene that proposes the same target twice", async () => {
  await page.setContent(pageHtml(BODY, "", "light"));
  await assert.rejects(verifyTasks(page, [task("clear"), task("clear")]));
});
