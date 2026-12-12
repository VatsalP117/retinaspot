/**
 * Render a scene in Chromium at deviceScaleFactor 2, screenshot it, and extract
 * verified ground-truth boxes for each proposed task.
 *
 * A task is kept only if its target element:
 *   - exists exactly once and has a non-zero box fully inside the screen,
 *   - is the topmost element at its centre point (`elementFromPoint`), and
 *   - is topmost at >= MIN_VISIBLE_FRACTION of a 5x5 probe grid (z-order occlusion check).
 * Everything else is listed in `rejected` with a reason, never silently dropped.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { type Browser, chromium, type Page } from "playwright";
import { Rng } from "./rng.ts";
import { BASE_CSS } from "./shell.ts";
import {
  type CapturedTarget,
  type RejectedTarget,
  SCREEN,
  type Scene,
  type SceneCapture,
  type TaskSpec,
  type Theme,
} from "./types.ts";

export const MIN_VISIBLE_FRACTION = 0.9;

export async function launchBrowser(): Promise<Browser> {
  const executablePath = process.env.RETINASPOT_CHROMIUM;
  return chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ["--font-render-hinting=none", "--force-color-profile=srgb", "--hide-scrollbars"],
  });
}

export function pageHtml(bodyHtml: string, css: string, theme: Theme): string {
  return `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8">
<style>${BASE_CSS}</style><style>${css}</style></head><body>${bodyHtml}</body></html>`;
}

interface ProbeResult {
  target: string;
  ok: boolean;
  reason?: string;
  box?: [number, number, number, number];
  visibleFraction?: number;
  iconOnly?: boolean;
  contrast?: number;
}

/**
 * Runs inside the page. Kept self-contained (no closures over Node values) because
 * Playwright serialises it into the browser.
 */
function probeTargets(args: { ids: string[]; minVisible: number; w: number; h: number }): ProbeResult[] {
  const parse = (c: string): [number, number, number, number] => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m || m[1] === undefined) return [0, 0, 0, 0];
    const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
  };
  const blend = (top: number[], bottom: number[]): number[] => {
    const a = top[3] ?? 1;
    return [0, 1, 2].map((i) => (top[i] ?? 0) * a + (bottom[i] ?? 0) * (1 - a)).concat([1]);
  };
  const lum = (c: number[]): number => {
    const ch = [0, 1, 2].map((i) => {
      const v = (c[i] ?? 0) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (ch[0] ?? 0) + 0.7152 * (ch[1] ?? 0) + 0.0722 * (ch[2] ?? 0);
  };
  const effectiveBg = (el: Element): number[] => {
    const layers: number[][] = [];
    for (let n: Element | null = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      const c = parse(cs.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) break;
      if (cs.backgroundImage !== "none") break; // gradient wallpaper: stop, use theme base below
    }
    const dark = document.documentElement.dataset.theme === "dark";
    let acc: number[] = dark ? [30, 30, 32, 1] : [240, 240, 242, 1];
    for (let i = layers.length - 1; i >= 0; i--) acc = blend(layers[i] as number[], acc);
    return acc;
  };

  const out: ProbeResult[] = [];
  for (const id of args.ids) {
    const els = document.querySelectorAll(`[data-rs-target="${CSS.escape(id)}"]`);
    if (els.length !== 1) {
      out.push({ target: id, ok: false, reason: els.length === 0 ? "missing" : "duplicate-target-id" });
      continue;
    }
    const el = els[0] as HTMLElement;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) {
      out.push({ target: id, ok: false, reason: "zero-area" });
      continue;
    }
    if (r.left < 0 || r.top < 0 || r.right > args.w || r.bottom > args.h) {
      out.push({ target: id, ok: false, reason: "off-screen" });
      continue;
    }
    const cs = getComputedStyle(el);
    if (cs.visibility !== "visible" || Number(cs.opacity) < 0.05) {
      out.push({ target: id, ok: false, reason: "invisible" });
      continue;
    }
    const hits = (x: number, y: number): boolean => {
      const hit = document.elementFromPoint(x, y);
      return hit !== null && (hit === el || el.contains(hit));
    };
    if (!hits(r.left + r.width / 2, r.top + r.height / 2)) {
      out.push({ target: id, ok: false, reason: "center-occluded" });
      continue;
    }
    // 5x5 probes over the central 60% so rounded corners (e.g. 12pt circles) do not count as occluded.
    let n = 0;
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 5; j++) {
        if (hits(r.left + r.width * (0.2 + 0.15 * i), r.top + r.height * (0.2 + 0.15 * j))) n++;
      }
    }
    const frac = n / 25;
    if (frac < args.minVisible) {
      out.push({ target: id, ok: false, reason: `partially-occluded(${frac.toFixed(2)})`, visibleFraction: frac });
      continue;
    }
    const fg = parse(cs.color);
    const bg = effectiveBg(el);
    const l1 = lum(blend(fg, bg));
    const l2 = lum(bg);
    const contrast = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    out.push({
      target: id,
      ok: true,
      box: [r.left, r.top, r.right, r.bottom],
      visibleFraction: frac,
      // SVG elements (chart bars, points) have no innerText; fall back to textContent.
      iconOnly: (el.innerText ?? el.textContent ?? "").trim() === "",
      contrast,
    });
  }
  return out;
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

export async function verifyTasks(
  page: Page,
  tasks: readonly TaskSpec[],
): Promise<{ targets: CapturedTarget[]; rejected: RejectedTarget[] }> {
  const ids = tasks.map((t) => t.target);
  if (new Set(ids).size !== ids.length) throw new Error("scene proposed the same target twice");
  // tsx/esbuild wraps named functions in __name(); give the page a no-op so the probe can run.
  await page.evaluate("globalThis.__name ??= (f) => f");
  const results = await page.evaluate(probeTargets, {
    ids,
    minVisible: MIN_VISIBLE_FRACTION,
    w: SCREEN.logicalW,
    h: SCREEN.logicalH,
  });
  const targets: CapturedTarget[] = [];
  const rejected: RejectedTarget[] = [];
  results.forEach((res, i) => {
    const task = tasks[i] as TaskSpec;
    if (!res.ok || !res.box) {
      rejected.push({ target: res.target, reason: res.reason ?? "unknown" });
      return;
    }
    targets.push({
      target: task.target,
      instruction: task.instruction,
      role: task.role,
      label: task.label,
      bbox_logical: res.box.map(r2) as CapturedTarget["bbox_logical"],
      visible_fraction: res.visibleFraction ?? 1,
      icon_only: res.iconOnly ?? false,
      contrast_ratio: r2(res.contrast ?? 21),
      relative_spatial: task.relativeSpatial ?? false,
      dense_grid: task.denseGrid ?? false,
    });
  });
  return { targets, rejected };
}

/** Read width/height from a PNG IHDR chunk. */
export async function pngSize(file: string): Promise<{ w: number; h: number }> {
  const buf = await readFile(file);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export async function renderScene(
  browser: Browser,
  scene: Scene,
  seed: number,
  theme: Theme,
  outDir: string,
): Promise<SceneCapture> {
  const spec = scene.build({ seed, theme, rng: new Rng(seed) });
  const context = await browser.newContext({
    viewport: { width: SCREEN.logicalW, height: SCREEN.logicalH },
    deviceScaleFactor: SCREEN.scaleFactor,
    colorScheme: theme,
    reducedMotion: "reduce",
    locale: "en-US",
    timezoneId: "UTC",
  });
  try {
    const page = await context.newPage();
    await page.route("**/*", (route) => route.abort()); // fixtures must never touch the network
    await page.setContent(pageHtml(spec.bodyHtml, spec.css, theme), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    const { targets, rejected } = await verifyTasks(page, spec.tasks);

    await mkdir(outDir, { recursive: true });
    const image = "screenshot.png";
    const imagePath = path.join(outDir, image);
    await page.screenshot({ path: imagePath, animations: "disabled", caret: "hide", scale: "device" });
    const { w, h } = await pngSize(imagePath);
    const physW = SCREEN.logicalW * SCREEN.scaleFactor;
    const physH = SCREEN.logicalH * SCREEN.scaleFactor;
    if (w !== physW || h !== physH) {
      throw new Error(`screenshot is ${w}x${h}, expected ${physW}x${physH}`);
    }

    const capture: SceneCapture = {
      format: "retinaspot-fixture-capture/1",
      scene: scene.id,
      app_name: spec.appName,
      seed,
      theme,
      screen: {
        logical_w: SCREEN.logicalW,
        logical_h: SCREEN.logicalH,
        physical_w: physW,
        physical_h: physH,
        scale_factor: SCREEN.scaleFactor,
      },
      window_count: spec.windowCount,
      overlay: spec.overlay,
      image,
      targets,
      rejected,
    };
    await writeFile(path.join(outDir, "scene.json"), `${JSON.stringify(capture, null, 2)}\n`);
    return capture;
  } finally {
    await context.close();
  }
}
