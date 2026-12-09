import { useMemo, useState } from "react";
import { Delta, ModelKey } from "../components/bits";
import { fmtMb, fmtMs, fmtPct, fmtPt, fmtUsd } from "../lib/format";
import { href } from "../lib/route";
import { TAGS, type Bundle, type ModelSummary, type SliceMetrics } from "../lib/types";

type Col = {
  id: string;
  label: string;
  title: string;
  get: (m: ModelSummary, s: SliceMetrics) => number | null;
  fmt: (v: number | null) => string;
  /** true when larger is better (sort default desc). */
  higher: boolean;
};

const COLS: Col[] = [
  { id: "hit", label: "Hit@Box", title: "Click lands inside the ground-truth box", get: (_, s) => s.hit_box_pct, fmt: (v) => fmtPct(v), higher: true },
  { id: "tol8", label: "+8 pt", title: "Within 8 logical points of the box edge", get: (_, s) => s.hit_tol_8pt_pct, fmt: (v) => fmtPct(v), higher: true },
  { id: "miss", label: "Median miss", title: "Median edge distance of misses (pt)", get: (_, s) => s.median_miss_edge_pt, fmt: (v) => fmtPt(v), higher: false },
  { id: "parse", label: "Parse fail", title: "Unparseable, refused, timed-out or off-screen outputs", get: (_, s) => s.parse_failure_pct, fmt: (v) => fmtPct(v), higher: false },
  { id: "p50", label: "p50", title: "Median latency", get: (m) => m.latency_p50_ms, fmt: (v) => fmtMs(v), higher: false },
  { id: "p95", label: "p95", title: "95th percentile latency", get: (m) => m.latency_p95_ms, fmt: (v) => fmtMs(v), higher: false },
  { id: "cost", label: "$ / 1k", title: "Cost per 1,000 clicks (local = $0)", get: (m) => m.cost_per_1k_clicks_usd, fmt: (v) => fmtUsd(v), higher: false },
  { id: "ram", label: "Peak RAM", title: "Peak resident memory (local models)", get: (m) => m.peak_ram_mb, fmt: (v) => fmtMb(v), higher: false },
];

export function Leaderboard({ bundle }: { bundle: Bundle }) {
  const [slice, setSlice] = useState<string>("overall");
  const [sort, setSort] = useState<{ col: string; desc: boolean }>({ col: "hit", desc: true });
  const slices = useMemo(
    () => TAGS.filter((t) => bundle.models.some((m) => (m.slices[t]?.count ?? 0) > 0)),
    [bundle],
  );
  const metrics = (m: ModelSummary) => (slice === "overall" ? m.overall : (m.slices[slice] ?? m.overall));
  const col = COLS.find((c) => c.id === sort.col) ?? COLS[0]!;

  const rows = useMemo(() => {
    const r = bundle.models.slice();
    r.sort((a, b) => {
      const va = col.get(a, metrics(a));
      const vb = col.get(b, metrics(b));
      if (va == null) return 1;
      if (vb == null) return -1;
      return sort.desc ? vb - va : va - vb;
    });
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle, sort, slice]);

  const best = bundle.models.reduce((a, b) => (metrics(b).hit_box_pct > metrics(a).hit_box_pct ? b : a));
  const count = metrics(bundle.models[0]!).count;

  const onSort = (c: Col) => setSort((s) => (s.col === c.id ? { col: c.id, desc: !s.desc } : { col: c.id, desc: c.higher }));

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold tracking-tight">Slice-by-slice leaderboard</h1>
        <p className="text-sm text-ink-2">
          Same {bundle.samples.length} tasks for every model. Pick a failure slice to see who degrades and by how much
          against their own overall score.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Tasks in slice" value={String(count)} />
        <Tile label="Best Hit@Box" value={fmtPct(metrics(best).hit_box_pct)} sub={best.display_name} />
        <Tile label="Models" value={String(bundle.models.length)} sub={`${bundle.models.filter((m) => m.local_private).length} local`} />
        <Tile label="Dataset" value={bundle.dataset_version} sub={new Date(bundle.generated_at).toISOString().slice(0, 10)} />
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Slice">
        {["overall", ...slices].map((t) => (
          <button key={t} type="button" className="chip num" aria-pressed={slice === t} onClick={() => setSlice(t)}>
            {t}
            {t !== "overall" && <span className="text-ink-3">{bundle.models[0]!.slices[t]?.count ?? 0}</span>}
          </button>
        ))}
      </div>

      <div className="panel relative max-w-full min-w-0 overflow-x-auto">
        <table className="w-full min-w-[860px] border-collapse text-sm">
          <caption className="sr-only">Model metrics for slice {slice}</caption>
          <thead>
            <tr className="border-b border-ring text-left">
              <th scope="col" className="label px-3 py-2.5 font-normal">
                Model
              </th>
              {COLS.map((c) => (
                <th
                  key={c.id}
                  scope="col"
                  className="px-3 py-2.5 text-right font-normal"
                  aria-sort={sort.col === c.id ? (sort.desc ? "descending" : "ascending") : "none"}
                >
                  <button type="button" title={c.title} onClick={() => onSort(c)} className="label inline-flex items-center gap-1 hover:text-ink">
                    {c.label}
                    <span aria-hidden="true" className="w-2">
                      {sort.col === c.id ? (sort.desc ? "↓" : "↑") : ""}
                    </span>
                  </button>
                </th>
              ))}
              {slice !== "overall" && (
                <th scope="col" className="label px-3 py-2.5 text-right font-normal" title="Hit@Box in this slice minus overall Hit@Box">
                  Δ vs overall
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const s = metrics(m);
              return (
                <tr key={m.model_id} className="border-b border-ring last:border-0 hover:bg-surface-2">
                  <th scope="row" className="px-3 py-2.5 text-left font-normal">
                    <a href={href("explore", { missedBy: m.model_id })} className="flex items-center gap-2 hover:underline" title="Browse this model's misses">
                      <ModelKey model={m} />
                      <span className="whitespace-nowrap">{m.display_name}</span>
                      <span className="text-xs text-ink-3">{m.local_private ? "local" : "cloud"}</span>
                    </a>
                  </th>
                  {COLS.map((c) => (
                    <td key={c.id} className={`num px-3 py-2.5 text-right whitespace-nowrap ${c.id === "hit" ? "font-medium" : "text-ink-2"}`}>
                      {c.fmt(c.get(m, s))}
                    </td>
                  ))}
                  {slice !== "overall" && (
                    <td className="px-3 py-2.5 text-right">
                      <Delta value={s.hit_box_pct - m.overall.hit_box_pct} unit=" pt" />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-3">
        Latency, cost and RAM are per model, not per slice. Δ is percentage points of Hit@Box. Click a model to browse its misses.
      </p>
    </div>
  );
}

export function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="panel flex flex-col gap-1 px-4 py-3">
      <span className="label">{label}</span>
      <span className="num truncate text-xl font-medium">{value}</span>
      {sub && <span className="truncate text-xs text-ink-2">{sub}</span>}
    </div>
  );
}
