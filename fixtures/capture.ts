/**
 * Render deterministic fixture scenes and emit verified ground-truth hitboxes.
 *
 *   npx tsx capture.ts --scene spreadsheet --seed 1..5 --theme both --out out/
 *
 * For each (scene, seed, theme) this writes:
 *   <scene>-<theme>-s<seed>.png   physical-pixel screenshot (logical × scale)
 *   <scene>-<theme>-s<seed>.json  render manifest: screen meta + verified targets
 *
 * Targets are logical-point boxes; the Python packager (`retinaspot package-fixtures`)
 * turns them into schema-valid sample records with triple boxes and auto-tags.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser } from "playwright";
import { SCENES } from "./scenes/index.ts";
import { Rng } from "./src/rng.ts";
import { SCREEN, type TargetSpec, type Theme } from "./src/types.ts";
import { verifyTargets } from "./src/verify.ts";

export const MANIFEST_FORMAT = "retinaspot-fixture-render/1";

export interface CaptureOptions {
  scene: string;
  seed: number;
  theme: Theme;
  scale: number;
  outDir: string;
  perScene: number;
  capturedAt: string;
  writeHtml: boolean;
}

export function parseSeeds(spec: string): number[] {
  const out: number[] = [];
  for (const part of spec.split(",")) {
    const m = /^(\d+)(?:\.\.(\d+))?$/.exec(part.trim());
    if (!m) throw new Error(`Bad --seed value: ${part} (use 7, 1..10 or 1,4,9)`);
    const lo = Number(m[1]);
    const hi = m[2] === undefined ? lo : Number(m[2]);
    if (hi < lo) throw new Error(`Bad seed range: ${part}`);
    for (let s = lo; s <= hi; s++) out.push(s);
  }
  return out;
}

/** Every candidate id and instruction must be unique, or ground truth is ambiguous. */
export function assertUnambiguous(targets: TargetSpec[]): void {
  for (const key of ["id", "instruction"] as const) {
    const seen = new Set<string>();
    for (const t of targets) {
      if (seen.has(t[key])) throw new Error(`Duplicate target ${key}: ${t[key]}`);
      seen.add(t[key]);
    }
  }
}

/**
 * Round-robin over groups (here: scene hint combination) so rare categories such as
 * overlapping-modal are not drowned out by the many plain targets in a pool.
 */
export function stratifiedSample<T>(rng: Rng, items: T[], key: (t: T) => string, k: number): T[] {
  const groups = new Map<string, T[]>();
  for (const it of items) {
    const g = key(it);
    groups.set(g, [...(groups.get(g) ?? []), it]);
  }
  const queues = rng
    .shuffle([...groups.keys()].sort())
    .map((g) => rng.shuffle(groups.get(g)!));
  const out: T[] = [];
  while (out.length < k && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      const next = q.shift();
      if (next !== undefined && out.length < k) out.push(next);
    }
  }
  return out;
}

function pngSize(buf: Buffer): { w: number; h: number } {
  if (buf.readUInt32BE(12) !== 0x49484452) throw new Error("Not a PNG (missing IHDR)");
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export async function captureOne(browser: Browser, opts: CaptureOptions): Promise<string> {
  const scene = SCENES[opts.scene];
  if (!scene) throw new Error(`Unknown scene ${opts.scene}; known: ${Object.keys(SCENES).join(", ")}`);
  const rng = new Rng(opts.seed);
  const render = scene.build({ seed: opts.seed, theme: opts.theme, rng, screen: SCREEN });
  assertUnambiguous(render.targets);

  const context = await browser.newContext({
    viewport: { width: SCREEN.w, height: SCREEN.h },
    deviceScaleFactor: opts.scale,
    colorScheme: opts.theme,
    reducedMotion: "reduce",
    locale: "en-US",
    timezoneId: "UTC",
  });
  // tsx/esbuild wraps named functions with __name(); make it a no-op in the page.
  await context.addInitScript("window.__name = (f) => f;");
  const page = await context.newPage();
  try {
    await page.setContent(render.html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);

    const base = `${opts.scene}-${opts.theme}-s${opts.seed}`;
    const pngPath = join(opts.outDir, `${base}.png`);
    const png = await page.screenshot({ animations: "disabled", caret: "hide", scale: "device" });
    const size = pngSize(png);
    const expectW = Math.round(SCREEN.w * opts.scale);
    const expectH = Math.round(SCREEN.h * opts.scale);
    if (size.w !== expectW || size.h !== expectH) {
      throw new Error(`Screenshot is ${size.w}x${size.h}, expected ${expectW}x${expectH}`);
    }
    writeFileSync(pngPath, png);
    if (opts.writeHtml) writeFileSync(join(opts.outDir, `${base}.html`), render.html);

    const results = await page.evaluate(verifyTargets, {
      ids: render.targets.map((t) => t.id),
      screenW: SCREEN.w,
      screenH: SCREEN.h,
    });
    const byId = new Map(render.targets.map((t) => [t.id, t]));
    const verified = results.filter((r) => r.ok);
    const rejected = results.filter((r) => !r.ok);

    // Sample per seed (not per theme) so light/dark twins share targets.
    const chosen = stratifiedSample(
      new Rng(opts.seed).fork("sample"),
      verified,
      (r) => byId.get(r.id)!.hints.join("+"),
      opts.perScene,
    );
    const targets = chosen
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((r) => {
        const spec = byId.get(r.id)!;
        return {
          target_id: r.id,
          role: spec.role,
          label: spec.label,
          instruction: spec.instruction,
          hints: spec.hints,
          bbox_logical: r.bbox!.map((v) => Math.round(v * 100) / 100),
          visible_text: r.visibleText,
        };
      });

    const manifest = {
      format: MANIFEST_FORMAT,
      scene: opts.scene,
      app_name: render.appName,
      seed: opts.seed,
      theme: opts.theme,
      image: `${base}.png`,
      image_sha256: createHash("sha256").update(png).digest("hex"),
      screen: {
        logical_w: SCREEN.w,
        logical_h: SCREEN.h,
        physical_w: size.w,
        physical_h: size.h,
        scale_factor: opts.scale,
      },
      window_count: render.windowCount,
      captured_at: opts.capturedAt,
      renderer: {
        playwright: JSON.parse(readFileSync(new URL(import.meta.resolve("playwright/package.json")), "utf8")).version,
        chromium: browser.version(),
        platform: process.platform,
      },
      stats: { candidates: results.length, verified: verified.length, rejected: rejected.length },
      targets,
      rejected: rejected.map((r) => ({ target_id: r.id, reason: r.reason, occluder: r.occluder })),
    };
    const jsonPath = join(opts.outDir, `${base}.json`);
    writeFileSync(jsonPath, JSON.stringify(manifest, null, 2) + "\n");
    return jsonPath;
  } finally {
    await context.close();
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      scene: { type: "string", default: "spreadsheet" },
      seed: { type: "string" },
      theme: { type: "string", default: "light" },
      scale: { type: "string", default: "2" },
      out: { type: "string", default: "out" },
      "per-scene": { type: "string", default: "12" },
      "captured-at": { type: "string" },
      html: { type: "boolean", default: false },
    },
  });
  if (!values.seed) throw new Error("--seed is required (e.g. --seed 1 or --seed 1..10)");
  const themes: Theme[] =
    values.theme === "both" ? ["light", "dark"] : values.theme === "dark" ? ["dark"] : values.theme === "light" ? ["light"] : [];
  if (themes.length === 0) throw new Error("--theme must be light, dark or both");
  const scale = Number(values.scale);
  if (scale !== 1 && scale !== 2) throw new Error("--scale must be 1 or 2");
  const scenes = values.scene === "all" ? Object.keys(SCENES) : values.scene.split(",");

  mkdirSync(values.out, { recursive: true });
  const capturedAt = values["captured-at"] ?? new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const browser = await chromium.launch();
  try {
    for (const scene of scenes) {
      for (const seed of parseSeeds(values.seed)) {
        for (const theme of themes) {
          const path = await captureOne(browser, {
            scene,
            seed,
            theme,
            scale,
            outDir: values.out,
            perScene: Number(values["per-scene"]),
            capturedAt,
            writeHtml: values.html,
          });
          const m = JSON.parse(readFileSync(path, "utf8"));
          console.log(
            `${path}  candidates=${m.stats.candidates} verified=${m.stats.verified} ` +
              `rejected=${m.stats.rejected} sampled=${m.targets.length}`,
          );
        }
      }
    }
  } finally {
    await browser.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
