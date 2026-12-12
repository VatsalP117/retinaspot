import type { Sample } from "../generated/bundle.ts";
import { type Attempt, humanLine, type Line, modelLine, pickRound, rank, ROUND_SIZE, scoreAttempt } from "../lib/arena.ts";
import type { Ctx, View } from "../store.ts";
import { fmtMs, fmtPt, h, swatch } from "../ui.ts";

const FEEDBACK_MS = 550;

export function arenaView(ctx: Ctx, params: URLSearchParams): View {
  const el = h("div", { class: "mx-auto flex max-w-[1280px] flex-col gap-4" });
  let disposed = false;
  let timers: number[] = [];
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));

  const seedParam = Number(params.get("seed"));
  const freshSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? Date.now();

  function intro(): void {
    el.replaceChildren(
      h(
        "section",
        { class: "panel mx-auto mt-6 flex max-w-xl flex-col gap-4 p-6 sm:p-8" },
        h("h1", { class: "text-xl font-semibold" }, "Human vs VLM: speed-click challenge"),
        h(
          "p",
          { class: "text-sm leading-6 text-ink-2" },
          `${ROUND_SIZE} real benchmark tasks. Read the instruction, then click the control it describes as fast as you can. The clock starts when the screenshot appears. You're scored exactly like the models: a hit means inside the target box, misses are measured in points to its edge.`,
        ),
        h(
          "ul",
          { class: "num grid grid-cols-3 gap-2 text-center text-xs text-ink-2" },
          h("li", { class: "rounded-md bg-raised p-2" }, h("div", { class: "text-lg text-ink" }, String(ROUND_SIZE)), "tasks"),
          h("li", { class: "rounded-md bg-raised p-2" }, h("div", { class: "text-lg text-ink" }, String(ctx.bundle.models.length)), "models to beat"),
          h("li", { class: "rounded-md bg-raised p-2" }, h("div", { class: "text-lg text-ink" }, "0"), "logins"),
        ),
        h("p", { class: "text-xs text-ink-3" }, "Works best on a laptop or desktop screen. Nothing leaves your browser."),
        (() => {
          const b = h("button", { type: "button", class: "rounded-md bg-[var(--focus)] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110" }, "Start");
          b.addEventListener("click", () => start(Number.isFinite(seedParam) && seedParam > 0 ? seedParam : freshSeed()));
          return b;
        })(),
      ),
    );
  }

  function start(seed: number): void {
    const tasks = pickRound(ctx.bundle.samples, seed);
    // Warm the cache so image decode doesn't count against the player.
    const images = tasks.map((s) => {
      const img = new Image();
      img.src = ctx.imageUrl(s);
      return img;
    });
    const attempts: Attempt[] = [];

    const progress = h("div", { class: "num text-xs text-ink-2" });
    const instruction = h("h2", { class: "text-base font-semibold leading-snug sm:text-lg", "aria-live": "assertive" });
    const skip = h("button", { type: "button", class: "chip ml-auto" }, "Skip");
    const stageBox = h("div", { class: "relative mx-auto w-full overflow-hidden rounded-lg border border-line bg-black" });
    const overlay = h("div", { class: "pointer-events-none absolute inset-0" });
    el.replaceChildren(
      h("div", { class: "flex items-center gap-3" }, progress, skip),
      h("div", { class: "panel px-4 py-3" }, instruction),
      stageBox,
    );

    let i = 0;
    let shownAt = 0;
    let locked = true;

    const show = async () => {
      const s = tasks[i];
      const img = images[i];
      if (!s || !img) return finish(seed, tasks, attempts);
      locked = true;
      progress.textContent = `Task ${i + 1} / ${tasks.length}`;
      instruction.textContent = s.instruction;
      try {
        await img.decode();
      } catch {
        /* show anyway */
      }
      if (disposed) return;
      img.className = "block h-auto w-full cursor-crosshair select-none";
      img.draggable = false;
      img.alt = `Screenshot for: ${s.instruction}`;
      stageBox.style.maxWidth = `calc((100vh - 220px) * ${s.screen.logical_w / s.screen.logical_h})`;
      overlay.replaceChildren();
      stageBox.replaceChildren(img, overlay);
      requestAnimationFrame(() => {
        shownAt = performance.now();
        locked = false;
      });
    };

    const record = (s: Sample, point: [number, number] | null, ms: number | null) => {
      locked = true;
      const a = scoreAttempt(s, point, ms);
      attempts.push(a);
      feedback(overlay, s, a);
      later(() => {
        i++;
        void show();
      }, FEEDBACK_MS);
    };

    stageBox.addEventListener("pointerdown", (e) => {
      const s = tasks[i];
      if (locked || !s || e.button !== 0) return;
      const ms = performance.now() - shownAt;
      const r = stageBox.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * s.screen.logical_w;
      const py = ((e.clientY - r.top) / r.height) * s.screen.logical_h;
      record(s, [px, py], ms);
    });
    skip.addEventListener("click", () => {
      const s = tasks[i];
      if (!locked && s) record(s, null, null);
    });
    void show();
  }

  function feedback(overlay: HTMLElement, s: Sample, a: Attempt): void {
    const { logical_w: W, logical_h: H } = s.screen;
    const [x1, y1, x2, y2] = s.target.bbox_logical;
    const box = h("div", { class: "absolute rounded-[2px]" });
    Object.assign(box.style, {
      left: `${(x1 / W) * 100}%`,
      top: `${(y1 / H) * 100}%`,
      width: `${((x2 - x1) / W) * 100}%`,
      height: `${((y2 - y1) / H) * 100}%`,
      outline: `2px solid ${a.hit ? "var(--good)" : "var(--critical)"}`,
      outlineOffset: "2px",
      boxShadow: "0 0 0 9999px rgba(0,0,0,0.35)",
    });
    const badge = h(
      "div",
      { class: `num absolute left-1/2 top-3 -translate-x-1/2 rounded-md bg-black/80 px-3 py-1.5 text-sm font-semibold ${a.hit ? "status-ok" : "status-bad"}` },
      a.point === null ? "✕ Skipped" : a.hit ? `✓ Hit · ${fmtMs(a.ms)}` : `✕ Missed by ${fmtPt(a.edgePt)}`,
    );
    overlay.replaceChildren(box, badge);
    if (a.point) {
      const dot = h("div", { class: "absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-black" });
      dot.style.left = `${(a.point[0] / W) * 100}%`;
      dot.style.top = `${(a.point[1] / H) * 100}%`;
      overlay.append(dot);
    }
  }

  function finish(seed: number, tasks: Sample[], attempts: Attempt[]): void {
    const ids = tasks.map((t) => t.id);
    const you = humanLine(attempts);
    const lines = rank([you, ...ctx.bundle.models.map((m) => modelLine(ctx.bundle, m, ids))]);
    const place = lines.findIndex((l) => l.id === "you") + 1;
    const beaten = lines.slice(place).length;

    const row = (l: Line, i: number) => {
      const isYou = l.id === "you";
      const m = ctx.model(l.id);
      return h(
        "tr",
        { class: `border-t border-line ${isYou ? "bg-raised font-semibold" : ""}` },
        h("td", { class: "num py-2 pl-4 pr-2 text-ink-3" }, String(i + 1)),
        h(
          "td",
          { class: "px-2" },
          h("span", { class: "flex items-center gap-2" }, isYou ? youMark() : m ? swatch(ctx.color(m)) : null, l.name),
        ),
        h("td", { class: "num px-2 text-right" }, `${l.hits}/${l.total}`),
        h("td", { class: "num px-2 text-right" }, fmtMs(l.medianMs)),
        h("td", { class: "num px-2 pr-4 text-right" }, fmtPt(l.medianMissPt)),
      );
    };

    const summary = `RetinaSpot speed-click: ${you.hits}/${you.total} hits, median ${fmtMs(you.medianMs)} — #${place} of ${lines.length} vs ${ctx.bundle.models.length} VLMs (round ${seed}).`;
    const copy = h("button", { type: "button", class: "chip" }, "Copy result");
    copy.addEventListener("click", async () => {
      const url = `${location.origin}${location.pathname}#/arena?seed=${seed}`;
      try {
        await navigator.clipboard.writeText(`${summary}\n${url}`);
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Copy failed";
      }
    });
    const again = h("button", { type: "button", class: "chip" }, "New round");
    again.addEventListener("click", () => {
      history.replaceState(null, "", "#/arena");
      start(freshSeed());
    });
    const replay = h("button", { type: "button", class: "chip" }, "Replay this round");
    replay.addEventListener("click", () => start(seed));

    el.replaceChildren(
      h(
        "section",
        { class: "panel mx-auto mt-4 w-full max-w-2xl overflow-hidden" },
        h(
          "div",
          { class: "flex flex-col gap-1 border-b border-line px-5 py-5 sm:px-6" },
          h("div", { class: "text-xs uppercase tracking-[0.14em] text-ink-2" }, "RetinaSpot · Human vs VLM"),
          h(
            "div",
            { class: "flex flex-wrap items-baseline gap-x-6 gap-y-1" },
            h("div", { class: "text-4xl font-semibold" }, `${you.hits}/${you.total}`),
            h("div", { class: "num text-sm text-ink-2" }, `median ${fmtMs(you.medianMs)} · median miss ${fmtPt(you.medianMissPt)}`),
          ),
          h(
            "div",
            { class: "text-sm" },
            place === 1 ? "You beat every model on this round." : `#${place} of ${lines.length}: you beat ${beaten} of ${ctx.bundle.models.length} models.`,
          ),
        ),
        h(
          "table",
          { class: "w-full text-[13px]" },
          h(
            "thead",
            { class: "text-left text-[11px] text-ink-2" },
            h(
              "tr",
              {},
              h("th", { class: "py-2 pl-4 pr-2 font-medium" }, "#"),
              h("th", { class: "px-2 font-medium" }, "Player"),
              h("th", { class: "px-2 text-right font-medium" }, "Hits"),
              h("th", { class: "px-2 text-right font-medium" }, "Median time"),
              h("th", { class: "px-2 pr-4 text-right font-medium" }, "Median miss"),
            ),
          ),
          h("tbody", {}, ...lines.map(row)),
        ),
        h(
          "p",
          { class: "border-t border-line px-5 py-3 text-[11px] leading-5 text-ink-3 sm:px-6" },
          `Model rows are their cached benchmark answers on these same ${tasks.length} tasks. Model time is API or local inference latency; yours is reaction time from first sight. Round ${seed}.`,
        ),
      ),
      h(
        "div",
        { class: "mx-auto flex w-full max-w-2xl flex-wrap gap-2" },
        again,
        replay,
        copy,
        h(
          "a",
          { class: "chip", href: `#/explore?id=${encodeURIComponent(ids[attempts.findIndex((a) => !a.hit)] ?? ids[0] ?? "")}` },
          "Inspect a task you missed",
        ),
      ),
    );
  }

  intro();
  return {
    el,
    dispose: () => {
      disposed = true;
      timers.forEach(clearTimeout);
      timers = [];
    },
  };
}

function youMark(): HTMLSpanElement {
  const e = h("span", { class: "sw", "aria-hidden": "true" });
  e.style.background = "var(--ink)";
  return e;
}
