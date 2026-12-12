/**
 * SaaS analytics dashboard: KPI cards with identical "more" and "info" micro-buttons,
 * an SVG bar chart whose bars are targets, a line chart with tiny data points and
 * legend toggles, a segmented range control, removable filter chips and a paginated table.
 */

import { companies } from "../src/data.ts";
import { icon } from "../src/icons.ts";
import type { Rng } from "../src/rng.ts";
import { desktop, MENU_BAR_H } from "../src/shell.ts";
import type { Scene, SceneContext, SceneSpec, TaskSpec } from "../src/types.ts";

const APP = "Halcyon";

const KPIS = [
  ["revenue", "Revenue", (r: Rng) => `$${r.int(120, 980)}.${r.int(0, 9)}k`],
  ["users", "Active users", (r: Rng) => `${r.int(2, 60)},${String(r.int(0, 999)).padStart(3, "0")}`],
  ["conv", "Conversion", (r: Rng) => `${r.int(1, 9)}.${r.int(0, 99)}%`],
  ["churn", "Churn rate", (r: Rng) => `${r.int(0, 4)}.${r.int(0, 9)}%`],
  ["arpu", "ARPU", (r: Rng) => `$${r.int(8, 90)}.${r.int(10, 99)}`],
  ["nps", "NPS", (r: Rng) => `${r.int(10, 70)}`],
] as const;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const SERIES = [
  ["new", "New", "#0a84ff"],
  ["returning", "Returning", "#30b158"],
  ["churned", "Churned", "#ff6b4a"],
] as const;
const RANGES = ["1D", "1W", "1M", "3M", "1Y"] as const;
const FILTERS = ["Region: EMEA", "Plan: Team", "Source: Organic", "Device: Desktop", "Cohort: Q3"] as const;
const NAV = [
  ["overview", "chartPie", "Overview"],
  ["reports", "chart", "Reports"],
  ["funnels", "filter", "Funnels"],
  ["people", "users", "People"],
  ["events", "calendar", "Events"],
  ["settings", "gear", "Settings"],
] as const;

const CSS = `
.db { display: flex; height: 100%; font-size: 13px; background: var(--win-bg-2); }
.db-nav { width: 196px; flex: none; padding: 14px 10px; background: var(--win-bg); border-right: 1px solid var(--line); display: flex; flex-direction: column; gap: 2px; }
.db-nav .brand { font-weight: 800; font-size: 15px; padding: 0 8px 14px; display: flex; align-items: center; gap: 8px; }
.db-nav .brand i { width: 20px; height: 20px; border-radius: 50%; background: conic-gradient(#0a84ff, #30b158, #ff6b4a, #0a84ff); display: block; }
.db-nav .ni { height: 30px; display: flex; align-items: center; gap: 9px; padding: 0 9px; border-radius: 6px; color: var(--fg-2); }
.db-nav .ni.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.db-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.db-top { height: 52px; flex: none; display: flex; align-items: center; gap: 10px; padding: 0 20px; background: var(--win-bg); border-bottom: 1px solid var(--line); }
.db-top h1 { margin: 0; font-size: 16px; }
.db-top .sp { flex: 1; }
.db-search { width: 220px; height: 30px; border: 1px solid var(--line); border-radius: 7px; display: flex; align-items: center; gap: 6px; padding: 0 9px; color: var(--fg-3); }
.db-ib { width: 30px; height: 30px; border-radius: 7px; display: flex; align-items: center; justify-content: center; color: var(--fg-2); position: relative; }
.db-ib .bdg { position: absolute; right: 3px; top: 3px; width: 8px; height: 8px; border-radius: 50%; background: #e5484d; border: 1.5px solid var(--win-bg); }
.db-range { height: 30px; display: flex; align-items: center; gap: 6px; padding: 0 10px; border: 1px solid var(--line); border-radius: 7px; background: var(--win-bg); font-weight: 600; white-space: nowrap; }
.db-filters { display: flex; align-items: center; gap: 8px; padding: 12px 20px 0; flex: none; }
.chip { height: 26px; display: flex; align-items: center; gap: 4px; padding: 0 4px 0 10px; border-radius: 13px; background: var(--accent-soft); color: var(--accent); font-size: 12px; font-weight: 600; white-space: nowrap; }
.chip .x { width: 18px; height: 18px; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
.chip.add { background: transparent; border: 1px dashed var(--line); color: var(--fg-2); padding: 0 10px; }
.db-grid { flex: 1; min-height: 0; padding: 12px 20px 16px; display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: auto 1fr auto; gap: 12px; overflow: hidden; }
.card { background: var(--win-bg); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; position: relative; min-width: 0; }
.kpi .hd { display: flex; align-items: center; gap: 4px; color: var(--fg-2); font-size: 12px; font-weight: 600; }
.kpi .hd .sp { flex: 1; }
.kpi .mb { width: 22px; height: 22px; border-radius: 5px; display: flex; align-items: center; justify-content: center; color: var(--fg-2); }
.kpi .ii { width: 16px; height: 16px; display: flex; align-items: center; justify-content: center; color: var(--fg-3); }
.kpi .v { font-size: 24px; font-weight: 700; margin-top: 6px; font-variant-numeric: tabular-nums; }
.kpi .d { font-size: 12px; font-weight: 600; margin-top: 2px; }
.kpi .d.up { color: #1f9d55; } .kpi .d.down { color: #d93d3d; }
.wide2 { grid-column: span 2; display: flex; flex-direction: column; }
.wide4 { grid-column: span 4; }
.ch-hd { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.ch-hd b { font-size: 13.5px; }
.ch-hd .sp { flex: 1; }
.seg { display: flex; padding: 2px; background: var(--win-bg-3); border-radius: 7px; }
.seg div { height: 22px; padding: 0 9px; display: flex; align-items: center; border-radius: 5px; font-size: 11.5px; font-weight: 600; color: var(--fg-2); }
.seg .on { background: var(--win-bg); color: var(--fg); box-shadow: 0 1px 2px rgba(0,0,0,.15); }
.legend { display: flex; gap: 12px; font-size: 12px; color: var(--fg-2); }
.legend .lg { display: flex; align-items: center; gap: 5px; height: 20px; padding: 0 4px; border-radius: 4px; }
.legend .lg i { width: 10px; height: 10px; border-radius: 3px; display: block; }
.legend .lg.off { opacity: .45; text-decoration: line-through; }
svg.chart { display: block; flex: 1; min-height: 0; width: 100%; }
svg.chart text { font-size: 10.5px; fill: var(--fg-3); font-family: var(--font); }
svg.chart .gl { stroke: var(--line-2); }
.tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.tbl th { text-align: left; color: var(--fg-2); font-weight: 600; font-size: 11.5px; padding: 6px 8px; border-bottom: 1px solid var(--line); }
.tbl td { padding: 0 8px; height: 30px; border-bottom: 1px solid var(--line-2); white-space: nowrap; }
.tbl td.r, .tbl th.r { text-align: right; font-variant-numeric: tabular-nums; }
.pg { display: flex; align-items: center; gap: 4px; justify-content: flex-end; margin-top: 8px; color: var(--fg-2); font-size: 12px; }
.pg .pb { min-width: 26px; height: 26px; border-radius: 6px; display: flex; align-items: center; justify-content: center; border: 1px solid transparent; }
.pg .pb.on { border-color: var(--accent); color: var(--accent); font-weight: 700; }
.pg .info { margin-right: auto; }
`;

function barChart(rng: Rng, w: number, h: number): { svg: string; values: number[] } {
  const values = DAYS.map(() => rng.int(18, 100));
  const max = 100;
  const padL = 30;
  const padB = 20;
  const bw = (w - padL - 10) / DAYS.length;
  const bars = values
    .map((v, i) => {
      const bh = Math.max(8, ((h - padB - 8) * v) / max);
      const x = padL + i * bw + bw * 0.22;
      return `<rect data-rs-target="bar-${i}" x="${x.toFixed(1)}" y="${(h - padB - bh).toFixed(1)}" width="${(bw * 0.56).toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="#0a84ff" opacity="${i === 3 ? 1 : 0.8}"/>` +
        `<text x="${(x + bw * 0.28).toFixed(1)}" y="${h - 5}" text-anchor="middle">${DAYS[i]}</text>`;
    })
    .join("");
  const grid = [0, 0.5, 1]
    .map((f) => {
      const y = (h - padB - (h - padB - 8) * f).toFixed(1);
      return `<line class="gl" x1="${padL}" x2="${w - 6}" y1="${y}" y2="${y}"/><text x="${padL - 6}" y="${Number(y) + 3}" text-anchor="end">${Math.round(max * f)}</text>`;
    })
    .join("");
  return { svg: `<svg class="chart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${grid}${bars}</svg>`, values };
}

function lineChart(rng: Rng, w: number, h: number, hidden: string): string {
  const weeks = 10;
  const padL = 30;
  const padB = 20;
  const sx = (i: number) => padL + ((w - padL - 12) * i) / (weeks - 1);
  const sy = (v: number) => h - padB - ((h - padB - 10) * v) / 100;
  let out = [0, 0.5, 1]
    .map((f) => `<line class="gl" x1="${padL}" x2="${w - 6}" y1="${sy(f * 100).toFixed(1)}" y2="${sy(f * 100).toFixed(1)}"/><text x="${padL - 6}" y="${(sy(f * 100) + 3).toFixed(1)}" text-anchor="end">${f * 100}</text>`)
    .join("");
  for (let i = 0; i < weeks; i++) out += `<text x="${sx(i).toFixed(1)}" y="${h - 5}" text-anchor="middle">W${i + 1}</text>`;
  for (const [id, , color] of SERIES) {
    if (id === hidden) continue;
    let v = rng.int(20, 70);
    const pts: [number, number][] = [];
    for (let i = 0; i < weeks; i++) {
      v = Math.max(6, Math.min(96, v + rng.int(-12, 12)));
      pts.push([sx(i), sy(v)]);
    }
    out += `<polyline points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="none" stroke="${color}" stroke-width="2"/>`;
    out += pts
      .map(([x, y], i) => `<circle data-rs-target="pt-${id}-${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="var(--win-bg)" stroke="${color}" stroke-width="2"/>`)
      .join("");
  }
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${out}</svg>`;
}

function build(ctx: SceneContext): SceneSpec {
  const { rng, theme } = ctx;
  const winX = rng.int(16, 60);
  const winY = MENU_BAR_H + rng.int(8, 22);
  const winW = 1470 - winX - rng.int(16, 60);
  const winH = 956 - winY - rng.int(10, 26);

  const kpis = rng.sample(KPIS, 4);
  const range = rng.int(0, RANGES.length - 1);
  const filters = rng.sample(FILTERS, rng.int(2, 3));
  const hiddenSeries = rng.bool(0.4) ? rng.pick(SERIES)[0] : "";
  const page = rng.int(1, 4);
  const pages = rng.int(5, 9);

  const contentW = winW - 196 - 40;
  const chartW = Math.floor((contentW - 36) / 2) - 30;
  const chartH = rng.int(235, 255);
  const { svg: bars } = barChart(rng, chartW, chartH);
  const lines = lineChart(rng, chartW, chartH, hiddenSeries);

  const nav = NAV.map(([id, ic, label]) => `<div class="ni${id === "overview" ? " on" : ""}" data-rs-target="nav-${id}">${icon(ic, 15)}${label}</div>`).join("");
  const cards = kpis
    .map(([id, label, gen]) => {
      const up = rng.bool(0.6);
      return `<div class="card kpi"><div class="hd"><span>${label}</span><span class="ii" aria-label="About ${label}" data-rs-target="info-${id}">${icon("info", 12)}</span><span class="sp"></span>` +
        `<button class="mb" aria-label="${label} options" data-rs-target="more-${id}">${icon("more", 14)}</button></div>` +
        `<div class="v">${gen(rng)}</div><div class="d ${up ? "up" : "down"}">${up ? "▲" : "▼"} ${rng.int(1, 24)}.${rng.int(0, 9)}% vs last period</div></div>`;
    })
    .join("");
  const seg = RANGES.map((r, i) => `<div class="${i === range ? "on" : ""}" data-rs-target="range-${r}">${r}</div>`).join("");
  const legend = SERIES.map(([id, label, color]) => `<span class="lg${id === hiddenSeries ? " off" : ""}" data-rs-target="lg-${id}"><i style="background:${color}"></i>${label}</span>`).join("");

  const accts = companies(rng, 5);
  const rows = accts
    .map((a, i) => `<tr><td data-rs-target="acct-${i}">${a}</td><td>${rng.pick(["Team", "Business", "Starter"])}</td><td class="r">$${rng.int(1, 90)},${String(rng.int(0, 999)).padStart(3, "0")}</td><td class="r">${rng.int(3, 400)}</td><td class="r">${rng.int(-20, 40)}%</td></tr>`)
    .join("");
  const pgBtns = [...Array(Math.min(pages, 5)).keys()].map((i) => `<button class="pb${i + 1 === page ? " on" : ""}" data-rs-target="page-${i + 1}">${i + 1}</button>`).join("");

  const content = `
<div class="db">
  <div class="db-nav"><div class="brand"><i></i>${APP}</div>${nav}</div>
  <div class="db-main">
    <div class="db-top"><h1>Overview</h1><div class="sp"></div>
      <div class="db-search" data-rs-target="search">${icon("search", 13)}Search reports</div>
      <div class="db-range" data-rs-target="daterange">${icon("calendar", 14)}${rng.pick(["Oct 1 – Oct 31", "Last 30 days", "Q3 2026", "Sep 15 – Oct 14"])}${icon("chevronDown", 11)}</div>
      <button class="db-ib" aria-label="Download report" data-rs-target="download">${icon("download", 16)}</button>
      <button class="db-ib" aria-label="Notifications" data-rs-target="bell">${icon("bell", 16)}<span class="bdg"></span></button>
    </div>
    <div class="db-filters">${filters.map((f, i) => `<span class="chip">${f}<span class="x" aria-label="Remove ${f}" data-rs-target="fx-${i}">${icon("close", 10)}</span></span>`).join("")}
      <span class="chip add" data-rs-target="fadd">${icon("plus", 11)}Add filter</span></div>
    <div class="db-grid">
      ${cards}
      <div class="card wide2"><div class="ch-hd"><b>Daily signups</b><span class="sp"></span><div class="seg">${seg}</div></div>${bars}</div>
      <div class="card wide2"><div class="ch-hd"><b>Weekly users</b><span class="sp"></span><div class="legend">${legend}</div></div>${lines}</div>
      <div class="card wide4"><div class="ch-hd"><b>Top accounts</b></div>
        <table class="tbl"><thead><tr><th>Account</th><th>Plan</th><th class="r">MRR</th><th class="r">Seats</th><th class="r">Growth</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="pg"><span class="info">Showing ${(page - 1) * 5 + 1}–${page * 5} of ${pages * 5}</span>
          <button class="pb" aria-label="Previous page" data-rs-target="page-prev">${icon("chevronLeft", 12)}</button>${pgBtns}
          <button class="pb" aria-label="Next page" data-rs-target="page-next">${icon("chevronRight", 12)}</button></div>
      </div>
    </div>
  </div>
</div>`;

  const bodyHtml = desktop({
    theme,
    appName: APP,
    menus: ["File", "Edit", "View", "Reports", "Window", "Help"],
    windows: [{ title: `${APP} — Overview`, x: winX, y: winY, w: winW, h: winH, content, active: true }],
    rng,
  });

  // --- tasks --------------------------------------------------------------------------------
  const tasks: TaskSpec[] = [];
  const bi = rng.int(0, DAYS.length - 1);
  tasks.push({ target: `bar-${bi}`, instruction: `Click the ${DAYS[bi]} bar in the Daily signups chart`, role: "graphics-symbol", label: DAYS[bi] ?? null, relativeSpatial: true });
  const visibleSeries = SERIES.filter(([id]) => id !== hiddenSeries);
  const [sid, slabel] = rng.pick(visibleSeries);
  const wk = rng.int(1, 8);
  tasks.push({
    target: `pt-${sid}-${wk}`,
    instruction: `Click the week ${wk + 1} data point on the ${slabel} line in the Weekly users chart`,
    role: "graphics-symbol",
    label: `${slabel} W${wk + 1}`,
    relativeSpatial: true,
    denseGrid: true,
  });
  const [lgId, lgLabel] = rng.pick(SERIES);
  tasks.push({
    target: `lg-${lgId}`,
    instruction: lgId === hiddenSeries ? `Show the ${lgLabel} series again using the chart legend` : `Hide the ${lgLabel} series by clicking its legend entry`,
    role: "switch",
    label: lgLabel,
  });
  const r = rng.pick(RANGES.filter((_, i) => i !== range));
  tasks.push({ target: `range-${r}`, instruction: `Change the Daily signups range to ${r}`, role: "radio", label: r });
  const [kid, klabel] = rng.pick(kpis);
  tasks.push(
    rng.bool()
      ? { target: `more-${kid}`, instruction: `Open the options menu on the ${klabel} card`, role: "button", label: `${klabel} options`, relativeSpatial: true }
      : { target: `info-${kid}`, instruction: `Show the explanation for the ${klabel} metric (the small info icon)`, role: "button", label: `About ${klabel}`, relativeSpatial: true },
  );
  const fi = rng.int(0, filters.length - 1);
  tasks.push({ target: `fx-${fi}`, instruction: `Remove the "${filters[fi]}" filter`, role: "button", label: `Remove ${filters[fi]}`, relativeSpatial: true });
  const otherPage = rng.pick([...Array(Math.min(pages, 5)).keys()].map((i) => i + 1).filter((p) => p !== page));
  tasks.push(
    rng.pick<TaskSpec>([
      { target: `page-${otherPage}`, instruction: `Go to page ${otherPage} of the Top accounts table`, role: "button", label: String(otherPage) },
      { target: "page-next", instruction: "Go to the next page of the Top accounts table", role: "button", label: "Next page" },
      { target: "page-prev", instruction: "Go to the previous page of the Top accounts table", role: "button", label: "Previous page" },
    ]),
    rng.pick<TaskSpec>([
      { target: "daterange", instruction: "Open the date range picker", role: "button", label: "Date range" },
      { target: "bell", instruction: "Open notifications", role: "button", label: "Notifications" },
      { target: "download", instruction: "Download this report", role: "button", label: "Download report" },
      { target: "fadd", instruction: "Add another filter", role: "button", label: "Add filter" },
    ]),
    { target: `acct-${rng.int(0, 4)}`, instruction: "", role: "cell", label: null },
  );
  const acctTask = tasks[tasks.length - 1] as TaskSpec;
  const ai = Number(acctTask.target.split("-")[1]);
  acctTask.instruction = `Open the ${accts[ai]} account from the Top accounts table`;
  acctTask.label = accts[ai] ?? null;
  acctTask.denseGrid = true;

  return { appName: APP, bodyHtml, css: CSS, tasks, windowCount: 1, overlay: false };
}

export const dashboard: Scene = { id: "dashboard", build };
