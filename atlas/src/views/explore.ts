import type { Sample, ScoredPrediction } from "../generated/bundle.ts";
import { matchesQuickFilter, matchesSearch, QUICK_FILTERS, type QuickFilter } from "../lib/filters.ts";
import { type Ctx, shownModels, type View } from "../store.ts";
import { fmtMs, fmtPct, fmtPt, h, swatch } from "../ui.ts";
import { Stage, type StageMark, truncate } from "./stage.ts";

const STATUS_TEXT: Record<ScoredPrediction["parse_status"], string> = {
  ok: "ok",
  out_of_bounds: "off-screen",
  parse_error: "unparseable",
  refused: "refused",
  timeout: "timeout",
};

export function exploreView(ctx: Ctx, initial: URLSearchParams): View {
  const { bundle } = ctx;
  const el = h("div", { class: "grid gap-4 lg:grid-cols-[minmax(300px,360px)_1fr]" });
  el.dataset.keepAlive = "1";

  let params = initial;
  const preds = (id: string) => bundle.predictions_by_sample[id] ?? {};

  // ---------- controls ----------
  const search = h("input", {
    type: "search",
    placeholder: "Search instruction, app, tag, id…",
    "aria-label": "Search tasks",
    class:
      "w-full rounded-md border border-line bg-surface px-3 py-2 text-sm placeholder:text-ink-3 focus:outline-none focus-visible:outline-2",
  });
  const quickRow = h("div", { class: "flex flex-wrap gap-1.5", role: "group", "aria-label": "Quick filters" });
  const tagSelect = h("select", {
    "aria-label": "Filter by tag",
    class: "min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1.5 text-xs text-ink-2",
  });
  const appSelect = h("select", {
    "aria-label": "Filter by app",
    class: "min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1.5 text-xs text-ink-2",
  });
  const tags = [...new Set(bundle.samples.flatMap((s) => s.tags))].sort();
  const apps = [...new Set(bundle.samples.map((s) => s.app_name))].sort();
  tagSelect.append(h("option", { value: "" }, "All tags"), ...tags.map((t) => h("option", { value: t }, t)));
  appSelect.append(h("option", { value: "" }, "All apps"), ...apps.map((a) => h("option", { value: a }, a)));
  const modelPill = h("div");
  const count = h("div", { class: "num text-[11px] text-ink-3", "aria-live": "polite" });
  const list = h("ol", {
    class: "flex flex-col gap-px overflow-y-auto rounded-lg border border-line bg-line",
    "aria-label": "Tasks",
  });
  list.style.maxHeight = "calc(100vh - 290px)";
  list.style.minHeight = "240px";

  const sidebar = h(
    "aside",
    { class: "order-2 flex min-w-0 flex-col gap-2.5 lg:order-1" },
    search,
    quickRow,
    h("div", { class: "flex gap-2" }, tagSelect, appSelect),
    modelPill,
    count,
    list,
  );

  // ---------- main ----------
  const stage = new Stage();
  const modelRow = h("div", { class: "flex flex-wrap items-center gap-1.5", role: "group", "aria-label": "Models shown" });
  const tools = h("div", { class: "ml-auto flex flex-wrap gap-1.5" });
  const instruction = h("h1", { class: "text-lg font-semibold leading-snug sm:text-xl" });
  const metaRow = h("div", { class: "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2" });
  const table = h("div", { class: "overflow-x-auto" });
  const main = h(
    "section",
    { class: "order-1 flex min-w-0 flex-col gap-3 lg:order-2" },
    h("div", { class: "flex flex-wrap items-center gap-2" }, modelRow, tools),
    stage.el,
    h("div", { class: "flex flex-col gap-1.5" }, instruction, metaRow),
    h("div", { class: "panel" }, table),
  );
  el.append(sidebar, main);

  const toolBtn = (text: string, title: string, onClick: () => void, pressed?: () => boolean) => {
    const b = h("button", { type: "button", class: "chip", title }, text);
    const sync = () => pressed && b.setAttribute("aria-pressed", String(pressed()));
    b.addEventListener("click", () => {
      onClick();
      sync();
    });
    sync();
    return b;
  };
  tools.append(
    toolBtn("Fit", "Fit screenshot (double-click also toggles)", () => stage.fit()),
    toolBtn("Zoom to target", "Zoom onto the ground-truth box", () => stage.zoomToTarget()),
    toolBtn("4× loupe", "Magnifier under the pointer", () => (stage.loupeOn = !stage.loupeOn), () => stage.loupeOn),
    toolBtn(
      "Labels",
      "Name labels next to each crosshair",
      () => {
        stage.labelsOn = !stage.labelsOn;
        stage.setMarks(marks());
      },
      () => stage.labelsOn,
    ),
  );

  // ---------- state helpers ----------
  const qf = (): QuickFilter => {
    const f = params.get("f");
    return QUICK_FILTERS.some((q) => q.id === f) ? (f as QuickFilter) : "all";
  };
  const update = (patch: Record<string, string | undefined>) => {
    const next: Record<string, string | undefined> = Object.fromEntries(params.entries());
    Object.assign(next, patch);
    ctx.navigate("explore", next);
  };

  function filtered(): Sample[] {
    const shown = shownModels(ctx);
    const q = params.get("q") ?? "";
    const tag = params.get("tag") ?? "";
    const app = params.get("app") ?? "";
    const focus = params.get("model");
    let out = bundle.samples.filter(
      (s) =>
        (!tag || (s.tags as string[]).includes(tag)) &&
        (!app || s.app_name === app) &&
        matchesSearch(s, q) &&
        matchesQuickFilter(qf(), s, preds(s.id), shown),
    );
    if (focus) {
      // "Top misses" of one model (entered from the Frontier chart): worst first.
      out = out
        .filter((s) => {
          const p = preds(s.id)[focus];
          return p && !p.hit_box;
        })
        .sort((a, b) => {
          const da = preds(a.id)[focus]?.miss_edge_pt ?? Number.POSITIVE_INFINITY;
          const db = preds(b.id)[focus]?.miss_edge_pt ?? Number.POSITIVE_INFINITY;
          return db - da;
        });
    }
    return out;
  }

  function marks(): StageMark[] {
    const id = params.get("id");
    const p = id ? preds(id) : {};
    return shownModels(ctx).flatMap((m) => {
      const pred = p[m.model_id];
      return pred ? [{ model: m, color: ctx.color(m), pred }] : [];
    });
  }

  // ---------- renderers ----------
  function renderControls(): void {
    if (document.activeElement !== search) search.value = params.get("q") ?? "";
    tagSelect.value = params.get("tag") ?? "";
    appSelect.value = params.get("app") ?? "";
    quickRow.replaceChildren(
      ...QUICK_FILTERS.map((f) => {
        const b = h("button", { type: "button", class: "chip", title: f.help, "aria-pressed": String(qf() === f.id) }, f.label);
        b.addEventListener("click", () => update({ f: f.id === "all" ? undefined : f.id }));
        return b;
      }),
    );
    const focus = params.get("model");
    const fm = focus ? ctx.model(focus) : undefined;
    modelPill.replaceChildren();
    if (fm) {
      const b = h(
        "button",
        { type: "button", class: "chip", "aria-pressed": "true", title: "Clear model focus" },
        swatch(ctx.color(fm)),
        `Misses of ${fm.display_name}, worst first`,
        h("span", { "aria-hidden": "true", class: "text-ink-3" }, "×"),
      );
      b.addEventListener("click", () => update({ model: undefined }));
      modelPill.append(b);
    }
  }

  function renderModels(): void {
    modelRow.replaceChildren(
      ...bundle.models.map((m) => {
        const on = ctx.enabled.has(m.model_id);
        const b = h(
          "button",
          {
            type: "button",
            class: "chip",
            "aria-pressed": String(on),
            title: `${m.display_name}: Hit@Box ${fmtPct(m.overall.hit_box_pct)} overall (${m.local_private ? "local" : "cloud"})`,
          },
          swatch(ctx.color(m)),
          m.display_name,
          h("span", { class: "num text-ink-3" }, fmtPct(m.overall.hit_box_pct, 0)),
        );
        b.addEventListener("click", () => {
          const next = new Set(ctx.enabled);
          if (on) next.delete(m.model_id);
          else next.add(m.model_id);
          ctx.setEnabled(next);
          renderModels();
          renderList();
          renderSample();
        });
        return b;
      }),
    );
  }

  let current: Sample[] = [];
  function renderList(): void {
    current = filtered();
    const id = params.get("id");
    count.textContent = `${current.length} of ${bundle.samples.length} tasks`;
    const shown = shownModels(ctx);
    const frag = document.createDocumentFragment();
    for (const s of current) {
      const p = preds(s.id);
      const dots = h(
        "span",
        { class: "flex flex-none gap-0.5", "aria-hidden": "true" },
        ...shown.map((m) => {
          const pr = p[m.model_id];
          const d = h("span", { class: "inline-block h-2 w-2 rounded-[2px]" });
          const c = ctx.color(m);
          if (pr?.hit_box) d.style.background = c;
          else d.style.boxShadow = `inset 0 0 0 1.5px ${c}`;
          return d;
        }),
      );
      const hits = shown.filter((m) => p[m.model_id]?.hit_box).length;
      const li = h(
        "li",
        {},
        h(
          "button",
          {
            type: "button",
            class: `flex w-full flex-col gap-1 px-3 py-2 text-left transition-colors ${
              s.id === id ? "bg-raised" : "bg-surface hover:bg-raised"
            }`,
            "aria-current": s.id === id ? "true" : null,
            "data-id": s.id,
            "aria-label": `${s.instruction}. ${hits} of ${shown.length} models hit.`,
          },
          h("span", { class: "line-clamp-2 text-[13px] leading-snug" }, s.instruction),
          h(
            "span",
            { class: "flex items-center gap-2 text-[11px] text-ink-3" },
            h("span", { class: "num" }, s.id),
            h("span", { class: "truncate" }, `${s.app_name} · ${s.theme}`),
            h("span", { class: "ml-auto" }, dots),
          ),
        ),
      );
      frag.append(li);
    }
    list.replaceChildren(frag);
    if (current.length === 0) {
      list.append(h("li", { class: "bg-surface px-3 py-6 text-center text-xs text-ink-2" }, "No tasks match these filters."));
    }
    list.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }

  function renderSample(): void {
    let id = params.get("id");
    if (!id || !ctx.sampleById.has(id)) {
      id = current[0]?.id ?? bundle.samples[0]?.id ?? null;
      if (id) params.set("id", id);
    }
    const s = id ? ctx.sampleById.get(id) : undefined;
    if (!s) return;
    stage.setSample(s, ctx.imageUrl(s), marks());

    instruction.textContent = s.instruction;
    const [x1, y1, x2, y2] = s.target.bbox_logical;
    metaRow.replaceChildren(
      h("span", { class: "num" }, s.id),
      h("span", {}, `${s.app_name} · ${s.app_family} · ${s.theme}`),
      h("span", {}, `target: ${s.target.role}${s.target.label ? ` “${s.target.label}”` : ""}`),
      h("span", { class: "num" }, `${(x2 - x1).toFixed(0)}×${(y2 - y1).toFixed(0)} pt`),
      ...s.tags.map((t) => {
        const b = h("button", { type: "button", class: "chip !py-0.5", title: `Show only ${t}` }, t);
        b.addEventListener("click", () => update({ tag: t, id: s.id }));
        return b;
      }),
    );

    const p = preds(s.id);
    const rows = shownModels(ctx).map((m) => {
      const pr = p[m.model_id];
      const ok = pr?.hit_box ?? false;
      const verdict = !pr
        ? "no prediction"
        : pr.hit_box
          ? "Hit"
          : pr.parse_status === "ok"
            ? "Miss"
            : `Miss (${STATUS_TEXT[pr.parse_status]})`;
      return h(
        "tr",
        { class: "border-t border-line" },
        h("td", { class: "py-2 pl-3 pr-2" }, h("span", { class: "flex items-center gap-2" }, swatch(ctx.color(m)), m.display_name)),
        h("td", { class: `px-2 ${ok ? "status-ok" : "status-bad"}` }, `${ok ? "✓" : "✕"} ${verdict}`),
        h("td", { class: "num px-2 text-right" }, pr ? (pr.hit_box ? "0" : fmtPt(pr.miss_edge_pt)) : "–"),
        h("td", { class: "num px-2 text-right" }, fmtPt(pr?.miss_center_pt)),
        h("td", { class: "num px-2 text-right" }, fmtMs(pr?.latency_ms)),
        h(
          "td",
          { class: "num max-w-[360px] px-2 pr-3 text-[11px] text-ink-2", title: pr?.raw_output ?? "" },
          h("span", { class: "line-clamp-2 break-all" }, truncate(pr?.raw_output ?? "", 220)),
        ),
      );
    });
    table.replaceChildren(
      h(
        "table",
        { class: "w-full min-w-[640px] text-xs" },
        h(
          "thead",
          { class: "text-left text-[11px] text-ink-2" },
          h(
            "tr",
            {},
            h("th", { class: "py-2 pl-3 pr-2 font-medium" }, "Model"),
            h("th", { class: "px-2 font-medium" }, "Result"),
            h("th", { class: "px-2 text-right font-medium", title: "Distance from the click to the nearest edge of the target box" }, "Edge miss"),
            h("th", { class: "px-2 text-right font-medium", title: "Distance from the click to the centre of the target box" }, "Centre dist."),
            h("th", { class: "px-2 text-right font-medium" }, "Latency"),
            h("th", { class: "px-2 pr-3 font-medium" }, "Raw output"),
          ),
        ),
        h("tbody", {}, ...rows),
      ),
    );
    if (rows.length === 0) table.append(h("p", { class: "p-4 text-xs text-ink-2" }, "Turn on at least one model above."));
  }

  function renderAll(): void {
    renderControls();
    renderModels();
    renderList();
    renderSample();
  }

  // ---------- events ----------
  let searchTimer = 0;
  search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => update({ q: search.value || undefined }), 150);
  });
  tagSelect.addEventListener("change", () => update({ tag: tagSelect.value || undefined }));
  appSelect.addEventListener("change", () => update({ app: appSelect.value || undefined }));
  list.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-id]");
    if (btn?.dataset.id) update({ id: btn.dataset.id });
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const step = e.key === "j" || e.key === "ArrowDown" ? 1 : e.key === "k" || e.key === "ArrowUp" ? -1 : 0;
    if (step) {
      const i = current.findIndex((s) => s.id === params.get("id"));
      const next = current[Math.min(Math.max(i + step, 0), current.length - 1)];
      if (next) {
        e.preventDefault();
        update({ id: next.id });
      }
    } else if (e.key === "z") stage.zoomToTarget();
    else if (e.key === "f") stage.fit();
  };
  document.addEventListener("keydown", onKey);
  el.addEventListener("rs:params", (e) => {
    const prevId = params.get("id");
    params = (e as CustomEvent<URLSearchParams>).detail;
    renderControls();
    renderList();
    if (params.get("id") !== prevId || !params.get("id")) renderSample();
  });

  renderAll();
  return {
    el,
    dispose: () => {
      stage.dispose();
      document.removeEventListener("keydown", onKey);
    },
  };
}
