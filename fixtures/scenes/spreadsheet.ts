/**
 * Dense spreadsheet: 22 narrow columns (the right-most ones clipped by the window),
 * ~30 visible rows, an icon-only formatting toolbar, filter chevrons on every table
 * header, checkbox cells and sheet tabs. Targets are tiny and repetitive on purpose.
 */

import {
  CHANNELS,
  colLetter,
  companies,
  isoDate,
  money,
  PRODUCTS,
  people,
  REGIONS,
  STATUSES,
} from "../src/data.ts";
import { icon } from "../src/icons.ts";
import type { Rng } from "../src/rng.ts";
import { desktop, MENU_BAR_H } from "../src/shell.ts";
import type { Scene, SceneContext, SceneSpec, TaskSpec } from "../src/types.ts";

const APP = "Tabulate";

interface Col {
  name: string;
  w: number;
  align: "left" | "right" | "center";
}

const COLS: readonly Col[] = [
  { name: "Invoice", w: 84, align: "left" },
  { name: "Date", w: 80, align: "left" },
  { name: "Customer", w: 132, align: "left" },
  { name: "Region", w: 66, align: "left" },
  { name: "Product", w: 100, align: "left" },
  { name: "Qty", w: 44, align: "right" },
  { name: "Unit Price", w: 76, align: "right" },
  { name: "Disc.", w: 50, align: "right" },
  { name: "Tax", w: 62, align: "right" },
  { name: "Total", w: 82, align: "right" },
  { name: "Status", w: 70, align: "center" },
  { name: "Owner", w: 78, align: "left" },
  { name: "Due", w: 80, align: "left" },
  { name: "Paid", w: 46, align: "center" },
  { name: "Channel", w: 70, align: "left" },
  { name: "Curr.", w: 46, align: "center" },
  { name: "Margin", w: 60, align: "right" },
  { name: "Terms", w: 58, align: "left" },
  { name: "Project", w: 76, align: "left" },
  { name: "PO #", w: 74, align: "left" },
  { name: "Account", w: 74, align: "left" },
  { name: "Notes", w: 140, align: "left" },
];

/** Toolbar buttons: [id, icon, accessible label, functional instruction]. */
const TOOLBAR: readonly (readonly [string, string, string, string] | "|")[] = [
  ["undo", "undo", "Undo", "Undo the last change"],
  ["redo", "redo", "Redo", "Redo the last undone change"],
  ["print", "print", "Print", "Print this spreadsheet"],
  ["paint", "paintFormat", "Paint format", "Copy formatting with the paint format tool"],
  "|",
  ["currency", "currency", "Format as currency", "Format the selected cells as currency"],
  ["percent", "percent", "Format as percent", "Format the selected cells as a percentage"],
  "|",
  ["bold", "bold", "Bold", "Make the selected text bold"],
  ["italic", "italic", "Italic", "Italicize the selected text"],
  ["underline", "underline", "Underline", "Underline the selected text"],
  ["strike", "strike", "Strikethrough", "Strike through the selected text"],
  ["textcolor", "textColor", "Text color", "Change the text color"],
  "|",
  ["fill", "fill", "Fill color", "Change the cell fill color"],
  ["borders", "borders", "Borders", "Add borders to the selected cells"],
  ["merge", "merge", "Merge cells", "Merge the selected cells"],
  "|",
  ["alignleft", "alignLeft", "Align left", "Left-align the cell contents"],
  ["aligncenter", "alignCenter", "Align center", "Center the cell contents"],
  ["alignright", "alignRight", "Align right", "Right-align the cell contents"],
  ["wrap", "wrap", "Text wrapping", "Turn on text wrapping"],
  "|",
  ["link", "link", "Insert link", "Insert a link"],
  ["comment", "comment", "Insert comment", "Add a comment to the selected cell"],
  ["chart", "chart", "Insert chart", "Insert a chart"],
  ["filter", "filter", "Create a filter", "Create a filter for the table"],
  ["freeze", "freeze", "Freeze panes", "Freeze the header rows"],
  ["functions", "fx", "Functions", "Open the functions menu"],
];

const SHEET_NAMES = [
  "Invoices", "Q3 Forecast", "Customers", "Summary", "Pivot", "Archive 2025", "Rates", "Budget",
] as const;

const CSS = `
.ss { display: flex; flex-direction: column; height: 100%; font-size: 12px; }
.ss-tbar { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; padding-left: 8px; }
.ss-doc { font-weight: 600; font-size: 13px; color: var(--fg); white-space: nowrap; }
.ss-doc small { display: block; font-weight: 400; font-size: 11px; color: var(--fg-2); }
.ss-spacer { flex: 1; }
.ss-share { display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 12px; border-radius: 6px;
  background: var(--accent); color: #fff; font-weight: 600; }
.ss-iconbtn { width: 28px; height: 26px; display: flex; align-items: center; justify-content: center; border-radius: 5px; color: var(--fg-2); }
.ss-tools { display: flex; align-items: center; gap: 1px; height: 36px; padding: 0 8px; border-bottom: 1px solid var(--line);
  background: var(--win-bg-2); flex: none; color: var(--fg); }
.ss-tools .tb { width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; border-radius: 5px; }
.ss-tools .tb.on { background: var(--accent-soft); color: var(--accent); }
.ss-tools .sep { width: 1px; height: 18px; background: var(--line); margin: 0 5px; }
.ss-tools .dd { display: flex; align-items: center; gap: 4px; height: 24px; padding: 0 6px; border-radius: 5px;
  border: 1px solid var(--line); background: var(--win-bg); font-size: 12px; margin: 0 3px; white-space: nowrap; }
.ss-fbar { display: flex; align-items: center; height: 28px; border-bottom: 1px solid var(--line); flex: none; }
.ss-name { width: 76px; height: 100%; display: flex; align-items: center; padding: 0 8px; border-right: 1px solid var(--line);
  font-family: var(--mono); font-size: 11.5px; }
.ss-fx { width: 30px; height: 100%; display: flex; align-items: center; justify-content: center; color: var(--fg-2);
  border-right: 1px solid var(--line); }
.ss-formula { padding: 0 10px; font-family: var(--mono); font-size: 11.5px; white-space: nowrap; overflow: hidden; }
.ss-grid { flex: 1; min-height: 0; overflow: hidden; position: relative; background: var(--win-bg); }
.ss-g { display: grid; position: absolute; left: 0; top: 0; }
.ss-g > div { border-right: 1px solid var(--line-2); border-bottom: 1px solid var(--line-2); white-space: nowrap;
  overflow: hidden; text-overflow: clip; padding: 0 5px; display: flex; align-items: center; }
.ss-g .ch, .ss-g .rh, .ss-g .corner { background: var(--win-bg-2); color: var(--fg-2); justify-content: center;
  font-size: 11px; border-color: var(--line); }
.ss-g .ch.sel, .ss-g .rh.sel { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.ss-g .th { font-weight: 700; background: var(--win-bg-3); justify-content: space-between; gap: 2px; }
.ss-g .th span { overflow: hidden; text-overflow: clip; min-width: 0; }
.ss-g .th .fb { width: 14px; height: 14px; border-radius: 3px; display: flex; align-items: center; justify-content: center;
  color: var(--fg-2); flex: none; }
.ss-g .th .fb.act { color: var(--accent); background: var(--accent-soft); }
.ss-g .r { justify-content: flex-end; font-variant-numeric: tabular-nums; }
.ss-g .c { justify-content: center; }
.ss-g .cur { outline: 2px solid var(--accent); outline-offset: -2px; }
.pill { font-size: 10.5px; padding: 1px 6px; border-radius: 8px; font-weight: 600; }
.pill.Paid { background: rgba(40,170,80,.16); color: #1f8f45; }
.pill.Open { background: rgba(10,100,216,.14); color: var(--accent); }
.pill.Overdue { background: rgba(220,50,50,.15); color: #d03030; }
.pill.Draft, .pill.Void { background: var(--hover); color: var(--fg-2); }
.cb { width: 13px; height: 13px; border: 1px solid var(--fg-3); border-radius: 3px; display: flex; align-items: center;
  justify-content: center; background: var(--win-bg); }
.cb.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.ss-tabs { display: flex; align-items: stretch; height: 30px; border-top: 1px solid var(--line); background: var(--win-bg-2);
  flex: none; padding: 0 6px; gap: 2px; }
.ss-tabs .tbtn { width: 28px; display: flex; align-items: center; justify-content: center; color: var(--fg-2); }
.ss-tabs .tab { display: flex; align-items: center; padding: 0 14px; color: var(--fg-2); white-space: nowrap;
  border-right: 1px solid var(--line); }
.ss-tabs .tab.active { background: var(--win-bg); color: var(--accent); font-weight: 600; box-shadow: inset 0 2px 0 var(--accent); }
.ss-tabs .sum { margin-left: auto; display: flex; align-items: center; padding: 0 10px; color: var(--fg-2); font-size: 11.5px; }
`;

interface Row {
  cells: string[];
  invoice: string;
  customer: string;
  status: string;
  paid: boolean;
}

function makeRows(rng: Rng, n: number): Row[] {
  const custs = companies(rng, n);
  const owners = people(rng, 8);
  let invNo = rng.int(10000, 80000);
  const rows: Row[] = [];
  for (let i = 0; i < n; i++) {
    invNo += rng.int(1, 3); // strictly increasing => unique invoice ids
    const qty = rng.int(1, 40);
    const unit = rng.int(19, 900) + rng.pick([0, 0.5, 0.99]);
    const disc = rng.pick([0, 0, 5, 10, 15]);
    const sub = qty * unit * (1 - disc / 100);
    const tax = sub * 0.08;
    const status = rng.pick(STATUSES);
    const paid = status === "Paid";
    const invoice = `INV-${invNo}`;
    rows.push({
      invoice,
      customer: custs[i] as string,
      status,
      paid,
      cells: [
        invoice,
        isoDate(rng),
        custs[i] as string,
        rng.pick(REGIONS),
        rng.pick(PRODUCTS),
        String(qty),
        money(unit),
        `${disc}%`,
        money(tax),
        money(sub + tax),
        status,
        rng.pick(owners),
        isoDate(rng),
        paid ? "1" : "0",
        rng.pick(CHANNELS),
        rng.pick(["USD", "USD", "EUR", "GBP"]),
        `${rng.int(8, 62)}%`,
        rng.pick(["Net 15", "Net 30", "Net 45", "Net 60"]),
        `PRJ-${rng.int(100, 999)}`,
        `PO-${rng.int(100000, 999999)}`,
        `ACC-${rng.int(1000, 9999)}`,
        rng.pick(["", "", "Follow up", "Renewal", "Split invoice", "Check VAT id", "Sent reminder"]),
      ],
    });
  }
  return rows;
}

function build(ctx: SceneContext): SceneSpec {
  const { rng, theme } = ctx;
  const winX = rng.int(18, 60);
  const winY = MENU_BAR_H + rng.int(8, 22);
  const winW = 1470 - winX - rng.int(18, 60);
  const winH = 956 - winY - rng.int(12, 30);
  const rowH = rng.pick([20, 21, 22]);
  const ROWS = 40;

  const cols = COLS.map((c) => ({ ...c, w: c.w + rng.int(-4, 6) }));
  const rows = makeRows(rng, ROWS);
  const curRow = rng.int(2, 20);
  const curCol = rng.int(0, 12);
  const activeFilter = rng.int(0, cols.length - 1);

  // --- toolbar ---------------------------------------------------------------
  const activeTools = new Set(rng.sample(["bold", "italic", "alignleft", "alignright", "wrap"], 2));
  const tools = TOOLBAR.map((t) => {
    if (t === "|") return '<div class="sep"></div>';
    const [id, ic, label] = t;
    return `<button class="tb${activeTools.has(id) ? " on" : ""}" aria-label="${label}" data-rs-target="tb-${id}">${icon(ic)}</button>`;
  });
  const zoom = `<div class="dd" data-rs-target="tb-zoom">${rng.pick(["100%", "90%", "110%"])}${icon("chevronDown", 10)}</div>`;
  const font = `<div class="dd" data-rs-target="tb-font">${rng.pick(["Helvetica", "Arial", "Inter"])}${icon("chevronDown", 10)}</div>`;
  const size = `<div class="dd" data-rs-target="tb-size">${rng.pick([10, 11, 12])}${icon("chevronDown", 10)}</div>`;
  // Insert zoom after paint format, font+size before bold.
  tools.splice(4, 0, zoom);
  tools.splice(9, 0, font, size);

  // --- grid ------------------------------------------------------------------
  const template = `40px ${cols.map((c) => `${c.w}px`).join(" ")}`;
  const cells: string[] = [`<div class="corner"></div>`];
  cols.forEach((_, j) => {
    cells.push(
      `<div class="ch${j === curCol ? " sel" : ""}" data-rs-target="colhdr-${j}">${colLetter(j)}</div>`,
    );
  });
  // Sheet row 1: table headers with filter chevrons.
  cells.push(`<div class="rh${curRow === 0 ? " sel" : ""}" data-rs-target="rowhdr-1">1</div>`);
  cols.forEach((c, j) => {
    const btn =
      `<button class="fb${j === activeFilter ? " act" : ""}" aria-label="Filter ${c.name}" ` +
      `data-rs-target="filter-${j}">${icon(j === activeFilter ? "filter" : "chevronDown", 10)}</button>`;
    cells.push(`<div class="th" data-rs-target="th-${j}"><span>${c.name}</span>${btn}</div>`);
  });
  rows.forEach((row, i) => {
    const sheetRow = i + 2;
    cells.push(
      `<div class="rh${i === curRow ? " sel" : ""}" data-rs-target="rowhdr-${sheetRow}">${sheetRow}</div>`,
    );
    row.cells.forEach((v, j) => {
      const col = cols[j] as Col;
      const cls = [col.align === "right" ? "r" : col.align === "center" ? "c" : "", i === curRow && j === curCol ? "cur" : ""]
        .filter(Boolean)
        .join(" ");
      let inner = v;
      if (col.name === "Status") inner = `<span class="pill ${v}">${v}</span>`;
      if (col.name === "Paid") {
        inner = `<span class="cb${v === "1" ? " on" : ""}" data-rs-target="paid-${i}">${v === "1" ? icon("check", 9) : ""}</span>`;
      }
      cells.push(`<div class="${cls}" data-rs-target="cell-${i}-${j}">${inner}</div>`);
    });
  });
  const grid = `<div class="ss-g" style="grid-template-columns:${template};grid-auto-rows:${rowH}px">${cells.join("")}</div>`;

  // --- formula bar + tabs ----------------------------------------------------
  const curValue = rows[curRow]?.cells[curCol] ?? "";
  const formula = /^[\d,.]+$/.test(curValue) && curCol >= 8 ? `=ROUND(${colLetter(5)}${curRow + 2}*${colLetter(6)}${curRow + 2}, 2)` : curValue;
  const nSheets = rng.int(4, 6);
  const sheets = ["Invoices", ...rng.sample(SHEET_NAMES.slice(1), nSheets - 1)];
  const activeSheet = rng.int(0, 1);
  const tabs = sheets
    .map((s, i) => `<div class="tab${i === activeSheet ? " active" : ""}" data-rs-target="sheet-${i}">${s}</div>`)
    .join("");

  const content = `
<div class="ss">
  <div class="ss-tools">${tools.join("")}</div>
  <div class="ss-fbar">
    <div class="ss-name" data-rs-target="namebox">${colLetter(curCol)}${curRow + 2}</div>
    <div class="ss-fx" data-rs-target="fbar-fx" aria-label="Insert function">${icon("fx", 14)}</div>
    <div class="ss-formula">${formula}</div>
  </div>
  <div class="ss-grid">${grid}</div>
  <div class="ss-tabs">
    <button class="tbtn" aria-label="Add sheet" data-rs-target="sheet-add">${icon("plus", 14)}</button>
    <button class="tbtn" aria-label="All sheets" data-rs-target="sheet-list">${icon("alignLeft", 14)}</button>
    ${tabs}
    <div class="sum">Sum: ${money(rng.int(1000, 90000) + 0.5)}</div>
  </div>
</div>`;

  const docTitle = rng.pick(["Invoices FY26", "Billing ledger", "Accounts receivable", "Q3 invoices"]);
  const toolbar = `
<div class="ss-tbar">
  <div class="ss-doc">${docTitle}<small>Edited ${rng.int(2, 50)} minutes ago</small></div>
  <div class="ss-spacer"></div>
  <button class="ss-iconbtn" aria-label="Comments" data-rs-target="tt-comments">${icon("comment")}</button>
  <button class="ss-iconbtn" aria-label="Search" data-rs-target="tt-search">${icon("search")}</button>
  <button class="ss-iconbtn" aria-label="More" data-rs-target="tt-more">${icon("more")}</button>
  <button class="ss-share" data-rs-target="tt-share">${icon("share", 14)}Share</button>
</div>`;

  const bodyHtml = desktop({
    theme,
    appName: APP,
    menus: ["File", "Edit", "View", "Insert", "Format", "Data"],
    windows: [{ title: docTitle, x: winX, y: winY, w: winW, h: winH, content, active: true, toolbar, toolbarH: 46 }],
    rng,
  });

  // --- tasks -----------------------------------------------------------------
  const pool: TaskSpec[][] = [];
  const visibleRows = Math.min(ROWS, 26);
  const visibleCols = 14; // columns reliably on screen; capture rejects any clipped proposal anyway

  // Toolbar icons (icon-only).
  pool.push(
    rng.sample(TOOLBAR.filter((t) => t !== "|"), 3).map((t) => {
      const [id, , label, how] = t as readonly [string, string, string, string];
      return {
        target: `tb-${id}`,
        instruction: rng.bool() ? how : `Click the ${label} button in the toolbar`,
        role: "button",
        label,
      };
    }),
  );
  // Filter chevrons (micro, dense).
  pool.push(
    rng.sample([...Array(visibleCols).keys()], 2).map((j) => {
      const name = (cols[j] as Col).name;
      return {
        target: `filter-${j}`,
        instruction: rng.pick([
          `Open the filter menu for the ${name} column`,
          `Click the filter dropdown arrow in the "${name}" header`,
        ]),
        role: "button",
        label: `Filter ${name}`,
        denseGrid: true,
        relativeSpatial: true,
      };
    }),
  );
  // Data cells addressed by invoice (relative).
  pool.push(
    rng.sample([...Array(visibleRows).keys()], 2).map((i) => {
      const j = rng.pick([3, 5, 9, 10, 11, 12]);
      const row = rows[i] as Row;
      const name = (cols[j] as Col).name;
      return {
        target: `cell-${i}-${j}`,
        instruction: rng.pick([
          `Click the ${name} cell for invoice ${row.invoice}`,
          `Select the ${name} value in the row for ${row.customer}`,
        ]),
        role: "gridcell",
        label: row.cells[j] ?? null,
        denseGrid: true,
        relativeSpatial: true,
      };
    }),
  );
  // Paid checkboxes (micro).
  pool.push(
    rng.sample([...Array(visibleRows).keys()], 1).map((i) => {
      const row = rows[i] as Row;
      return {
        target: `paid-${i}`,
        instruction: `${row.paid ? "Uncheck" : "Check"} the Paid checkbox for invoice ${row.invoice}`,
        role: "checkbox",
        label: `Paid ${row.invoice}`,
        denseGrid: true,
        relativeSpatial: true,
      };
    }),
  );
  // Column letters and row numbers.
  const cj = rng.int(0, visibleCols - 1);
  const ri = rng.int(2, visibleRows);
  pool.push([
    {
      target: `colhdr-${cj}`,
      instruction: `Select column ${colLetter(cj)} by clicking its column header`,
      role: "columnheader",
      label: colLetter(cj),
      denseGrid: true,
    },
    {
      target: `rowhdr-${ri}`,
      instruction: `Select row ${ri} by clicking its row number`,
      role: "rowheader",
      label: String(ri),
      denseGrid: true,
    },
  ]);
  // Sheet tabs and chrome.
  const si = rng.int(0, sheets.length - 1);
  pool.push([
    {
      target: `sheet-${si}`,
      instruction: `Switch to the "${sheets[si]}" sheet`,
      role: "tab",
      label: sheets[si] ?? null,
    },
    rng.pick<TaskSpec>([
      { target: "sheet-add", instruction: "Add a new sheet", role: "button", label: "Add sheet" },
      { target: "fbar-fx", instruction: "Click the fx button in the formula bar", role: "button", label: "Insert function" },
      { target: "tt-share", instruction: "Share this spreadsheet", role: "button", label: "Share" },
      { target: "tt-comments", instruction: "Open the comments panel", role: "button", label: "Comments" },
      { target: "tb-zoom", instruction: "Open the zoom level dropdown", role: "button", label: "Zoom" },
      { target: "namebox", instruction: "Click the name box showing the current cell reference", role: "textbox", label: "Name box" },
      { target: "win-close", instruction: "Close the spreadsheet window", role: "button", label: "Close" },
    ]),
  ]);

  const tasks = pool.flat();
  return { appName: APP, bodyHtml, css: CSS, tasks, windowCount: 1, overlay: false };
}

export const spreadsheet: Scene = { id: "spreadsheet", build };
