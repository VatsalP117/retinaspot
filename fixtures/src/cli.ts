/**
 * Render fixture scenes.
 *
 *   npm run render -- --scene spreadsheet --seed 1 --theme light --out out/
 *   npm run render -- --scene all --seeds 1-20 --themes light,dark --out out/
 *
 * Each render writes <out>/<scene>/<theme>-s<seed>/{screenshot.png,scene.json}.
 * Seeds are explicit and required: the same (scene, seed, theme) always gives the same output.
 */

import path from "node:path";
import { parseArgs } from "node:util";
import { SCENES } from "../scenes/index.ts";
import { launchBrowser, renderScene } from "./capture.ts";
import type { Theme } from "./types.ts";

function parseSeeds(spec: string): number[] {
  const out: number[] = [];
  for (const part of spec.split(",")) {
    const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    if (!m || m[1] === undefined) throw new Error(`bad seed spec: ${part}`);
    const a = Number(m[1]);
    const b = m[2] === undefined ? a : Number(m[2]);
    if (b < a) throw new Error(`bad seed range: ${part}`);
    for (let s = a; s <= b; s++) out.push(s);
  }
  return out;
}

function parseThemes(spec: string): Theme[] {
  return spec.split(",").map((t) => {
    if (t !== "light" && t !== "dark") throw new Error(`theme must be light or dark, got ${t}`);
    return t;
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      scene: { type: "string", default: "all" },
      seed: { type: "string" },
      seeds: { type: "string" },
      theme: { type: "string" },
      themes: { type: "string" },
      out: { type: "string", default: "out" },
    },
  });
  const seedSpec = values.seeds ?? values.seed;
  const themeSpec = values.themes ?? values.theme;
  if (seedSpec === undefined) throw new Error("--seed or --seeds is required");
  if (themeSpec === undefined) throw new Error("--theme or --themes is required (light|dark)");

  const sceneIds = values.scene === "all" ? Object.keys(SCENES) : (values.scene ?? "").split(",");
  const seeds = parseSeeds(seedSpec);
  const themes = parseThemes(themeSpec);

  const browser = await launchBrowser();
  let kept = 0;
  let rejected = 0;
  try {
    for (const id of sceneIds) {
      const scene = SCENES[id];
      if (!scene) throw new Error(`unknown scene ${id}; known: ${Object.keys(SCENES).join(", ")}`);
      for (const theme of themes) {
        for (const seed of seeds) {
          const dir = path.join(values.out ?? "out", id, `${theme}-s${seed}`);
          const cap = await renderScene(browser, scene, seed, theme, dir);
          kept += cap.targets.length;
          rejected += cap.rejected.length;
          const why = cap.rejected.map((r) => `${r.target}:${r.reason}`).join(" ");
          console.log(`${dir}  kept=${cap.targets.length} rejected=${cap.rejected.length}${why ? `  ${why}` : ""}`);
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`done: ${kept} tasks kept, ${rejected} rejected`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
