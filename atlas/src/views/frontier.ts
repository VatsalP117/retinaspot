import type { ModelSummary } from "../generated/bundle.ts";
import { paretoFrontier } from "../lib/pareto.ts";
import { linearScale, logDomain, logScale } from "../lib/scales.ts";
import type { Ctx, View } from "../store.ts";
import { fmtMb, fmtMs, fmtPct, fmtPt, fmtUsd, h, hideTip, s, showTip, swatch } from "../ui.ts";

export function frontierView(ctx: Ctx): View {
  const el = h("div", { class: "flex flex-col gap-6" });
  const models = ctx.bundle.models;
  const paretoChart = responsive((w) => pareto(ctx, models, w));

  el.append(
    h(
      "section",
      { class: "flex flex-col gap-2" },
      h("h1", { class: "text-lg font-semibold" }, "Accuracy vs latency"),
      h(
        "p",
        { class: "max-w-3xl text-sm text-ink-2" },
        "Each model's Hit@Box against its median end-to-end latency (log scale). Circles are cloud models, sized by cost per 1,000 clicks; diamonds are local models. The dashed line joins the models nothing else beats on both axes. Click a model to explore its worst misses.",
      ),
      h("div", { class: "panel p-3 sm:p-4" }, paretoChart.el),
    ),
    h(
      "section",
      { class: "flex flex-col gap-2" },
      h("h2", { class: "text-lg font-semibold" }, "Screen drift vectors"),
      h(
        "p",
        { class: "max-w-3xl text-sm text-ink-2" },
        "The screen is split into a 3×3 grid by where the target sits. Each arrow is that cell's mean (dx, dy) from the target centre to the click, drawn at true screen scale; short arrows are labelled with their length. A model with a coordinate-scaling bug shows arrows that all point back towards the top-left corner.",
      ),
      driftGrid(ctx, models),
    ),
  );
  return {
    el,
    dispose: () => {
      hideTip();
      paretoChart.dispose();
    },
  };
}

/** Re-render a chart at its container's width so text keeps its pixel size on phones. */
function responsive(render: (width: number) => HTMLElement): { el: HTMLElement; dispose: () => void } {
  const el = h("div");
  let last = 0;
  const ro = new ResizeObserver(([entry]) => {
    const w = Math.round(entry?.contentRect.width ?? 0);
    if (w > 0 && Math.abs(w - last) > 8) {
      last = w;
      el.replaceChildren(render(w));
    }
  });
  ro.observe(el);
  return { el, dispose: () => ro.disconnect() };
}

// ---------------------------------------------------------------- Pareto
function pareto(ctx: Ctx, models: readonly ModelSummary[], width: number): HTMLElement {
  const W = Math.min(width, 1100);
  const H = W < 640 ? Math.round(W * 0.9) : 440;
  const M = { l: 48, r: 40, t: 20, b: 48 };
  const lat = models.map((m) => Math.max(m.latency_p50_ms, 1));
  const [x0, x1] = logDomain(lat);
  const x = logScale(x0, x1, M.l, W - M.r);
  // Pad the 0-100 domain so points at 0% / 100% don't sit on the axis or its labels.
  const y = linearScale(-6, 104, H - M.b, M.t, 5);
  y.ticks = [0, 20, 40, 60, 80, 100];
  const costs = models.map((m) => m.cost_per_1k_clicks_usd ?? 0).filter((c) => c > 0);
  const maxCost = Math.max(...costs, 1e-9);
  const radius = (m: ModelSummary) =>
    m.cost_per_1k_clicks_usd && m.cost_per_1k_clicks_usd > 0 ? 7 + 13 * Math.sqrt(m.cost_per_1k_clicks_usd / maxCost) : 7;

  const svg = s("svg", {
    viewBox: `0 0 ${W} ${H}`,
    width: W,
    height: H,
    class: "mx-auto block",
    role: "img",
    "aria-label": "Scatter plot of Hit@Box percentage against median latency for each model",
  });

  // grid + axes (recessive)
  for (const t of y.ticks) {
    svg.append(
      s("line", { x1: M.l, x2: W - M.r, y1: y(t), y2: y(t), stroke: "var(--grid)", "stroke-width": 1 }),
      s("text", { x: M.l - 8, y: y(t) + 4, "text-anchor": "end", class: "num", "font-size": 11, fill: "var(--ink-2)" }, `${t}%`),
    );
  }
  // Thin 1-2-5 ticks to powers of ten when they would crowd (narrow screens).
  const xTicks = (W - M.l - M.r) / x.ticks.length < 56 ? x.ticks.filter((t) => Math.log10(t) % 1 === 0) : x.ticks;
  for (const t of xTicks) {
    svg.append(
      s("line", { x1: x(t), x2: x(t), y1: M.t, y2: H - M.b, stroke: "var(--grid)", "stroke-width": 1 }),
      s("text", { x: x(t), y: H - M.b + 18, "text-anchor": "middle", class: "num", "font-size": 11, fill: "var(--ink-2)" }, fmtMs(t)),
    );
  }
  svg.append(
    s("line", { x1: M.l, x2: W - M.r, y1: H - M.b, y2: H - M.b, stroke: "var(--axis)", "stroke-width": 1 }),
    s("text", { x: (M.l + W - M.r) / 2, y: H - 8, "text-anchor": "middle", "font-size": 12, fill: "var(--ink-2)" }, "Median latency (log scale) →"),
    s("text", { x: 14, y: M.t + (H - M.t - M.b) / 2, transform: `rotate(-90 14 ${M.t + (H - M.t - M.b) / 2})`, "text-anchor": "middle", "font-size": 12, fill: "var(--ink-2)" }, "Hit@Box ↑"),
  );

  // frontier
  const pts = models.map((m) => ({ id: m.model_id, latency: Math.max(m.latency_p50_ms, 1), accuracy: m.overall.hit_box_pct, m }));
  const front = paretoFrontier(pts);
  if (front.length > 1) {
    const d = front.map((p, i) => `${i ? "L" : "M"}${x(p.latency).toFixed(1)},${y(p.accuracy).toFixed(1)}`).join(" ");
    svg.append(s("path", { d, fill: "none", stroke: "var(--ink-3)", "stroke-width": 1.5, "stroke-dasharray": "5 4" }));
  }

  // marks: draw larger bubbles first so small ones stay clickable
  const order = [...pts].sort((a, b) => radius(b.m) - radius(a.m));
  const labelBoxes: Array<{ x: number; y: number; w: number }> = [];
  for (const p of order) {
    const m = p.m;
    const cx = x(p.latency);
    const cy = y(p.accuracy);
    const r = radius(m);
    const color = ctx.color(m);
    const g = s("g", {
      class: "cursor-pointer",
      tabindex: 0,
      role: "link",
      "aria-label": `${m.display_name}: ${fmtPct(m.overall.hit_box_pct)} Hit@Box at ${fmtMs(m.latency_p50_ms)} median. Explore its misses.`,
    });
    const mark = m.local_private
      ? s("path", { d: `M${cx},${cy - r * 1.2} L${cx + r * 1.2},${cy} L${cx},${cy + r * 1.2} L${cx - r * 1.2},${cy} Z`, fill: color, "fill-opacity": 0.85, stroke: "var(--surface)", "stroke-width": 2 })
      : s("circle", { cx, cy, r, fill: color, "fill-opacity": 0.85, stroke: "var(--surface)", "stroke-width": 2 });
    // generous invisible hit target
    g.append(s("circle", { cx, cy, r: Math.max(r + 8, 16), fill: "transparent" }), mark);

    // direct label (text ink, never the series color), nudged to avoid collisions
    const text = m.display_name;
    const tw = text.length * 6.6;
    // Candidate spots: right, left, above, below; first one inside the plot without a collision.
    const candidates: Array<[number, number]> = [
      [cx + r + 8, cy + 4],
      [cx - r - 8 - tw, cy + 4],
      [cx - tw / 2, cy - r - 8],
      [cx - tw / 2, cy + r + 16],
    ];
    const fits = ([lx, ly]: [number, number]) =>
      lx >= M.l + 2 &&
      lx + tw <= W - 2 &&
      ly >= M.t &&
      ly <= H - M.b - 4 &&
      !labelBoxes.some((b) => Math.abs(b.y - ly) < 14 && lx < b.x + b.w && lx + tw > b.x);
    const [lx, ly] = candidates.find(fits) ?? candidates[0] ?? [cx, cy];
    labelBoxes.push({ x: lx, y: ly, w: tw });
    g.append(s("text", { x: lx, y: ly, "font-size": 12, fill: "var(--ink)" }, text));

    const tip = () =>
      h(
        "div",
        {},
        h("div", { class: "mb-1 flex items-center gap-2 font-semibold" }, swatch(color), m.display_name),
        h(
          "div",
          { class: "num grid grid-cols-[auto_auto] gap-x-3 text-ink-2" },
          "Hit@Box", h("span", { class: "text-ink" }, fmtPct(m.overall.hit_box_pct)),
          "p50 / p95", h("span", { class: "text-ink" }, `${fmtMs(m.latency_p50_ms)} / ${fmtMs(m.latency_p95_ms)}`),
          "Cost / 1k", h("span", { class: "text-ink" }, fmtUsd(m.cost_per_1k_clicks_usd)),
          "Peak RAM", h("span", { class: "text-ink" }, fmtMb(m.peak_ram_mb)),
          "Runs", h("span", { class: "text-ink" }, m.local_private ? "Local" : "Cloud"),
        ),
      );
    g.addEventListener("pointermove", (e) => showTip(tip(), e.clientX, e.clientY));
    g.addEventListener("pointerleave", hideTip);
    const go = () => {
      hideTip();
      ctx.navigate("explore", { model: m.model_id });
    };
    g.addEventListener("click", go);
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    });
    svg.append(g);
  }

  const legend = h(
    "div",
    { class: "mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-2" },
    ...models.map((m) => h("span", { class: "flex items-center gap-1.5" }, swatch(ctx.color(m)), m.display_name)),
    h("span", { class: "flex items-center gap-1.5" }, shapeIcon("circle"), "cloud (size = cost)"),
    h("span", { class: "flex items-center gap-1.5" }, shapeIcon("diamond"), "local"),
  );
  return h("div", {}, svg, legend, tableFallback(ctx, models));
}

function shapeIcon(kind: "circle" | "diamond"): SVGSVGElement {
  return s(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 12 12", "aria-hidden": "true" },
    kind === "circle"
      ? s("circle", { cx: 6, cy: 6, r: 5, fill: "none", stroke: "var(--ink-2)", "stroke-width": 1.5 })
      : s("path", { d: "M6 0.5 L11.5 6 L6 11.5 L0.5 6 Z", fill: "none", stroke: "var(--ink-2)", "stroke-width": 1.5 }),
  );
}

function tableFallback(ctx: Ctx, models: readonly ModelSummary[]): HTMLElement {
  return h(
    "details",
    { class: "mt-3 text-xs" },
    h("summary", { class: "cursor-pointer text-ink-2" }, "Show as table"),
    h(
      "table",
      { class: "mt-2 w-full text-left" },
      h(
        "thead",
        { class: "text-ink-2" },
        h("tr", {}, ...["Model", "Hit@Box", "p50", "p95", "Cost / 1k", "Peak RAM"].map((t) => h("th", { class: "py-1 pr-4 font-medium" }, t))),
      ),
      h(
        "tbody",
        {},
        ...models.map((m) =>
          h(
            "tr",
            { class: "border-t border-line" },
            h("td", { class: "py-1 pr-4" }, h("span", { class: "flex items-center gap-2" }, swatch(ctx.color(m)), m.display_name)),
            h("td", { class: "num pr-4" }, fmtPct(m.overall.hit_box_pct)),
            h("td", { class: "num pr-4" }, fmtMs(m.latency_p50_ms)),
            h("td", { class: "num pr-4" }, fmtMs(m.latency_p95_ms)),
            h("td", { class: "num pr-4" }, fmtUsd(m.cost_per_1k_clicks_usd)),
            h("td", { class: "num pr-4" }, fmtMb(m.peak_ram_mb)),
          ),
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------- drift
function driftGrid(ctx: Ctx, models: readonly ModelSummary[]): HTMLElement {
  const wrap = h("div", { class: "grid gap-3 sm:grid-cols-2 xl:grid-cols-3" });
  const screen = ctx.bundle.samples[0]?.screen ?? { logical_w: 1470, logical_h: 956 };
  for (const m of models) wrap.append(driftCard(ctx, m, screen.logical_w, screen.logical_h));
  return wrap;
}

function driftCard(ctx: Ctx, m: ModelSummary, SW: number, SH: number): HTMLElement {
  const color = ctx.color(m);
  const PAD = 10;
  const svg = s("svg", {
    viewBox: `${-PAD} ${-PAD} ${SW + PAD * 2} ${SH + PAD * 2}`,
    class: "block h-auto w-full",
    role: "img",
    "aria-label": `Drift vectors for ${m.display_name} over a 3 by 3 screen grid`,
  });
  // screen frame (true logical points: arrows share the screen's own scale)
  svg.append(s("rect", { x: 0, y: 0, width: SW, height: SH, rx: 18, fill: "var(--raised)", stroke: "var(--axis)", "stroke-width": 3 }));
  svg.append(s("rect", { x: SW / 2 - 93, y: 0, width: 186, height: 26, rx: 10, fill: "var(--axis)" })); // notch
  for (const i of [1, 2]) {
    svg.append(
      s("line", { x1: (SW * i) / 3, x2: (SW * i) / 3, y1: 0, y2: SH, stroke: "var(--grid)", "stroke-width": 2, "stroke-dasharray": "10 10" }),
      s("line", { x1: 0, x2: SW, y1: (SH * i) / 3, y2: (SH * i) / 3, stroke: "var(--grid)", "stroke-width": 2, "stroke-dasharray": "10 10" }),
    );
  }
  const marker = `arrow-${m.model_id.replace(/[^a-z0-9]/gi, "-")}`;
  svg.append(
    s(
      "defs",
      {},
      s(
        "marker",
        { id: marker, viewBox: "0 0 10 10", refX: 7, refY: 5, markerWidth: 4, markerHeight: 4, orient: "auto-start-reverse" },
        s("path", { d: "M0,0 L10,5 L0,10 z", fill: color }),
      ),
    ),
  );
  for (const c of m.drift_grid_3x3) {
    const cx = ((c.col + 0.5) * SW) / 3;
    const cy = ((c.row + 0.5) * SH) / 3;
    svg.append(s("circle", { cx, cy, r: 7, fill: "var(--ink-3)" }));
    if (c.mean_dx_pt === null || c.mean_dy_pt === null || c.count === 0) {
      svg.append(s("text", { x: cx, y: cy + 36, "text-anchor": "middle", "font-size": 26, fill: "var(--ink-3)" }, "no data"));
      continue;
    }
    const len = Math.hypot(c.mean_dx_pt, c.mean_dy_pt);
    const ex = Math.min(Math.max(cx + c.mean_dx_pt, 0), SW);
    const ey = Math.min(Math.max(cy + c.mean_dy_pt, 0), SH);
    if (len >= 12) {
      svg.append(
        s("line", { x1: cx, y1: cy, x2: ex, y2: ey, stroke: "var(--surface)", "stroke-width": 16, "stroke-linecap": "round" }),
        s("line", { x1: cx, y1: cy, x2: ex, y2: ey, stroke: color, "stroke-width": 9, "stroke-linecap": "round", "marker-end": `url(#${marker})` }),
      );
    }
    svg.append(
      s(
        "text",
        { x: cx, y: cy + (c.mean_dy_pt < 0 ? 44 : -22), "text-anchor": "middle", class: "num", "font-size": 30, fill: "var(--ink-2)" },
        len < 0.5 ? "0 pt" : fmtPt(len),
      ),
    );
    const hit = s("rect", { x: (c.col * SW) / 3, y: (c.row * SH) / 3, width: SW / 3, height: SH / 3, fill: "transparent" });
    hit.addEventListener("pointermove", (e) =>
      showTip(
        h(
          "div",
          {},
          h("div", { class: "font-semibold" }, `${m.display_name} · ${["top", "middle", "bottom"][c.row]} ${["left", "centre", "right"][c.col]}`),
          h("div", { class: "num" }, `dx ${signedPt(c.mean_dx_pt)} · dy ${signedPt(c.mean_dy_pt)}`),
          h("div", { class: "num text-ink-2" }, `${c.count} tasks`),
        ),
        e.clientX,
        e.clientY,
      ),
    );
    hit.addEventListener("pointerleave", hideTip);
    svg.append(hit);
  }
  const o = m.overall;
  return h(
    "figure",
    { class: "panel flex flex-col gap-2 p-3" },
    h(
      "figcaption",
      { class: "flex items-center gap-2 text-[13px]" },
      swatch(color),
      h("span", { class: "font-medium" }, m.display_name),
      h(
        "span",
        { class: "num ml-auto text-[11px] text-ink-2" },
        o.mean_dx_pt === null || o.mean_dy_pt === null ? "no points" : `mean dx ${signedPt(o.mean_dx_pt)} · dy ${signedPt(o.mean_dy_pt)}`,
      ),
    ),
    svg,
  );
}

function signedPt(v: number | null): string {
  if (v === null) return "–";
  const r = Math.abs(v) < 10 ? v.toFixed(1) : String(Math.round(v));
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${r.replace("-", "")} pt`;
}
