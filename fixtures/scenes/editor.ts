/**
 * Icon-heavy code editor: icon-only activity bar, explorer header micro-buttons,
 * editor tabs with tiny close buttons, a breakpoint gutter, a bottom panel with
 * icon actions and a dense status bar. Dark mode uses deliberately dim inactive icons.
 */

import { icon } from "../src/icons.ts";
import type { Rng } from "../src/rng.ts";
import { desktop, MENU_BAR_H } from "../src/shell.ts";
import type { Scene, SceneContext, SceneSpec, TaskSpec } from "../src/types.ts";

const APP = "Driftcode";

const ACTIVITY = [
  ["files", "files", "Explorer", "Open the Explorer view"],
  ["search", "search", "Search", "Open the Search view in the sidebar"],
  ["branch", "branch", "Source Control", "Open the Source Control view"],
  ["bug", "bug", "Run and Debug", "Open the Run and Debug view"],
  ["blocks", "blocks", "Extensions", "Open the Extensions view"],
] as const;
const ACTIVITY_BOTTOM = [
  ["user", "user", "Accounts", "Open the Accounts menu"],
  ["gear", "gear", "Manage", "Open the settings (gear) menu"],
] as const;

const EXPLORER_ACTIONS = [
  ["newFile", "newFile", "New File", "Create a new file from the Explorer header"],
  ["newFolder", "newFolder", "New Folder", "Create a new folder from the Explorer header"],
  ["refresh", "refresh", "Refresh Explorer", "Refresh the file explorer"],
  ["collapse", "collapse", "Collapse Folders", "Collapse all folders in the explorer"],
] as const;

const PROJECTS = ["tidepool", "lanternfish", "cobalt-api", "orchard-web", "quillbase"] as const;
const DIRS = ["src", "tests", "scripts", "docs", "config", "assets"] as const;
const SRC_FILES = [
  "main.ts", "server.ts", "router.ts", "utils.ts", "db.ts", "auth.ts", "cache.ts", "queue.ts",
  "config.ts", "logger.ts", "types.ts", "metrics.ts", "worker.ts", "session.ts",
] as const;
const ROOT_FILES = ["package.json", "README.md", "tsconfig.json", ".gitignore", "Dockerfile", "Makefile"] as const;
const BRANCHES = ["main", "feat/rate-limit", "fix/cache-ttl", "dev", "release/2.4"] as const;

const IDENT = [
  "config", "client", "result", "items", "cache", "request", "user", "timeout", "retries",
  "payload", "handler", "queue", "logger", "session", "limit", "offset", "token",
] as const;

const CSS = `
.ed { display: flex; height: 100%; font-size: 12.5px; }
.ed-tb { display: flex; align-items: center; flex: 1; gap: 4px; padding-left: 10px; }
.ed-tb .ib { width: 26px; height: 24px; display: flex; align-items: center; justify-content: center; border-radius: 5px; color: var(--fg-2); }
.ed-cmd { margin: 0 auto; width: 380px; height: 24px; border-radius: 6px; border: 1px solid var(--line); background: var(--win-bg);
  display: flex; align-items: center; justify-content: center; gap: 6px; color: var(--fg-2); font-size: 12px; }
.ed-act { width: 46px; flex: none; display: flex; flex-direction: column; align-items: center; padding: 6px 0; gap: 4px;
  background: var(--ed-act-bg); border-right: 1px solid var(--line); }
.ed-act .ai { width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; color: var(--ed-dim); border-radius: 6px; position: relative; }
.ed-act .ai.on { color: var(--fg); }
.ed-act .ai.on::before { content: ""; position: absolute; left: -5px; top: 6px; bottom: 6px; width: 2px; background: var(--accent); }
.ed-act .badge { position: absolute; right: 3px; bottom: 3px; min-width: 15px; height: 15px; border-radius: 8px; background: var(--accent);
  color: #fff; font-size: 9px; font-weight: 700; display: flex; align-items: center; justify-content: center; padding: 0 3px; }
.ed-act .grow { flex: 1; }
.ed-side { width: var(--side-w); flex: none; background: var(--win-bg-2); border-right: 1px solid var(--line); display: flex; flex-direction: column; }
.ed-sh { height: 32px; display: flex; align-items: center; padding: 0 6px 0 14px; font-size: 11px; font-weight: 700; letter-spacing: .04em;
  color: var(--fg-2); white-space: nowrap; }
.ed-sh .ttl { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.ed-sh .acts { margin-left: auto; display: flex; gap: 1px; }
.ed-sh .xb { width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; color: var(--ed-dim); border-radius: 4px; }
.ed-tree .ti { height: 22px; display: flex; align-items: center; gap: 4px; white-space: nowrap; color: var(--fg); }
.ed-tree .ti .tw { width: 16px; height: 16px; display: flex; align-items: center; justify-content: center; color: var(--fg-2); flex: none; }
.ed-tree .ti .fi { color: var(--ed-dim); }
.ed-tree .ti.sel { background: var(--accent-soft); }
.ed-tree .ti .nm { padding-right: 6px; }
.ed-tree .ti.mod .nm { color: #d19a3a; }
.ed-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ed-tabs { height: 34px; display: flex; background: var(--win-bg-2); border-bottom: 1px solid var(--line); flex: none; overflow: hidden; }
.ed-tab { display: flex; align-items: center; gap: 6px; padding: 0 8px 0 12px; border-right: 1px solid var(--line); color: var(--fg-2); white-space: nowrap; }
.ed-tab.on { background: var(--win-bg); color: var(--fg); box-shadow: inset 0 -2px 0 var(--accent); }
.ed-tab .tx { width: 18px; height: 18px; display: flex; align-items: center; justify-content: center; border-radius: 4px; color: var(--ed-dim); }
.ed-tab .tx.mod { color: var(--fg-2); }
.ed-crumb { height: 24px; display: flex; align-items: center; gap: 4px; padding: 0 14px; color: var(--fg-2); font-size: 12px; flex: none; }
.ed-code { flex: 1; min-height: 0; overflow: hidden; font-family: var(--mono); font-size: 12.5px; background: var(--win-bg); }
.ed-ln { display: flex; height: 19px; align-items: center; white-space: pre; }
.ed-ln.cur { background: var(--hover); }
.ed-ln .gl { width: 18px; height: 19px; flex: none; display: flex; align-items: center; justify-content: center; }
.ed-ln .bp { width: 9px; height: 9px; border-radius: 50%; background: #e5484d; }
.ed-ln .no { width: 38px; text-align: right; padding-right: 8px; color: var(--ed-dim); flex: none; }
.ed-ln .fold { width: 14px; flex: none; color: var(--ed-dim); display: flex; align-items: center; justify-content: center; height: 19px; }
.k { color: var(--ed-kw); } .s { color: var(--ed-str); } .n { color: var(--ed-num); } .c { color: var(--ed-dim); font-style: italic; } .f { color: var(--ed-fn); }
.ed-panel { height: var(--panel-h); flex: none; border-top: 1px solid var(--line); display: flex; flex-direction: column; background: var(--win-bg); }
.ed-ph { height: 30px; display: flex; align-items: center; padding: 0 8px 0 12px; gap: 16px; font-size: 11px; font-weight: 600;
  letter-spacing: .03em; color: var(--fg-2); flex: none; }
.ed-ph .pt.on { color: var(--fg); box-shadow: inset 0 -1px 0 var(--fg); padding: 6px 0; }
.ed-ph .acts { margin-left: auto; display: flex; gap: 2px; }
.ed-ph .xb { width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; color: var(--ed-dim); border-radius: 4px; }
.ed-term { padding: 4px 14px; font-family: var(--mono); font-size: 12px; color: var(--fg); white-space: pre; line-height: 18px; }
.ed-status { height: 24px; flex: none; display: flex; align-items: center; background: var(--ed-status-bg); color: var(--ed-status-fg); font-size: 11.5px; }
.ed-status .si { height: 100%; display: flex; align-items: center; gap: 4px; padding: 0 8px; white-space: nowrap; }
.ed-status .grow { flex: 1; }
:root { --ed-act-bg: #e9e9ed; --ed-dim: #8a8a92; --ed-kw: #a626a4; --ed-str: #3c8a2e; --ed-num: #b76b01; --ed-fn: #2f5fd0;
  --ed-status-bg: #0a64d8; --ed-status-fg: #fff; }
:root[data-theme="dark"] { --ed-act-bg: #18181a; --ed-dim: #5d5d64; --ed-kw: #c678dd; --ed-str: #98c379; --ed-num: #d19a66;
  --ed-fn: #61afef; --ed-status-bg: #222226; --ed-status-fg: #8f8f96; }
`;

interface TreeItem {
  id: string;
  name: string;
  depth: number;
  dir: boolean;
  open: boolean;
  modified: boolean;
}

function codeLine(rng: Rng, depth: number): string {
  const ind = "  ".repeat(depth);
  const id = rng.pick(IDENT);
  const id2 = rng.pick(IDENT.filter((x) => x !== id));
  switch (rng.int(0, 5)) {
    case 0:
      return `${ind}<span class="k">const</span> ${id} = <span class="k">await</span> <span class="f">${id2}.load</span>(<span class="s">"${rng.pick(IDENT)}"</span>);`;
    case 1:
      return `${ind}<span class="k">if</span> (${id}.length &gt; <span class="n">${rng.int(1, 500)}</span>) {`;
    case 2:
      return `${ind}<span class="k">return</span> ${id}.${id2};`;
    case 3:
      return `${ind}<span class="c">// ${rng.pick(["TODO: handle retries", "keep in sync with schema", "see RFC 7231 §6", "cheap path first"])}</span>`;
    case 4:
      return `${ind}<span class="f">${id}.set</span>(<span class="s">"${id2}"</span>, <span class="n">${rng.int(0, 9999)}</span>);`;
    default:
      return `${ind}<span class="k">await</span> <span class="f">${id2}</span>(${id}, opts);`;
  }
}

function build(ctx: SceneContext): SceneSpec {
  const { rng, theme } = ctx;
  const winX = rng.int(14, 70);
  const winY = MENU_BAR_H + rng.int(6, 24);
  const winW = 1470 - winX - rng.int(14, 70);
  const winH = 956 - winY - rng.int(10, 28);
  const sideW = rng.int(210, 260);
  const panelH = rng.int(150, 210);
  const project = rng.pick(PROJECTS);
  const branch = rng.pick(BRANCHES);

  // --- explorer tree -----------------------------------------------------------
  const tree: TreeItem[] = [];
  const dirs = rng.sample(DIRS, rng.int(3, 5));
  if (!dirs.includes("src")) dirs[0] = "src";
  const srcFiles: string[] = rng.sample(SRC_FILES, rng.int(6, 10)).sort();
  const modified = new Set(rng.sample(srcFiles, 2));
  for (const d of dirs.sort()) {
    const open = d === "src";
    tree.push({ id: `dir-${d}`, name: d, depth: 0, dir: true, open, modified: false });
    if (open) {
      for (const f of srcFiles) {
        tree.push({ id: `file-${f}`, name: f, depth: 1, dir: false, open: false, modified: modified.has(f) });
      }
    }
  }
  for (const f of rng.sample(ROOT_FILES, 4).sort()) {
    tree.push({ id: `file-${f}`, name: f, depth: 0, dir: false, open: false, modified: false });
  }
  const openTabs = srcFiles.slice(0, rng.int(4, 6));
  const activeTab = rng.int(0, openTabs.length - 1);
  const activeFile = openTabs[activeTab] as string;

  const treeHtml = tree
    .map((t) => {
      const tw = t.dir
        ? `<span class="tw" data-rs-target="twisty-${t.name}">${icon(t.open ? "chevronDown" : "chevronRight", 12)}</span>`
        : `<span class="tw"></span>`;
      const fi = `<span class="fi">${icon(t.dir ? "folder" : "file", 14)}</span>`;
      const cls = ["ti", t.name === activeFile ? "sel" : "", t.modified ? "mod" : ""].filter(Boolean).join(" ");
      return `<div class="${cls}" style="padding-left:${8 + t.depth * 14}px">${tw}${fi}<span class="nm" data-rs-target="${t.id}">${t.name}</span></div>`;
    })
    .join("");

  // --- activity bar --------------------------------------------------------------
  const activeView = 0;
  const scmCount = modified.size;
  const act =
    ACTIVITY.map(
      ([id, ic, label], i) =>
        `<button class="ai${i === activeView ? " on" : ""}" aria-label="${label}" data-rs-target="act-${id}">${icon(ic, 22)}${
          id === "branch" ? `<span class="badge">${scmCount}</span>` : ""
        }</button>`,
    ).join("") +
    `<div class="grow"></div>` +
    ACTIVITY_BOTTOM.map(
      ([id, ic, label]) => `<button class="ai" aria-label="${label}" data-rs-target="act-${id}">${icon(ic, 22)}</button>`,
    ).join("");

  const explorerActs = EXPLORER_ACTIONS.map(
    ([id, ic, label]) => `<button class="xb" aria-label="${label}" data-rs-target="ex-${id}">${icon(ic, 15)}</button>`,
  ).join("");

  // --- editor -------------------------------------------------------------------
  const tabs = openTabs
    .map((f, i) => {
      const mod = modified.has(f);
      return `<div class="ed-tab${i === activeTab ? " on" : ""}" data-rs-target="tab-${f}">${icon("file", 13)}<span>${f}</span>` +
        `<button class="tx${mod ? " mod" : ""}" aria-label="Close ${f}" data-rs-target="tabx-${f}">${icon(mod ? "dot" : "close", mod ? 10 : 12)}</button></div>`;
    })
    .join("");

  const nLines = 34;
  const curLine = rng.int(3, 24);
  const bps = new Set(rng.sample([...Array(26).keys()].map((i) => i + 1), rng.int(1, 3)));
  let depth = 0;
  const lines: string[] = [];
  for (let n = 1; n <= nLines; n++) {
    const text = n === 1 ? `<span class="k">import</span> { ${rng.pick(IDENT)} } <span class="k">from</span> <span class="s">"./${rng.pick(SRC_FILES).replace(".ts", "")}"</span>;` : codeLine(rng, depth);
    const opens = text.endsWith("{");
    const fold = opens ? `<span class="fold" data-rs-target="fold-${n}">${icon("chevronDown", 11)}</span>` : `<span class="fold"></span>`;
    lines.push(
      `<div class="ed-ln${n === curLine ? " cur" : ""}"><span class="gl" data-rs-target="gutter-${n}">${bps.has(n) ? '<span class="bp"></span>' : ""}</span>` +
        `<span class="no" data-rs-target="lineno-${n}">${n}</span>${fold}<span>${text}</span></div>`,
    );
    if (opens) depth = Math.min(depth + 1, 3);
    else if (depth > 0 && rng.bool(0.3)) {
      depth -= 1;
      lines.push(`<div class="ed-ln"><span class="gl"></span><span class="no">${++n}</span><span class="fold"></span><span>${"  ".repeat(depth)}}</span></div>`);
    }
  }

  const errors = rng.int(0, 4);
  const warnings = rng.int(0, 9);
  const panelTab = rng.int(0, 2);
  const panelTabs = ["Problems", "Output", "Terminal"]
    .map((p, i) => `<span class="pt${i === panelTab ? " on" : ""}" data-rs-target="ptab-${p.toLowerCase()}">${p.toUpperCase()}</span>`)
    .join("");
  const panelActs = [
    ["plus", "plus", "New Terminal"],
    ["split", "split", "Split Terminal"],
    ["trash", "trash", "Kill Terminal"],
    ["max", "maximize", "Maximize Panel"],
    ["close", "close", "Close Panel"],
  ]
    .map(([id, ic, label]) => `<button class="xb" aria-label="${label}" data-rs-target="pa-${id}">${icon(ic as string, 14)}</button>`)
    .join("");
  const nTests = rng.int(20, 300);
  const term = [
    `<span style="color:var(--ed-str)">➜</span>  ${project} git:(${branch}) npm test`,
    `> ${project}@${rng.int(1, 4)}.${rng.int(0, 20)}.${rng.int(0, 9)} test`,
    ` PASS  tests/${rng.pick(SRC_FILES).replace(".ts", ".test.ts")} (${rng.int(1, 9)}.${rng.int(10, 99)} s)`,
    `Tests: ${nTests} passed, ${nTests} total`,
  ].join("\n");

  const lnCol = `Ln ${curLine}, Col ${rng.int(1, 40)}`;
  const status = `
<div class="ed-status">
  <div class="si" data-rs-target="st-branch">${icon("branch", 13)}${branch}</div>
  <div class="si" data-rs-target="st-problems">${icon("error", 13)}${errors} ${icon("warning", 13)}${warnings}</div>
  <div class="grow"></div>
  <div class="si" data-rs-target="st-lncol">${lnCol}</div>
  <div class="si" data-rs-target="st-indent">Spaces: 2</div>
  <div class="si" data-rs-target="st-enc">UTF-8</div>
  <div class="si" data-rs-target="st-eol">LF</div>
  <div class="si" data-rs-target="st-lang">TypeScript</div>
  <div class="si" data-rs-target="st-bell" aria-label="Notifications">${icon("bell", 13)}</div>
</div>`;

  const content = `
<div style="display:flex;flex-direction:column;height:100%;--side-w:${sideW}px;--panel-h:${panelH}px">
<div class="ed" style="flex:1;min-height:0">
  <div class="ed-act">${act}</div>
  <div class="ed-side">
    <div class="ed-sh"><span class="ttl">EXPLORER: ${project.toUpperCase()}</span><div class="acts">${explorerActs}</div></div>
    <div class="ed-tree">${treeHtml}</div>
  </div>
  <div class="ed-main">
    <div class="ed-tabs">${tabs}</div>
    <div class="ed-crumb">src ${icon("chevronRight", 10)} ${activeFile} ${icon("chevronRight", 10)} ${rng.pick(IDENT)}</div>
    <div class="ed-code">${lines.join("")}</div>
    <div class="ed-panel"><div class="ed-ph">${panelTabs}<div class="acts">${panelActs}</div></div><div class="ed-term">${term}</div></div>
  </div>
</div>
${status}
</div>`;

  const toolbar = `
<div class="ed-tb">
  <button class="ib" aria-label="Toggle Sidebar" data-rs-target="tb-sidebar">${icon("sidebar")}</button>
  <button class="ib" aria-label="Go Back" data-rs-target="tb-back">${icon("chevronLeft")}</button>
  <button class="ib" aria-label="Go Forward" data-rs-target="tb-fwd">${icon("chevronRight")}</button>
  <div class="ed-cmd" data-rs-target="tb-cmd">${icon("search", 13)}${project}</div>
  <button class="ib" aria-label="Run" data-rs-target="tb-run">${icon("play")}</button>
  <button class="ib" aria-label="Split Editor" data-rs-target="tb-split">${icon("split")}</button>
  <button class="ib" aria-label="More Actions" data-rs-target="tb-more">${icon("more")}</button>
</div>`;

  const bodyHtml = desktop({
    theme,
    appName: APP,
    menus: ["File", "Edit", "Selection", "View", "Go", "Run"],
    windows: [{ title: project, x: winX, y: winY, w: winW, h: winH, content, active: true, toolbar, toolbarH: 38 }],
    rng,
  });

  // --- tasks -------------------------------------------------------------------
  const tasks: TaskSpec[] = [];
  for (const [id, , label, how] of rng.sample([...ACTIVITY, ...ACTIVITY_BOTTOM], 2)) {
    tasks.push({ target: `act-${id}`, instruction: how, role: "button", label });
  }
  const [exId, , exLabel, exHow] = rng.pick(EXPLORER_ACTIONS);
  tasks.push({ target: `ex-${exId}`, instruction: exHow, role: "button", label: exLabel });

  const closeTab = rng.pick(openTabs.filter((f) => !modified.has(f)).concat(openTabs[0] as string));
  tasks.push({
    target: `tabx-${closeTab}`,
    instruction: modified.has(closeTab) ? `Close the ${closeTab} tab (it has unsaved changes)` : `Close the ${closeTab} editor tab`,
    role: "button",
    label: `Close ${closeTab}`,
    relativeSpatial: true,
  });
  const otherTab = rng.pick(openTabs.filter((_, i) => i !== activeTab));
  tasks.push({ target: `tab-${otherTab}`, instruction: `Switch to the ${otherTab} tab`, role: "tab", label: otherTab });

  const notOpen = tree.filter((t) => !t.dir && !openTabs.includes(t.name));
  const fileT = rng.pick(notOpen.length ? notOpen : tree.filter((t) => !t.dir));
  tasks.push({ target: fileT.id, instruction: `Open ${fileT.name} from the file explorer`, role: "treeitem", label: fileT.name });

  const closedDir = tree.filter((t) => t.dir && !t.open);
  if (closedDir.length) {
    const d = rng.pick(closedDir);
    tasks.push({
      target: `twisty-${d.name}`,
      instruction: `Expand the ${d.name} folder using its disclosure arrow`,
      role: "button",
      label: `Expand ${d.name}`,
      relativeSpatial: true,
    });
  }

  const bpLine = rng.pick([...Array(18).keys()].map((i) => i + 2).filter((n) => !bps.has(n)));
  tasks.push({
    target: `gutter-${bpLine}`,
    instruction: `Set a breakpoint on line ${bpLine} by clicking the gutter to the left of its line number`,
    role: "button",
    label: null,
    relativeSpatial: true,
    denseGrid: true,
  });

  const [paId, label] = rng.pick([
    ["plus", "New Terminal"],
    ["trash", "Kill Terminal"],
    ["max", "Maximize Panel"],
    ["close", "Close Panel"],
    ["split", "Split Terminal"],
  ] as const);
  const paHow: Record<string, string> = {
    plus: "Open a new terminal from the panel toolbar",
    trash: "Kill the current terminal",
    max: "Maximize the bottom panel",
    close: "Close the bottom panel",
    split: "Split the terminal",
  };
  tasks.push({ target: `pa-${paId}`, instruction: paHow[paId] as string, role: "button", label });

  tasks.push(
    rng.pick<TaskSpec>([
      { target: "st-lncol", instruction: `Click the "${lnCol}" indicator in the status bar`, role: "button", label: lnCol },
      { target: "st-branch", instruction: `Click the current branch name (${branch}) in the status bar`, role: "button", label: branch },
      { target: "st-problems", instruction: "Click the errors and warnings counter in the status bar", role: "button", label: "Problems" },
      { target: "st-eol", instruction: "Change the line ending setting from the status bar", role: "button", label: "LF" },
      { target: "st-bell", instruction: "Open notifications from the status bar", role: "button", label: "Notifications" },
      { target: "st-lang", instruction: "Change the language mode from the status bar", role: "button", label: "TypeScript" },
    ]),
    rng.pick<TaskSpec>([
      { target: "tb-run", instruction: "Click the Run button in the title bar", role: "button", label: "Run" },
      { target: "tb-split", instruction: "Split the editor", role: "button", label: "Split Editor" },
      { target: "tb-sidebar", instruction: "Toggle the sidebar", role: "button", label: "Toggle Sidebar" },
      { target: "tb-back", instruction: "Go back to the previous location", role: "button", label: "Go Back" },
      { target: "tb-cmd", instruction: "Open the command search field in the title bar", role: "textbox", label: project },
    ]),
  );
  const panelOther = ["problems", "output", "terminal"].filter((_, i) => i !== panelTab);
  const pt = rng.pick(panelOther);
  tasks.push({ target: `ptab-${pt}`, instruction: `Switch the bottom panel to the ${pt[0]?.toUpperCase()}${pt.slice(1)} tab`, role: "tab", label: pt });

  return { appName: APP, bodyHtml, css: CSS, tasks, windowCount: 1, overlay: false };
}

export const editor: Scene = { id: "editor", build };
