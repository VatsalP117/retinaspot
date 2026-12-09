/**
 * Dense spreadsheet / data-grid scene ("Gridline", a fictional app).
 *
 * 24 columns of seeded synthetic data, letter + field headers with tiny filter
 * chevrons, row numbers, an icon-only formatting toolbar, formula bar and sheet
 * tabs. Seed-dependent variants: column order/widths, window geometry, a
 * background Notes window (multi-window), and an open filter popover
 * (overlapping-modal, which also occludes cells beneath it).
 */
import { icon, type IconName } from "../src/icons.ts";
import type { Rng } from "../src/rng.ts";
import {
  DOCK_H,
  MENU_BAR_H,
  TITLE_BAR_H,
  esc,
  renderDesktop,
  seededClock,
  shellTargets,
  tgt,
  type DesktopSpec,
  type WindowSpec,
} from "../src/shell.ts";
import type { Scene, SceneContext, SceneRender, TargetSpec } from "../src/types.ts";

const APP = "Gridline";
const COL_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWX".split("");
const ROW_H = 20;
const TOOLBAR_H = 38;
const FORMULA_H = 28;
const COLHEAD_H = 20;
const TABS_H = 30;
const ROWNUM_W = 40;

const COMPANIES_A = ["Northwind", "Bluefin", "Cobalt", "Juniper", "Lumen", "Orchard", "Quartz", "Redwood", "Sable", "Tidal", "Vantage", "Willow", "Harbor", "Ember", "Granite"];
const COMPANIES_B = ["Labs", "Systems", "Foods", "Logistics", "Works", "Partners", "Health", "Energy", "Studio", "Supply", "Retail", "Analytics"];
const FIRST = ["Ava", "Ben", "Chloe", "Dev", "Elena", "Femi", "Gus", "Hana", "Ivan", "Jade", "Kai", "Lena", "Milo", "Nora", "Omar", "Priya", "Quinn", "Rosa", "Sam", "Tara"];
const LAST = ["A.", "B.", "C.", "D.", "F.", "G.", "H.", "K.", "L.", "M.", "N.", "P.", "R.", "S.", "T.", "W."];
const PRODUCTS = ["Core Seat", "Pro Seat", "Data Add-on", "Support Plus", "API Tier 2", "Edge Node", "Audit Pack", "Sync Module"];

interface Column {
  field: string;
  width: number;
  align: "left" | "right";
  gen: (rng: Rng, row: number) => string;
}

const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (rng: Rng) => `2026-${String(rng.int(1, 12)).padStart(2, "0")}-${String(rng.int(1, 28)).padStart(2, "0")}`;

const COLUMN_POOL: Omit<Column, "width">[] = [
  { field: "Customer", align: "left", gen: (r) => `${r.pick(COMPANIES_A)} ${r.pick(COMPANIES_B)}` },
  { field: "Region", align: "left", gen: (r) => r.pick(["NA", "EMEA", "APAC", "LATAM"]) },
  { field: "Rep", align: "left", gen: (r) => `${r.pick(FIRST)} ${r.pick(LAST)}` },
  { field: "Stage", align: "left", gen: (r) => r.pick(["Lead", "Qualified", "Proposal", "Won", "Lost"]) },
  { field: "Amount", align: "right", gen: (r) => money(r.int(800, 98000)) },
  { field: "Probability", align: "right", gen: (r) => `${r.int(1, 19) * 5}%` },
  { field: "Close Date", align: "left", gen: (r) => date(r) },
  { field: "Ship Date", align: "left", gen: (r) => date(r) },
  { field: "Product", align: "left", gen: (r) => r.pick(PRODUCTS) },
  { field: "Qty", align: "right", gen: (r) => String(r.int(1, 240)) },
  { field: "Unit Price", align: "right", gen: (r) => money(r.int(9, 900)) },
  { field: "Discount", align: "right", gen: (r) => `${r.int(0, 30)}%` },
  { field: "Tax", align: "right", gen: (r) => money(r.int(0, 4000)) },
  { field: "Total", align: "right", gen: (r) => money(r.int(900, 120000)) },
  { field: "Currency", align: "left", gen: (r) => r.pick(["USD", "EUR", "GBP", "JPY", "CAD"]) },
  { field: "Priority", align: "left", gen: (r) => r.pick(["P0", "P1", "P2", "P3"]) },
  { field: "Status", align: "left", gen: (r) => r.pick(["Open", "Pending", "Paid", "Overdue", "Void"]) },
  { field: "Channel", align: "left", gen: (r) => r.pick(["Direct", "Partner", "Online", "Reseller"]) },
  { field: "Segment", align: "left", gen: (r) => r.pick(["SMB", "Mid-Market", "Enterprise"]) },
  { field: "Margin", align: "right", gen: (r) => `${r.int(5, 68)}%` },
  { field: "Updated", align: "left", gen: (r) => date(r) },
  { field: "Owner", align: "left", gen: (r) => `${r.pick(FIRST)} ${r.pick(LAST)}` },
  { field: "Notes", align: "left", gen: (r) => r.pick(["—", "follow up", "renewal", "net 30", "PO pending", "upsell"]) },
];

interface ToolButton {
  key: string;
  label: string;
  icon: IconName;
  instruction: string;
}

const TOOLBAR: (ToolButton | "sep")[] = [
  { key: "undo", label: "Undo", icon: "undo", instruction: "Undo the last change using the toolbar" },
  { key: "redo", label: "Redo", icon: "redo", instruction: "Redo using the toolbar button" },
  "sep",
  { key: "bold", label: "Bold", icon: "bold", instruction: "Make the selected cell bold" },
  { key: "italic", label: "Italic", icon: "italic", instruction: "Make the selected cell italic" },
  { key: "underline", label: "Underline", icon: "underline", instruction: "Underline the selected cell's text" },
  { key: "strike", label: "Strikethrough", icon: "strike", instruction: "Apply strikethrough to the selected cell" },
  "sep",
  { key: "text-color", label: "Text color", icon: "textColor", instruction: "Change the text color of the selected cell" },
  { key: "fill-color", label: "Fill color", icon: "fillColor", instruction: "Change the fill color of the selected cell" },
  "sep",
  { key: "align-left", label: "Align left", icon: "alignLeft", instruction: "Left-align the selected cell" },
  { key: "align-center", label: "Align center", icon: "alignCenter", instruction: "Center-align the selected cell" },
  { key: "align-right", label: "Align right", icon: "alignRight", instruction: "Right-align the selected cell" },
  "sep",
  { key: "borders", label: "Borders", icon: "borders", instruction: "Open the cell borders options" },
  { key: "merge", label: "Merge cells", icon: "merge", instruction: "Merge the selected cells" },
  "sep",
  { key: "sort-asc", label: "Sort ascending", icon: "sortAsc", instruction: "Sort the sheet in ascending order" },
  { key: "sort-desc", label: "Sort descending", icon: "sortDesc", instruction: "Sort the sheet in descending order" },
  { key: "filter", label: "Filter", icon: "filter", instruction: "Toggle the filter on the sheet using the funnel icon in the toolbar" },
  "sep",
  { key: "chart", label: "Insert chart", icon: "chart", instruction: "Insert a chart" },
  { key: "comment", label: "Insert comment", icon: "comment", instruction: "Add a comment to the selected cell" },
  { key: "function", label: "Functions", icon: "sigma", instruction: "Open the functions (sum) menu in the toolbar" },
];

const SHEETS = ["Pipeline", "Q3 Summary", "Regions", "Forecast", "Archive"];

const CSS = `
.gl-toolbar { height: ${TOOLBAR_H}px; flex: none; display: flex; align-items: center; gap: 2px;
  padding: 0 8px; border-bottom: 1px solid var(--line); background: var(--header-bg); }
.gl-tb { width: 26px; height: 24px; border-radius: 5px; display: flex; align-items: center;
  justify-content: center; color: var(--text); }
.gl-sep { width: 1px; height: 18px; background: var(--line-strong); margin: 0 5px; }
.gl-tb-right { margin-left: auto; display: flex; align-items: center; gap: 8px; }
.gl-zoom { height: 22px; padding: 0 6px 0 8px; border: 1px solid var(--line-strong); border-radius: 5px;
  display: flex; align-items: center; gap: 4px; font-size: 12px; background: var(--control-bg); }
.gl-share { height: 24px; padding: 0 12px; border-radius: 6px; background: var(--accent); color: #fff;
  font-weight: 600; font-size: 12px; display: flex; align-items: center; }
.gl-formula { height: ${FORMULA_H}px; flex: none; display: flex; align-items: center; gap: 6px;
  padding: 0 8px; border-bottom: 1px solid var(--line); }
.gl-namebox { width: 64px; height: 20px; border: 1px solid var(--line-strong); border-radius: 4px;
  padding: 0 6px; font-size: 12px; background: var(--control-bg); font-family: var(--mono); }
.gl-fx { width: 22px; height: 20px; display: flex; align-items: center; justify-content: center;
  color: var(--text-dim); }
.gl-input { flex: 1; height: 20px; padding: 0 6px; font-size: 12px; display: flex; align-items: center;
  border: 1px solid var(--line); border-radius: 4px; background: var(--control-bg); font-family: var(--mono); }
.gl-grid { flex: 1; min-height: 0; overflow: hidden; position: relative; }
.gl-table { border-collapse: separate; border-spacing: 0; table-layout: fixed; font-size: 12px; }
.gl-table td, .gl-table th { height: ${ROW_H}px; padding: 0 5px; border-right: 1px solid var(--line);
  border-bottom: 1px solid var(--line); white-space: nowrap; overflow: hidden; text-overflow: clip; }
.gl-table th { background: var(--header-bg); font-weight: 500; color: var(--text-dim); text-align: center;
  height: ${COLHEAD_H}px; }
.gl-table th.gl-rownum, .gl-table td.gl-rownum { width: ${ROWNUM_W}px; text-align: center;
  background: var(--header-bg); color: var(--text-dim); }
.gl-table tr.gl-fields td { font-weight: 600; background: var(--header-bg); color: var(--text); }
.gl-field { display: flex; align-items: center; justify-content: space-between; gap: 2px; }
.gl-field span { overflow: hidden; }
.gl-chev { width: 14px; height: 14px; flex: none; border-radius: 3px; display: flex; align-items: center;
  justify-content: center; color: var(--text-dim); }
.gl-chev.active { background: var(--accent-soft); color: var(--accent); }
.gl-table td.r { text-align: right; font-variant-numeric: tabular-nums; }
.gl-table td.sel { box-shadow: inset 0 0 0 2px var(--accent); }
.gl-tabs { height: ${TABS_H}px; flex: none; display: flex; align-items: stretch; gap: 0; padding: 0 6px;
  border-top: 1px solid var(--line); background: var(--header-bg); font-size: 12px; }
.gl-tabbtn { width: 28px; display: flex; align-items: center; justify-content: center; color: var(--text-dim); }
.gl-tab { padding: 0 14px; display: flex; align-items: center; color: var(--text-dim);
  border-right: 1px solid var(--line); }
.gl-tab.active { background: var(--win-bg); color: var(--accent); font-weight: 600;
  box-shadow: inset 0 2px 0 var(--accent); }
.gl-status { margin-left: auto; display: flex; align-items: center; color: var(--text-dim); padding-right: 6px; }
.gl-pop { position: absolute; width: 220px; background: var(--popover-bg); border-radius: 8px;
  box-shadow: var(--shadow); border: 0.5px solid var(--line-strong); padding: 6px; z-index: 50;
  font-size: 12px; display: flex; flex-direction: column; gap: 1px; }
.gl-pop .pi { height: 24px; display: flex; align-items: center; gap: 8px; padding: 0 8px; border-radius: 5px; }
.gl-pop .pi:first-child { background: var(--accent); color: #fff; }
.gl-pop hr { border: none; border-top: 1px solid var(--line); margin: 4px 2px; }
.gl-pop .cb { width: 14px; height: 14px; border-radius: 3px; border: 1px solid var(--line-strong);
  display: flex; align-items: center; justify-content: center; background: var(--control-bg); flex: none; }
.gl-pop .cb.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.gl-pop .acts { display: flex; justify-content: flex-end; gap: 6px; padding: 4px 2px 0; }
.gl-pop .btn { height: 22px; padding: 0 10px; border-radius: 5px; border: 1px solid var(--line-strong);
  display: flex; align-items: center; background: var(--control-bg); }
.gl-pop .btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.memo { padding: 18px 22px; font-size: 13px; line-height: 1.6; color: var(--text); }
.memo h1 { font-size: 18px; margin-bottom: 8px; }
`;

function buildColumns(rng: Rng): Column[] {
  const rest = rng.shuffle(COLUMN_POOL).map((c) => ({ ...c, width: c.align === "right" ? rng.int(92, 120) : rng.int(68, 118) }));
  const invoice: Column = { field: "Invoice", align: "left", width: 84, gen: () => "" };
  return [invoice, ...rest].slice(0, COL_LETTERS.length);
}

export const spreadsheet: Scene = {
  name: "spreadsheet",
  build(ctx: SceneContext): SceneRender {
    const { rng, theme, screen } = ctx;
    const layoutRng = rng.fork("layout");
    const dataRng = rng.fork("data");
    const targetRng = rng.fork("targets");

    const dock = layoutRng.chance(0.6);
    const withMemo = layoutRng.chance(0.45);
    const bottomLimit = screen.h - (dock ? DOCK_H + 6 : 6);
    const winX = layoutRng.int(withMemo ? 90 : 6, withMemo ? 220 : 70);
    const winY = MENU_BAR_H + layoutRng.int(withMemo ? 40 : 6, withMemo ? 70 : 30);
    const winW = screen.w - winX - layoutRng.int(6, 60);
    const winH = bottomLimit - winY - layoutRng.int(0, 40);

    const columns = buildColumns(layoutRng);
    const rowCount = Math.ceil((winH - TITLE_BAR_H - TOOLBAR_H - FORMULA_H - TABS_H) / ROW_H) + 2;

    // Seeded data; invoice ids are unique so cells can be named unambiguously.
    const invoiceBase = dataRng.int(1000, 8000);
    let next = invoiceBase;
    const invoiceNums = Array.from({ length: rowCount }, () => (next += dataRng.int(1, 9)));
    const invoices = dataRng
      .shuffle(invoiceNums)
      .map((n) => `INV-${n}`);
    const rows: string[][] = invoices.map((inv, r) =>
      columns.map((c, ci) => (ci === 0 ? inv : c.gen(dataRng, r))),
    );

    const selRow = dataRng.int(2, Math.min(14, rowCount - 1));
    const selCol = dataRng.int(1, 6);
    const selRef = `${COL_LETTERS[selCol]}${selRow + 2}`;
    const selValue = rows[selRow]?.[selCol] ?? "";

    // Optional open filter popover anchored under a visible field header.
    const popCol = layoutRng.chance(0.4) ? layoutRng.int(2, 8) : null;

    // ---------- HTML ----------
    const toolbarHtml =
      TOOLBAR.map((b) =>
        b === "sep"
          ? `<div class="gl-sep"></div>`
          : `<button class="gl-tb" aria-label="${b.label}" ${tgt(`tb:${b.key}`)}>${icon(b.icon)}</button>`,
      ).join("") +
      `<div class="gl-tb-right"><div class="gl-zoom" role="button" aria-label="Zoom" ${tgt("tb:zoom")}>100%${icon("chevronDown", 12)}</div>` +
      `<button class="gl-share" ${tgt("tb:share")}>Share</button></div>`;

    const formulaHtml =
      `<input class="gl-namebox" aria-label="Name Box" value="${selRef}" readonly ${tgt("formula:namebox")}>` +
      `<div class="gl-fx" role="button" aria-label="Insert function" ${tgt("formula:fx")}>${icon("fx")}</div>` +
      `<div class="gl-input" role="textbox" aria-label="Formula bar" ${tgt("formula:input")}>${esc(selValue)}</div>`;

    const tableW = ROWNUM_W + columns.reduce((s, c) => s + c.width, 0);
    const colgroup =
      `<colgroup><col style="width:${ROWNUM_W}px">` +
      columns.map((c) => `<col style="width:${c.width}px">`).join("") +
      `</colgroup>`;
    const letterRow =
      `<tr><th class="gl-rownum" aria-label="Select all" ${tgt("grid:corner")}></th>` +
      columns.map((_, i) => `<th role="columnheader" ${tgt(`col:${COL_LETTERS[i]}`)}>${COL_LETTERS[i]}</th>`).join("") +
      `</tr>`;
    const fieldRow =
      `<tr class="gl-fields"><td class="gl-rownum" role="rowheader" ${tgt("row:1")}>1</td>` +
      columns
        .map((c, i) => {
          const active = popCol === i ? " active" : "";
          return (
            `<td ${tgt(`field:${c.field}`)}><div class="gl-field"><span>${esc(c.field)}</span>` +
            `<button class="gl-chev${active}" aria-label="Filter ${esc(c.field)}" ${tgt(`chev:${c.field}`)}>${icon("chevronDown", 12, 1.6)}</button></div></td>`
          );
        })
        .join("") +
      `</tr>`;
    const bodyRows = rows
      .map((row, r) => {
        const n = r + 2;
        const cells = row
          .map((v, ci) => {
            const col = columns[ci] as Column;
            const cls = [col.align === "right" ? "r" : "", r === selRow && ci === selCol ? "sel" : ""]
              .filter(Boolean)
              .join(" ");
            return `<td role="gridcell" class="${cls}" ${tgt(`cell:${r}:${ci}`)}>${esc(v)}</td>`;
          })
          .join("");
        return `<tr><td class="gl-rownum" role="rowheader" ${tgt(`row:${n}`)}>${n}</td>${cells}</tr>`;
      })
      .join("");

    let popHtml = "";
    let popTargets: TargetSpec[] = [];
    if (popCol !== null) {
      const col = columns[popCol] as Column;
      const left = ROWNUM_W + columns.slice(0, popCol).reduce((s, c) => s + c.width, 0) + 2;
      const values = Array.from(new Set(rows.map((r) => r[popCol] ?? ""))).slice(0, 5);
      const checked = values.map(() => dataRng.chance(0.7));
      popHtml =
        `<div class="gl-pop" data-rs-layer="popover" role="dialog" aria-label="Filter ${esc(col.field)}" style="left:${left}px;top:${COLHEAD_H + ROW_H + 2}px">` +
        `<div class="pi" role="menuitem" ${tgt("pop:sort-az")}>Sort A → Z</div>` +
        `<div class="pi" role="menuitem" ${tgt("pop:sort-za")}>Sort Z → A</div><hr>` +
        values
          .map(
            (v, i) =>
              `<div class="pi" role="menuitemcheckbox" ${tgt(`pop:val:${i}`)}><span class="cb${checked[i] ? " on" : ""}">${checked[i] ? icon("checkbox", 10, 2) : ""}</span>${esc(v)}</div>`,
          )
          .join("") +
        `<hr><div class="acts"><div class="btn" role="button" ${tgt("pop:clear")}>Clear</div>` +
        `<div class="btn primary" role="button" ${tgt("pop:apply")}>Apply</div></div></div>`;
      const om: TargetSpec["hints"] = ["overlapping-modal"];
      popTargets = [
        { id: "pop:sort-za", role: "menuitem", label: "Sort Z → A", instruction: `In the open ${col.field} filter menu, choose "Sort Z → A"`, hints: om },
        { id: "pop:clear", role: "button", label: "Clear", instruction: `Click Clear in the open ${col.field} filter popover`, hints: om },
        { id: "pop:apply", role: "button", label: "Apply", instruction: `Apply the ${col.field} filter`, hints: om },
        ...values.map<TargetSpec>((v, i) => ({
          id: `pop:val:${i}`,
          role: "menuitemcheckbox",
          label: v,
          instruction: `${checked[i] ? "Uncheck" : "Check"} the "${v}" value in the open ${col.field} filter menu`,
          hints: om,
        })),
      ];
    }

    const tabsHtml =
      `<button class="gl-tabbtn" aria-label="Add sheet" ${tgt("tabs:add")}>${icon("plus", 14)}</button>` +
      `<button class="gl-tabbtn" aria-label="All sheets" ${tgt("tabs:list")}>${icon("list", 14)}</button>` +
      SHEETS.map(
        (s, i) => `<div class="gl-tab${i === 0 ? " active" : ""}" role="tab" ${tgt(`tab:${s}`)}>${esc(s)}</div>`,
      ).join("") +
      `<div class="gl-status">Count: ${rowCount}</div>`;

    const body =
      `<div class="gl-toolbar">${toolbarHtml}</div><div class="gl-formula">${formulaHtml}</div>` +
      `<div class="gl-grid"><table class="gl-table" style="width:${tableW}px">${colgroup}${letterRow}${fieldRow}${bodyRows}</table>${popHtml}</div>` +
      `<div class="gl-tabs">${tabsHtml}</div>`;

    const windows: WindowSpec[] = [];
    if (withMemo) {
      windows.push({
        id: "memo",
        title: "Standup Notes",
        x: layoutRng.int(10, 40),
        y: MENU_BAR_H + layoutRng.int(6, 20),
        w: layoutRng.int(420, 560),
        h: layoutRng.int(360, 520),
        active: false,
        body: `<div class="memo"><h1>Standup Notes</h1><p>Review Q3 pipeline totals.</p><p>Confirm EMEA renewals.</p></div>`,
      });
    }
    const title = "Q3 Pipeline.grid";
    windows.push({ id: "sheet", title, x: winX, y: winY, w: winW, h: winH, active: true, body });

    const desktop: DesktopSpec = {
      theme,
      appName: APP,
      menus: ["File", "Edit", "View", "Insert", "Format", "Data", "Window", "Help"],
      clock: seededClock(layoutRng),
      windows,
      dock,
      wallpaperHue: layoutRng.int(0, 359),
    };

    // ---------- Candidate targets ----------
    const dg: TargetSpec["hints"] = ["dense-grid"];
    const rel: TargetSpec["hints"] = ["dense-grid", "relative-spatial"];
    const pool: TargetSpec[] = [];

    for (const b of TOOLBAR) {
      if (b === "sep") continue;
      pool.push({ id: `tb:${b.key}`, role: "button", label: b.label, instruction: b.instruction, hints: [] });
    }
    pool.push(
      { id: "tb:share", role: "button", label: "Share", instruction: "Share this spreadsheet", hints: [] },
      { id: "tb:zoom", role: "button", label: "Zoom", instruction: "Open the zoom level dropdown", hints: [] },
      { id: "formula:namebox", role: "textbox", label: "Name Box", instruction: `Click the Name Box showing "${selRef}"`, hints: [] },
      { id: "formula:fx", role: "button", label: "Insert function", instruction: "Click the fx (insert function) button next to the formula bar", hints: [] },
      { id: "formula:input", role: "textbox", label: "Formula bar", instruction: "Click into the formula bar to edit the selected cell's contents", hints: [] },
      { id: "grid:corner", role: "button", label: "Select all", instruction: "Click the corner box at the top-left of the grid to select all cells", hints: dg },
      { id: "tabs:add", role: "button", label: "Add sheet", instruction: "Add a new sheet", hints: [] },
      { id: "tabs:list", role: "button", label: "All sheets", instruction: "Open the list of all sheets", hints: [] },
      ...SHEETS.slice(1).map<TargetSpec>((s) => ({ id: `tab:${s}`, role: "tab", label: s, instruction: `Switch to the "${s}" sheet`, hints: [] })),
    );
    columns.forEach((c, i) => {
      const L = COL_LETTERS[i] as string;
      pool.push({ id: `col:${L}`, role: "columnheader", label: L, instruction: `Select column ${L} by clicking its header letter`, hints: dg });
      if (popCol !== i) {
        pool.push({ id: `chev:${c.field}`, role: "button", label: `Filter ${c.field}`, instruction: `Open the filter dropdown for the "${c.field}" column`, hints: dg });
      }
    });
    for (let r = 0; r < rowCount; r++) {
      pool.push({ id: `row:${r + 2}`, role: "rowheader", label: String(r + 2), instruction: `Select row ${r + 2} by clicking its row number`, hints: dg });
      for (let ci = 1; ci < columns.length; ci++) {
        const field = (columns[ci] as Column).field;
        const inv = invoices[r] as string;
        const v = rows[r]?.[ci] ?? "";
        pool.push({ id: `cell:${r}:${ci}`, role: "gridcell", label: v, instruction: `Select the ${field} cell in the row for invoice ${inv}`, hints: rel });
      }
      pool.push({ id: `cell:${r}:0`, role: "gridcell", label: invoices[r] ?? null, instruction: `Select the cell containing ${invoices[r]}`, hints: dg });
    }
    pool.push(...popTargets);
    pool.push(...shellTargets(desktop));

    // Grid cells dominate the pool; thin them so every category is represented.
    const nonCell = pool.filter((t) => !t.id.startsWith("cell:") && !t.id.startsWith("row:"));
    const cells = targetRng.sample(pool.filter((t) => t.id.startsWith("cell:")), 40);
    const rowsT = targetRng.sample(pool.filter((t) => t.id.startsWith("row:")), 8);

    return {
      appName: APP,
      html: renderDesktop(desktop, CSS),
      windowCount: windows.length,
      targets: [...nonCell, ...cells, ...rowsT],
    };
  },
};
