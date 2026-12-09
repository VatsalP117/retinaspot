/**
 * In-page hitbox extraction + verification. Runs inside Chromium via page.evaluate,
 * so it must be self-contained (no imports, no closures over module scope).
 *
 * For each candidate `data-rs-target` element:
 *  1. exactly one matching element
 *  2. not display:none / visibility:hidden / near-zero opacity (self or ancestor)
 *  3. box = getBoundingClientRect ∩ every overflow-clipping ancestor ∩ viewport;
 *     reject if < 98% of the element survives clipping (partially scrolled-off)
 *  4. reject zero-area and full-window wrapper boxes (> 25% of the screen)
 *  5. hit-test a 3×3 grid at 20/50/80% of the box with elementFromPoint: every
 *     point must land on the element or a descendant (z-order occlusion check)
 */

export interface VerifyResult {
  id: string;
  ok: boolean;
  reason: string | null;
  /** [x1, y1, x2, y2] in CSS px == macOS logical points (viewport is the screen). */
  bbox: [number, number, number, number] | null;
  visibleText: string;
  hitPoints: number;
  occluder: string | null;
}

export function verifyTargets(args: { ids: string[]; screenW: number; screenH: number }): VerifyResult[] {
  const { ids, screenW, screenH } = args;

  const describe = (el: Element | null): string => {
    if (!el) return "nothing";
    const layer = el.closest("[data-rs-layer]")?.getAttribute("data-rs-layer") ?? "?";
    const t = el.closest("[data-rs-target]")?.getAttribute("data-rs-target");
    return `${layer}/${el.tagName.toLowerCase()}${t ? `[${t}]` : ""}`;
  };

  const results: VerifyResult[] = [];
  for (const id of ids) {
    const base: VerifyResult = {
      id,
      ok: false,
      reason: null,
      bbox: null,
      visibleText: "",
      hitPoints: 0,
      occluder: null,
    };
    const els = document.querySelectorAll(`[data-rs-target="${CSS.escape(id)}"]`);
    if (els.length !== 1) {
      results.push({ ...base, reason: els.length === 0 ? "missing" : "not-unique" });
      continue;
    }
    const el = els[0] as HTMLElement;

    let hidden = false;
    for (let p: Element | null = el; p; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05) {
        hidden = true;
        break;
      }
    }
    if (hidden) {
      results.push({ ...base, reason: "hidden" });
      continue;
    }

    const r = el.getBoundingClientRect();
    const fullArea = r.width * r.height;
    if (fullArea < 1) {
      results.push({ ...base, reason: "zero-area" });
      continue;
    }
    let x1 = Math.max(r.left, 0);
    let y1 = Math.max(r.top, 0);
    let x2 = Math.min(r.right, screenW);
    let y2 = Math.min(r.bottom, screenH);
    for (let p = el.parentElement; p; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
      const pr = p.getBoundingClientRect();
      if (cs.overflowX !== "visible") {
        x1 = Math.max(x1, pr.left);
        x2 = Math.min(x2, pr.right);
      }
      if (cs.overflowY !== "visible") {
        y1 = Math.max(y1, pr.top);
        y2 = Math.min(y2, pr.bottom);
      }
    }
    const visArea = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
    if (visArea / fullArea < 0.98) {
      results.push({ ...base, reason: visArea === 0 ? "offscreen-or-clipped" : "partially-clipped" });
      continue;
    }
    if (visArea > 0.25 * screenW * screenH) {
      results.push({ ...base, reason: "too-large" });
      continue;
    }
    const bbox: [number, number, number, number] = [x1, y1, x2, y2];

    let hits = 0;
    let occluder: string | null = null;
    for (const fy of [0.5, 0.2, 0.8]) {
      for (const fx of [0.5, 0.2, 0.8]) {
        const px = x1 + (x2 - x1) * fx;
        const py = y1 + (y2 - y1) * fy;
        const hit = document.elementFromPoint(px, py);
        if (hit && (hit === el || el.contains(hit))) hits++;
        else if (occluder === null) occluder = describe(hit);
      }
    }

    const isField = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
    const visibleText = (isField ? el.value : el.innerText).trim();

    results.push({
      ...base,
      ok: hits === 9,
      reason: hits === 9 ? null : "occluded",
      bbox,
      visibleText,
      hitPoints: hits,
      occluder,
    });
  }
  return results;
}
