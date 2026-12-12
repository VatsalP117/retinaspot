import type { ModelSummary, SliceMetrics } from "../generated/bundle.ts";
import type { Ctx, View } from "../store.ts";
import { fmtMb, fmtMs, fmtPct, fmtPt, fmtUsd, h, hideTip, showTip, signed, swatch } from "../ui.ts";

const TAG_ORDER = [
  "icon-only",
  "micro-target",
  "dense-grid",
  "relative-spatial",
  "overlapping-modal",
  "dark-low-contrast",
  "multi-window",
  "native-appkit",
  "electron-web",
];

const TAG_HELP: Record<string, string> = {
  "icon-only": "Target has no visible text.",
  "micro-target": "Target under 576 pt² or under 20 pt on its shortest side.",
  "dense-grid": "Target sits in a dense grid of look-alike cells.",
  "relative-spatial": "Instruction locates the target relative to other elements.",
  "overlapping-modal": "A modal, popover or menu covers part of the window.",
  "dark-low-contrast": "Dark theme and target contrast below WCAG 4.5:1.",
  "multi-window": "More than one window on screen.",
  "native-appkit": "Native macOS AppKit app (harvested).",
  "electron-web": "Web or Electron-style app (rendered fixture).",
};

type Col = {
  key: string;
  label: string;
  title: string;
  value: (m: ModelSummary, slice: SliceMetrics) => number | null;
  fmt: (v: number | null) => string;
  better: "high" | "low";
};

export function leaderboardView(ctx: Ctx, initial: URLSearchParams): View {
  const { bundle } = ctx;
  let params = initial;
  const el = h("div", { class: "flex flex-col gap-5" });
  el.dataset.keepAlive = "1";

  const tags = TAG_ORDER.filter((t) => bundle.models.some((m) => m.slices[t]?.count));
  const tagCount = (t: string) => bundle.models[0]?.slices[t]?.count ?? 0;

  const cols: Col[] = [
    { key: "hit", label: "Hit@Box", title: "Clicks inside the target box", value: (_, s) => s.hit_box_pct, fmt: (v) => fmtPct(v), better: "high" },
    { key: "tol4", label: "+4 pt", title: "Within 4 pt of the box edge", value: (_, s) => s.hit_tol_4pt_pct, fmt: (v) => fmtPct(v), better: "high" },
    { key: "tol8", label: "+8 pt", title: "Within 8 pt of the box edge", value: (_, s) => s.hit_tol_8pt_pct, fmt: (v) => fmtPct(v), better: "high" },
    { key: "edge", label: "Median miss", title: "Median distance to the box edge, misses with a point only", value: (_, s) => s.median_miss_edge_pt, fmt: fmtPt, better: "low" },
    { key: "p50", label: "p50 latency", title: "Median end-to-end latency", value: (m) => m.latency_p50_ms, fmt: fmtMs, better: "low" },
    { key: "p95", label: "p95 latency", title: "95th percentile latency", value: (m) => m.latency_p95_ms, fmt: fmtMs, better: "low" },
    { key: "cost", label: "Cost / 1k", title: "USD per 1,000 clicks (cloud list prices)", value: (m) => m.cost_per_1k_clicks_usd, fmt: fmtUsd, better: "low" },
    { key: "ram", label: "Peak RAM", title: "Peak resident memory (local models)", value: (m) => m.peak_ram_mb, fmt: fmtMb, better: "low" },
    { key: "parse", label: "Unparsed", title: "Answers with no usable point (parse error, refusal, timeout)", value: (_, s) => s.parse_failure_pct, fmt: (v) => fmtPct(v), better: "low" },
  ];

  const chips = h("div", { class: "flex flex-wrap gap-1.5", role: "group", "aria-label": "Slice by tag" });
  const tableWrap = h("div", { class: "panel overflow-x-auto" });
  const heatWrap = h("div", { class: "panel overflow-x-auto p-4" });
  const intro = h("p", { class: "max-w-3xl text-sm text-ink-2" });

  el.append(
    h(
      "div",
      { class: "flex flex-col gap-2" },
      h("h1", { class: "text-lg font-semibold" }, "Slice-by-slice collapse"),
      intro,
    ),
    chips,
    tableWrap,
    h(
      "div",
      { class: "flex flex-col gap-2" },
      h("h2", { class: "text-sm font-semibold" }, "Where each model collapses"),
      h(
        "p",
        { class: "text-xs text-ink-2" },
        "Hit@Box on each tag minus the model's overall Hit@Box, in percentage points. Blue: better than its overall score; red: worse. Click a cell to explore those tasks.",
      ),
      heatWrap,
    ),
  );

  function render(): void {
    const tag = params.get("tag") ?? "";
    const sortKey = params.get("sort") ?? "hit";
    const sortDir = params.get("dir") === "asc" ? 1 : -1;
    const sliceOf = (m: ModelSummary): SliceMetrics | null => (tag ? (m.slices[tag] ?? null) : m.overall);

    intro.textContent = tag
      ? `Showing the ${tag} slice (${tagCount(tag)} tasks): ${TAG_HELP[tag] ?? ""} The Δ column is the drop from each model's overall Hit@Box.`
      : `Overall scores on ${bundle.samples.length} tasks. Pick a tag to see how far each model falls on that failure mode.`;

    chips.replaceChildren(
      ...["", ...tags].map((t) => {
        const b = h(
          "button",
          { type: "button", class: "chip", "aria-pressed": String(t === tag), title: t ? TAG_HELP[t] : "All tasks" },
          t || "Overall",
          h("span", { class: "num text-ink-3" }, String(t ? tagCount(t) : bundle.samples.length)),
        );
        b.addEventListener("click", () => ctx.navigate("leaderboard", { tag: t || undefined, sort: params.get("sort") ?? undefined, dir: params.get("dir") ?? undefined }));
        return b;
      }),
    );

    const col = cols.find((c) => c.key === sortKey) ?? cols[0];
    const rows = [...bundle.models].sort((a, b) => {
      if (!col) return 0;
      const sa = sliceOf(a);
      const sb = sliceOf(b);
      const va = sa ? col.value(a, sa) : null;
      const vb = sb ? col.value(b, sb) : null;
      if (va === null) return 1;
      if (vb === null) return -1;
      return (va - vb) * sortDir;
    });

    const th = (c: Col) => {
      const active = c.key === sortKey;
      const b = h(
        "button",
        { type: "button", class: `inline-flex items-center gap-1 ${active ? "text-ink" : ""}`, title: c.title },
        c.label,
        active ? h("span", { "aria-hidden": "true" }, sortDir === -1 ? "↓" : "↑") : null,
      );
      b.addEventListener("click", () => {
        const dir = active ? (sortDir === -1 ? "asc" : "desc") : c.better === "high" ? "desc" : "asc";
        ctx.navigate("leaderboard", { tag: tag || undefined, sort: c.key, dir });
      });
      return h("th", { class: "px-3 py-2 text-right font-medium", "aria-sort": active ? (sortDir === -1 ? "descending" : "ascending") : null }, b);
    };

    const best = (c: Col) => {
      const vals = rows.flatMap((m) => {
        const s = sliceOf(m);
        const v = s ? c.value(m, s) : null;
        return v === null ? [] : [v];
      });
      if (vals.length < 2) return null;
      return c.better === "high" ? Math.max(...vals) : Math.min(...vals);
    };
    const bests = new Map(cols.map((c) => [c.key, best(c)]));

    tableWrap.replaceChildren(
      h(
        "table",
        { class: "w-full min-w-[900px] text-[13px]" },
        h(
          "thead",
          { class: "text-[11px] text-ink-2" },
          h(
            "tr",
            {},
            h("th", { class: "py-2 pl-4 pr-3 text-left font-medium" }, "Model"),
            h("th", { class: "px-3 text-left font-medium" }, "Runs"),
            ...(tag ? [h("th", { class: "px-3 text-right font-medium", title: "Overall Hit@Box → this slice" }, "Overall → slice"), h("th", { class: "px-3 text-right font-medium" }, "Δ")] : []),
            ...cols.map(th),
          ),
        ),
        h(
          "tbody",
          {},
          ...rows.map((m) => {
            const s = sliceOf(m);
            const delta = s && tag ? s.hit_box_pct - m.overall.hit_box_pct : null;
            return h(
              "tr",
              { class: "border-t border-line hover:bg-raised" },
              h(
                "td",
                { class: "py-2.5 pl-4 pr-3" },
                h(
                  "button",
                  {
                    type: "button",
                    class: "flex items-center gap-2 text-left hover:underline",
                    title: `Explore ${m.display_name}'s misses`,
                    onclick: () => ctx.navigate("explore", { model: m.model_id, tag: tag || undefined }),
                  },
                  swatch(ctx.color(m)),
                  m.display_name,
                ),
              ),
              h("td", { class: "px-3 text-xs text-ink-2" }, m.local_private ? "Local" : "Cloud"),
              ...(tag
                ? [
                    h("td", { class: "num px-3 text-right text-ink-2" }, s ? `${fmtPct(m.overall.hit_box_pct)} → ${fmtPct(s.hit_box_pct)}` : "–"),
                    h(
                      "td",
                      { class: `num px-3 text-right ${delta === null ? "" : delta < -0.05 ? "status-bad" : delta > 0.05 ? "status-ok" : "text-ink-2"}` },
                      delta === null ? "–" : `${delta < -0.05 ? "▼" : delta > 0.05 ? "▲" : ""} ${signed(delta)}`,
                    ),
                  ]
                : []),
              ...cols.map((c) => {
                const v = s ? c.value(m, s) : null;
                const isBest = v !== null && bests.get(c.key) === v;
                return h("td", { class: `num px-3 text-right ${isBest ? "font-semibold text-ink" : "text-ink-2"}` }, c.fmt(v), isBest ? h("span", { class: "sr-only" }, " (best)") : null);
              }),
            );
          }),
        ),
      ),
    );

    renderHeatmap();
  }

  function renderHeatmap(): void {
    const css = getComputedStyle(document.documentElement);
    const neg = css.getPropertyValue("--div-neg").trim();
    const mid = css.getPropertyValue("--div-mid").trim();
    const pos = css.getPropertyValue("--div-pos").trim();
    const deltas = bundle.models.flatMap((m) => tags.map((t) => (m.slices[t] ? m.slices[t].hit_box_pct - m.overall.hit_box_pct : 0)));
    const maxAbs = Math.max(10, ...deltas.map(Math.abs));

    const grid = h("div", { class: "grid gap-[2px] text-[11px]" });
    grid.style.gridTemplateColumns = `minmax(150px, 220px) repeat(${tags.length}, minmax(64px, 1fr))`;
    grid.append(h("div"));
    for (const t of tags) grid.append(h("div", { class: "px-1 pb-1 text-center text-ink-2", title: TAG_HELP[t] }, t));
    for (const m of bundle.models) {
      grid.append(h("div", { class: "flex items-center gap-2 pr-2" }, swatch(ctx.color(m)), h("span", { class: "truncate" }, m.display_name)));
      for (const t of tags) {
        const s = m.slices[t];
        if (!s || s.count === 0) {
          grid.append(h("div", { class: "hatch h-9 rounded-[3px]", title: "No tasks" }));
          continue;
        }
        const d = s.hit_box_pct - m.overall.hit_box_pct;
        const a = Math.min(Math.abs(d) / maxAbs, 1);
        const bg = mix(mid, d < 0 ? neg : pos, a);
        const ink = a > 0.55 ? "#ffffff" : "var(--ink)";
        const cell = h(
          "button",
          {
            type: "button",
            class: "num h-9 rounded-[3px] text-center transition-[outline] hover:outline-2 hover:outline-[var(--ink)]",
            "aria-label": `${m.display_name}, ${t}: ${fmtPct(s.hit_box_pct)} (${signed(d)} points vs overall)`,
          },
          signed(d, 0),
        );
        cell.style.background = bg;
        cell.style.color = ink;
        cell.addEventListener("pointermove", (e) =>
          showTip(
            h(
              "div",
              {},
              h("div", { class: "font-semibold" }, `${m.display_name} · ${t}`),
              h("div", { class: "num" }, `${fmtPct(m.overall.hit_box_pct)} overall → ${fmtPct(s.hit_box_pct)} (${signed(d)} pts)`),
              h("div", { class: "num text-ink-2" }, `${s.count} tasks · median miss ${fmtPt(s.median_miss_edge_pt)}`),
            ),
            e.clientX,
            e.clientY,
          ),
        );
        cell.addEventListener("pointerleave", hideTip);
        cell.addEventListener("click", () => {
          hideTip();
          ctx.navigate("explore", { model: m.model_id, tag: t });
        });
        grid.append(cell);
      }
    }
    const legend = h(
      "div",
      { class: "mt-3 flex items-center gap-2 text-[11px] text-ink-2" },
      h("span", { class: "num" }, `−${Math.round(maxAbs)}`),
      (() => {
        const bar = h("span", { class: "inline-block h-2 w-40 rounded-sm", "aria-hidden": "true" });
        bar.style.background = `linear-gradient(90deg, ${neg}, ${mid}, ${pos})`;
        return bar;
      })(),
      h("span", { class: "num" }, `+${Math.round(maxAbs)} pts vs overall`),
      h("span", { class: "hatch ml-4 inline-block h-3 w-5 rounded-sm" }),
      "no tasks",
    );
    heatWrap.replaceChildren(grid, legend);
  }

  el.addEventListener("rs:params", (e) => {
    params = (e as CustomEvent<URLSearchParams>).detail;
    render();
  });
  render();
  return { el, dispose: hideTip };
}

/** Linear blend of two #rrggbb colors (t = 0 -> a, 1 -> b). */
function mix(a: string, b: string, t: number): string {
  const pa = Number.parseInt(a.slice(1), 16);
  const pb = Number.parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
