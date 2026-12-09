import { useMemo, useState } from "react";
import { useThemeName } from "../App";
import { ModelKey } from "../components/bits";
import { modelColor } from "../lib/colors";
import { fmtMb, fmtMs, fmtPct, fmtPt, fmtUsd } from "../lib/format";
import { href } from "../lib/route";
import { TAGS, type Bundle, type ModelSummary } from "../lib/types";

const W = 760;
const H = 420;
const M = { l: 52, r: 24, t: 16, b: 44 };

function logTicks(min: number, max: number): number[] {
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) {
    for (const k of [1, 2, 5]) {
      const v = k * 10 ** e;
      if (v >= min && v <= max) out.push(v);
    }
  }
  return out;
}

/** Models no other model beats on both latency (lower) and accuracy (higher). */
export function paretoFront(points: { id: string; x: number; y: number }[]): string[] {
  const sorted = points.slice().sort((a, b) => a.x - b.x || b.y - a.y);
  const out: string[] = [];
  let best = -Infinity;
  for (const p of sorted) {
    if (p.y > best) {
      out.push(p.id);
      best = p.y;
    }
  }
  return out;
}

export function Frontier({ bundle }: { bundle: Bundle }) {
  const theme = useThemeName();
  const [slice, setSlice] = useState("overall");
  // Phones get the table first: a 760-wide scatter shrunk to 360px is unreadable.
  const [asTable, setAsTable] = useState(() => window.matchMedia("(max-width: 639px)").matches);
  const [hover, setHover] = useState<string | null>(null);
  const slices = TAGS.filter((t) => bundle.models.some((m) => (m.slices[t]?.count ?? 0) > 0));
  const acc = (m: ModelSummary) => (slice === "overall" ? m.overall : (m.slices[slice] ?? m.overall)).hit_box_pct;

  const geo = useMemo(() => {
    const lat = bundle.models.map((m) => Math.max(1, m.latency_p50_ms));
    const lo = 10 ** Math.floor(Math.log10(Math.min(...lat)));
    const hi = 10 ** Math.ceil(Math.log10(Math.max(...lat) * 1.05));
    const x = (v: number) => M.l + ((Math.log10(Math.max(1, v)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * (W - M.l - M.r);
    const y = (v: number) => M.t + (1 - v / 100) * (H - M.t - M.b);
    const maxCost = Math.max(0, ...bundle.models.map((m) => m.cost_per_1k_clicks_usd ?? 0));
    // Area ∝ cost; free/unknown cost gets the minimum mark size (8px diameter).
    const r = (m: ModelSummary) => {
      const c = m.cost_per_1k_clicks_usd ?? 0;
      return maxCost > 0 ? 4 + Math.sqrt(c / maxCost) * 14 : 4;
    };
    return { lo, hi, x, y, r, ticks: logTicks(lo, hi) };
  }, [bundle]);

  const pts = bundle.models.map((m) => ({ id: m.model_id, x: m.latency_p50_ms, y: acc(m), m }));
  const front = paretoFront(pts);
  const frontPts = front.map((id) => pts.find((p) => p.id === id)!);
  const stepPath = frontPts
    .map((p, i) => {
      const X = geo.x(p.x);
      const Y = geo.y(p.y);
      if (i === 0) return `M${X},${Y}`;
      return `H${X}V${Y}`;
    })
    .join("");
  const hovered = pts.find((p) => p.id === hover);
  const labelY = placeLabels(pts.map((p) => ({ id: p.id, x: geo.x(p.x), y: geo.y(p.y) })));

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold tracking-tight">Speed–accuracy frontier</h1>
        <p className="text-sm text-ink-2">
          Hit@Box against median latency (log scale). Mark area is cost per 1k clicks; circles run locally, diamonds call a
          cloud API. Click a model to browse its misses.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Slice">
          {["overall", ...slices].map((t) => (
            <button key={t} type="button" className="chip num" aria-pressed={slice === t} onClick={() => setSlice(t)}>
              {t}
            </button>
          ))}
        </div>
        <button type="button" className="chip ml-auto" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
          Table view
        </button>
      </div>

      {asTable ? (
        <div className="panel relative max-w-full min-w-0 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Frontier data for slice {slice}</caption>
            <thead>
              <tr className="border-b border-ring text-left">
                {["Model", "Runs", "Hit@Box", "p50 latency", "$ / 1k", "Peak RAM", "On frontier"].map((h, i) => (
                  <th key={h} scope="col" className={`label px-3 py-2.5 font-normal ${i > 1 ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pts.map(({ m }) => (
                <tr key={m.model_id} className="border-b border-ring last:border-0">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    <span className="flex items-center gap-2">
                      <ModelKey model={m} />
                      {m.display_name}
                    </span>
                  </th>
                  <td className="px-3 py-2 text-ink-2">{m.local_private ? "local" : "cloud"}</td>
                  <td className="num px-3 py-2 text-right">{fmtPct(acc(m))}</td>
                  <td className="num px-3 py-2 text-right text-ink-2">{fmtMs(m.latency_p50_ms)}</td>
                  <td className="num px-3 py-2 text-right text-ink-2">{fmtUsd(m.cost_per_1k_clicks_usd)}</td>
                  <td className="num px-3 py-2 text-right text-ink-2">{fmtMb(m.peak_ram_mb)}</td>
                  <td className="px-3 py-2 text-right">{front.includes(m.model_id) ? "Yes" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="panel relative p-2">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Scatter of accuracy against latency per model">
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line x1={M.l} x2={W - M.r} y1={geo.y(v)} y2={geo.y(v)} stroke="var(--grid)" strokeWidth={1} />
                <text x={M.l - 8} y={geo.y(v)} dy="0.32em" textAnchor="end" className="num" fontSize={11} fill="var(--ink-2)">
                  {v}%
                </text>
              </g>
            ))}
            {geo.ticks.map((t) => (
              <g key={t}>
                <line x1={geo.x(t)} x2={geo.x(t)} y1={M.t} y2={H - M.b} stroke="var(--grid)" strokeWidth={1} />
                <text x={geo.x(t)} y={H - M.b + 16} textAnchor="middle" className="num" fontSize={11} fill="var(--ink-2)">
                  {t >= 1000 ? `${t / 1000} s` : `${t} ms`}
                </text>
              </g>
            ))}
            <line x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} stroke="var(--axis)" />
            <text x={(M.l + W - M.r) / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
              Median latency (log scale) →
            </text>
            <text x={12} y={M.t + 2} fontSize={11} fill="var(--ink-2)" transform={`rotate(-90 12 ${M.t + 2})`} textAnchor="end">
              Hit@Box →
            </text>
            {frontPts.length > 1 && (
              <path d={stepPath} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="4 3" />
            )}
            {pts
              .slice()
              .sort((a, b) => geo.r(b.m) - geo.r(a.m))
              .map(({ id, x, y, m }) => {
                const X = geo.x(x);
                const Y = geo.y(y);
                const r = geo.r(m);
                const c = modelColor(m, theme);
                const dim = hover != null && hover !== id;
                return (
                  <a key={id} href={href("explore", { missedBy: id })} aria-label={`${m.display_name}: ${fmtPct(y)} at ${fmtMs(x)}`}>
                    <g
                      onMouseEnter={() => setHover(id)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(id)}
                      onBlur={() => setHover(null)}
                      opacity={dim ? 0.35 : 1}
                      style={{ cursor: "pointer" }}
                    >
                      <circle cx={X} cy={Y} r={Math.max(r, 12)} fill="transparent" />
                      {m.local_private ? (
                        <circle cx={X} cy={Y} r={r} fill={c} fillOpacity={0.85} stroke="var(--surface)" strokeWidth={2} />
                      ) : (
                        <rect
                          x={X - r * 0.886}
                          y={Y - r * 0.886}
                          width={r * 1.772}
                          height={r * 1.772}
                          transform={`rotate(45 ${X} ${Y})`}
                          fill={c}
                          fillOpacity={0.85}
                          stroke="var(--surface)"
                          strokeWidth={2}
                        />
                      )}
                      {Math.abs(labelY[id]! - Y) > 2 && (
                        <line x1={X} y1={Y} x2={X + (X > W - 160 ? -r - 4 : r + 4)} y2={labelY[id]!} stroke="var(--ink-3)" strokeWidth={1} />
                      )}
                      <text
                        x={X + r + 6}
                        y={labelY[id]!}
                        dy="0.32em"
                        fontSize={12}
                        fill="var(--ink)"
                        paintOrder="stroke"
                        stroke="var(--surface)"
                        strokeWidth={3}
                        textAnchor={X > W - 160 ? "end" : "start"}
                        dx={X > W - 160 ? -(2 * r + 12) : 0}
                      >
                        {m.display_name}
                      </text>
                    </g>
                  </a>
                );
              })}
          </svg>
          {hovered && (
            <div
              className="panel pointer-events-none absolute z-10 flex w-56 flex-col gap-1 p-3 text-xs shadow-lg"
              style={{
                left: `${(geo.x(hovered.x) / W) * 100}%`,
                top: `${(geo.y(hovered.y) / H) * 100}%`,
                transform: `translate(${geo.x(hovered.x) > W / 2 ? "calc(-100% - 16px)" : "16px"}, -50%)`,
              }}
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                <ModelKey model={hovered.m} />
                {hovered.m.display_name}
              </span>
              <Row k="Hit@Box" v={fmtPct(hovered.y)} />
              <Row k="p50 / p95" v={`${fmtMs(hovered.m.latency_p50_ms)} / ${fmtMs(hovered.m.latency_p95_ms)}`} />
              <Row k="$ / 1k clicks" v={fmtUsd(hovered.m.cost_per_1k_clicks_usd)} />
              <Row k="Peak RAM" v={fmtMb(hovered.m.peak_ram_mb)} />
              <Row k="Runs" v={hovered.m.local_private ? "local" : "cloud"} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 pb-2 text-xs text-ink-2">
            <span className="flex items-center gap-1.5">
              <svg width="10" height="10" aria-hidden="true">
                <circle cx="5" cy="5" r="4.5" fill="var(--ink-3)" />
              </svg>
              local
            </span>
            <span className="flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="-1 -1 12 12" aria-hidden="true">
                <rect x="1.2" y="1.2" width="7.6" height="7.6" transform="rotate(45 5 5)" fill="var(--ink-3)" />
              </svg>
              cloud
            </span>
            <span className="flex items-center gap-1.5">
              <svg width="18" height="4" aria-hidden="true">
                <line x1="0" x2="18" y1="2" y2="2" stroke="var(--ink-3)" strokeWidth="1.5" strokeDasharray="4 3" />
              </svg>
              Pareto frontier
            </span>
            <span>mark area ∝ $ / 1k clicks</span>
          </div>
        </div>
      )}

      <DriftMaps bundle={bundle} />
    </div>
  );
}

/** Greedy vertical de-overlap of direct labels whose marks sit close together. */
function placeLabels(items: { id: string; x: number; y: number }[]): Record<string, number> {
  const GAP = 17;
  const placed: { x: number; y: number }[] = [];
  const out: Record<string, number> = {};
  for (const it of items.slice().sort((a, b) => a.y - b.y)) {
    const lo = M.t + 6;
    const hi = H - M.b - 6;
    const clash = (y: number) => placed.some((p) => Math.abs(p.x - it.x) < 240 && Math.abs(p.y - y) < GAP);
    let y = Math.min(Math.max(it.y, lo), hi);
    for (let k = 1; clash(y) && k < 80; k++) {
      const cand = it.y + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 6;
      if (cand >= lo && cand <= hi) y = cand;
    }
    placed.push({ x: it.x, y });
    out[it.id] = y;
  }
  return out;
}

function Arrow({ x, y, dx, dy, color }: { x: number; y: number; dx: number; dy: number; color: string }) {
  const len = Math.hypot(dx, dy);
  const head = Math.min(4, len * 0.45);
  const ux = dx / len;
  const uy = dy / len;
  const bx = x + dx - ux * head;
  const by = y + dy - uy * head;
  const w = head * 0.6;
  return (
    <g>
      <line x1={x} y1={y} x2={bx} y2={by} stroke={color} strokeWidth={1.4} strokeLinecap="round" />
      <path d={`M${x + dx},${y + dy}L${bx - uy * w},${by + ux * w}L${bx + uy * w},${by - ux * w}Z`} fill={color} />
    </g>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <span className="flex justify-between gap-3">
      <span className="text-ink-2">{k}</span>
      <span className="num">{v}</span>
    </span>
  );
}

const SW = 147;
const SH = 95.6;

/** 3×3 mean click-error vectors per model, drawn on a miniature 1470×956 screen. */
function DriftMaps({ bundle }: { bundle: Bundle }) {
  const theme = useThemeName();
  const [shared, setShared] = useState(false);
  const mags = (m: ModelSummary) =>
    m.drift_grid_3x3.map((c) => (c.mean_dx_pt == null || c.mean_dy_pt == null ? 0 : Math.hypot(c.mean_dx_pt, c.mean_dy_pt)));
  const globalMax = Math.max(1, ...bundle.models.flatMap(mags));
  const cellHalf = Math.min(SW, SH) / 6 - 2;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="drift-h">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="drift-h" className="text-base font-semibold tracking-tight">
            Screen drift vectors
          </h2>
          <p className="text-sm text-ink-2">
            Mean click error per screen region (bucketed by target center). A field that grows away from the top-left corner
            is the signature of a Retina scale bug; a uniform vertical shift suggests a menu-bar offset.
          </p>
        </div>
        <button type="button" className="chip ml-auto" aria-pressed={shared} onClick={() => setShared((v) => !v)}>
          Shared scale
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {bundle.models.map((m) => {
          const max = shared ? globalMax : Math.max(1, ...mags(m));
          const gain = cellHalf / max;
          const c = modelColor(m, theme);
          return (
            <figure key={m.model_id} className="panel flex flex-col gap-2 p-3">
              <figcaption className="flex items-center gap-2 text-sm">
                <ModelKey model={m} />
                <span className="truncate">{m.display_name}</span>
                <span className="num ml-auto text-xs text-ink-2">max {fmtPt(Math.max(...mags(m)))}</span>
              </figcaption>
              <svg viewBox={`-2 -2 ${SW + 4} ${SH + 4}`} className="h-auto w-full" role="img" aria-label={`Drift vectors for ${m.display_name}`}>
                <rect x={0} y={0} width={SW} height={SH} rx={3} fill="var(--surface-2)" stroke="var(--ring)" />
                {[1, 2].map((i) => (
                  <g key={i}>
                    <line x1={(SW / 3) * i} x2={(SW / 3) * i} y1={0} y2={SH} stroke="var(--grid)" strokeWidth={0.5} />
                    <line y1={(SH / 3) * i} y2={(SH / 3) * i} x1={0} x2={SW} stroke="var(--grid)" strokeWidth={0.5} />
                  </g>
                ))}
                {m.drift_grid_3x3.map((cell) => {
                  const cx = (SW / 3) * (cell.col + 0.5);
                  const cy = (SH / 3) * (cell.row + 0.5);
                  const dx = (cell.mean_dx_pt ?? 0) * gain;
                  const dy = (cell.mean_dy_pt ?? 0) * gain;
                  const len = Math.hypot(dx, dy);
                  return (
                    <g key={`${cell.row}-${cell.col}`}>
                      <title>
                        {`row ${cell.row + 1}, col ${cell.col + 1}: n=${cell.count}, mean dx ${cell.mean_dx_pt?.toFixed(1) ?? "—"} pt, dy ${cell.mean_dy_pt?.toFixed(1) ?? "—"} pt`}
                      </title>
                      <circle cx={cx} cy={cy} r={1.2} fill="var(--ink-3)" />
                      {len > 0.8 && <Arrow x={cx} y={cy} dx={dx} dy={dy} color={c} />}
                      <rect x={cx - SW / 6} y={cy - SH / 6} width={SW / 3} height={SH / 3} fill="transparent" />
                    </g>
                  );
                })}
              </svg>
              <span className="num text-[11px] text-ink-3">
                longest arrow = {fmtPt(max, 0)} · {shared ? "shared" : "own"} scale
              </span>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
