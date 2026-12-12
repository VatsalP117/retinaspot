/**
 * Ambiguous distractor layout: a member table where every row has the same Edit /
 * Copy / Delete buttons and the same toggle, so the target is only identifiable by its
 * row (name) or ordinal position. A background notes window sits partly behind the
 * front window (multi-window), and some seeds open a context menu on one row.
 */

import { people } from "../src/data.ts";
import { icon } from "../src/icons.ts";
import type { Rng } from "../src/rng.ts";
import { desktop, MENU_BAR_H, type WindowSpec } from "../src/shell.ts";
import type { Scene, SceneContext, SceneSpec, TaskSpec } from "../src/types.ts";

const APP = "Rosterly";
const BG_APP = "Jotter";

const ROLES = ["Owner", "Admin", "Editor", "Viewer", "Billing"] as const;
const TEAMS = ["Platform", "Design", "Growth", "Support", "Data", "Mobile"] as const;
const NOTES = [
  "Grocery list", "Trip ideas", "Book notes", "Meeting prep", "Gift ideas", "Workout plan",
  "Recipes to try", "Garden plan", "Reading list", "Weekend errands",
] as const;
const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"] as const;

const CSS = `
.ds { display: flex; flex-direction: column; height: 100%; font-size: 13px; position: relative; }
.ds-top { height: 56px; flex: none; display: flex; align-items: center; gap: 10px; padding: 0 22px; border-bottom: 1px solid var(--line); }
.ds-top h1 { margin: 0; font-size: 17px; }
.ds-top .cnt { color: var(--fg-2); }
.ds-top .sp { flex: 1; }
.ds-search { width: 220px; height: 30px; border: 1px solid var(--line); border-radius: 7px; display: flex; align-items: center; gap: 6px; padding: 0 9px; color: var(--fg-3); }
.btn { height: 30px; padding: 0 12px; border-radius: 7px; border: 1px solid var(--line); background: var(--win-bg); display: inline-flex; align-items: center; justify-content: center; gap: 5px; font-weight: 600; white-space: nowrap; }
.btn.pri { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn.sm { height: 26px; padding: 0 9px; font-size: 12px; font-weight: 500; }
.btn.ic { width: 28px; height: 26px; padding: 0; color: var(--fg-2); }
.ds-tabs { display: flex; gap: 18px; padding: 0 22px; border-bottom: 1px solid var(--line); flex: none; }
.ds-tabs div { padding: 10px 0; color: var(--fg-2); }
.ds-tabs .on { color: var(--fg); box-shadow: inset 0 -2px 0 var(--accent); font-weight: 600; }
.ds-tbl { flex: 1; min-height: 0; overflow: hidden; padding: 0 22px; }
.ds-row { display: grid; grid-template-columns: 34px 1.6fr 2fr 1fr 1fr 64px var(--acts-w); align-items: center; height: var(--row-h);
  border-bottom: 1px solid var(--line-2); gap: 10px; }
.ds-row.hd { height: 34px; color: var(--fg-2); font-size: 11.5px; font-weight: 700; letter-spacing: .03em; text-transform: uppercase; }
.ds-row .av { width: 28px; height: 28px; border-radius: 50%; color: #fff; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.ds-row .nm { font-weight: 600; white-space: nowrap; }
.ds-row .em { color: var(--fg-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ds-row .role { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border: 1px solid var(--line); border-radius: 6px; font-size: 12px; justify-self: start; }
.ds-row .acts { display: flex; gap: 6px; justify-content: flex-end; }
.tg { width: 34px; height: 20px; border-radius: 10px; background: var(--line); position: relative; }
.tg::after { content: ""; position: absolute; left: 2px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
.tg.on { background: #2fbf71; }
.tg.on::after { left: 16px; }
.ctx { position: absolute; z-index: 40; width: 220px; padding: 5px; background: var(--win-bg); border: 1px solid var(--line); border-radius: 9px;
  box-shadow: 0 12px 34px rgba(0,0,0,.25); }
.ctx .ci { height: 26px; display: flex; align-items: center; gap: 8px; padding: 0 9px; border-radius: 5px; }
.ctx .ci.danger { color: #e5484d; }
.ctx .sepl { height: 1px; background: var(--line); margin: 4px 6px; }
.jt { display: flex; height: 100%; font-size: 13px; }
.jt-list { width: 230px; flex: none; border-right: 1px solid var(--line); background: var(--win-bg-2); padding: 8px; }
.jt-item { padding: 8px 10px; border-radius: 7px; margin-bottom: 2px; }
.jt-item b { display: block; font-size: 13px; }
.jt-item span { color: var(--fg-2); font-size: 11.5px; }
.jt-item.on { background: #f5c542; color: #1d1d1f; }
.jt-item.on span { color: #5b4a12; }
.jt-doc { flex: 1; padding: 18px 22px; line-height: 1.6; color: var(--fg); }
.jt-doc h2 { margin: 0 0 8px; font-size: 18px; }
`;

const AV = ["#d9534f", "#5b8def", "#2fa36b", "#b067d1", "#e08a2e", "#2a9db0", "#c4568d", "#6f7fd8"] as const;

function notesWindow(rng: Rng, x: number, y: number, w: number, h: number): { win: WindowSpec; notes: string[] } {
  const notes = rng.sample(NOTES, 6);
  const on = rng.int(0, 2);
  const list = notes
    .map((n, i) => `<div class="jt-item${i === on ? " on" : ""}" data-rs-target="note-${i}"><b>${n}</b><span>${rng.int(1, 28)} Nov · ${rng.int(2, 40)} items</span></div>`)
    .join("");
  const doc = `<h2>${notes[on]}</h2>${["Check the hours before going", "Bring the blue folder", "Ask about the warranty", "Compare two options", "Book a table for six"]
    .slice(0, rng.int(3, 5))
    .map((l) => `• ${l}<br>`)
    .join("")}`;
  return {
    notes,
    win: {
      title: BG_APP,
      x,
      y,
      w,
      h,
      active: false,
      targetPrefix: "bgwin",
      content: `<div class="jt"><div class="jt-list">${list}</div><div class="jt-doc">${doc}</div></div>`,
    },
  };
}

function build(ctx: SceneContext): SceneSpec {
  const { rng, theme } = ctx;
  const nRows = rng.int(8, 11);
  const team = people(rng, nRows);
  const iconActions = rng.bool();
  const ctxMenu = rng.bool(0.35);
  const rowH = rng.pick([44, 48, 52]);

  // Background window peeks out on the left or right of the front window.
  const bgLeft = rng.bool();
  const bgW = rng.int(560, 680);
  const bgH = rng.int(460, 560);
  const bgX = bgLeft ? rng.int(8, 30) : 1470 - bgW - rng.int(8, 30);
  const bgY = MENU_BAR_H + rng.int(10, 40);
  const frontW = rng.int(1080, 1160);
  const frontX = bgLeft ? 1470 - frontW - rng.int(10, 30) : rng.int(10, 30);
  const frontY = bgY + 28 + rng.int(30, 70); // background title bar always visible
  const frontH = 956 - frontY - rng.int(10, 24);
  const { win: bgWin, notes } = notesWindow(rng, bgX, bgY, bgW, bgH);

  const rows = team.map((name, i) => {
    const email = `${name.split(" ")[0]?.toLowerCase()}.${name.split(" ")[1]?.[0]?.toLowerCase()}@team.example`;
    const role = rng.pick(ROLES);
    const active = rng.bool(0.7);
    const acts = iconActions
      ? `<button class="btn ic" aria-label="Edit" data-rs-target="edit-${i}">${icon("edit", 14)}</button>` +
        `<button class="btn ic" aria-label="Copy" data-rs-target="copy-${i}">${icon("copy", 14)}</button>` +
        `<button class="btn ic" aria-label="Delete" data-rs-target="del-${i}">${icon("trash", 14)}</button>` +
        `<button class="btn ic" aria-label="More" data-rs-target="more-${i}">${icon("more", 14)}</button>`
      : `<button class="btn sm" data-rs-target="edit-${i}">Edit</button>` +
        `<button class="btn sm" data-rs-target="copy-${i}">Copy</button>` +
        `<button class="btn sm" data-rs-target="del-${i}">Delete</button>` +
        `<button class="btn ic" aria-label="More" data-rs-target="more-${i}">${icon("more", 14)}</button>`;
    return {
      name,
      role,
      active,
      html: `<div class="ds-row"><span class="av" style="background:${AV[i % AV.length]}">${name.split(" ").map((p) => p[0]).join("")}</span>` +
        `<span class="nm" data-rs-target="name-${i}">${name}</span><span class="em">${email}</span>` +
        `<span class="role" data-rs-target="role-${i}">${role}${icon("chevronDown", 10)}</span><span>${rng.pick(TEAMS)}</span>` +
        `<span class="tg${active ? " on" : ""}" data-rs-target="tog-${i}"></span><div class="acts">${acts}</div></div>`,
    };
  });

  const ctxRow = rng.int(1, Math.min(5, nRows - 3));
  const ctxHtml = ctxMenu
    ? `<div class="ctx" style="right:${30}px;top:${56 + 41 + 34 + (ctxRow + 1) * rowH - 6}px">` +
      [["Rename", "edit"], ["Duplicate", "copy"], ["Move to team…", "users"], ["Download data", "download"]]
        .map(([l, ic]) => `<div class="ci" data-rs-target="ctx-${(l as string).split(" ")[0]?.toLowerCase()}">${icon(ic as string, 14)}${l}</div>`)
        .join("") +
      `<div class="sepl"></div><div class="ci danger" data-rs-target="ctx-remove">${icon("trash", 14)}Remove from workspace</div></div>`
    : "";

  const content = `
<div class="ds" style="--row-h:${rowH}px;--acts-w:${iconActions ? 140 : 230}px">
  <div class="ds-top"><h1>Members</h1><span class="cnt">${nRows} people</span><div class="sp"></div>
    <div class="ds-search" data-rs-target="search">${icon("search", 13)}Search members</div>
    <button class="btn" data-rs-target="export">${icon("download", 14)}Export</button>
    <button class="btn pri" data-rs-target="invite">${icon("plus", 14)}Invite</button></div>
  <div class="ds-tabs"><div class="on" data-rs-target="tab-all">All</div><div data-rs-target="tab-admins">Admins</div><div data-rs-target="tab-pending">Pending</div><div data-rs-target="tab-removed">Removed</div></div>
  <div class="ds-tbl">
    <div class="ds-row hd"><span></span><span>Name</span><span>Email</span><span>Role</span><span>Team</span><span>Active</span><span style="text-align:right">Actions</span></div>
    ${rows.map((r) => r.html).join("")}
  </div>
  ${ctxHtml}
</div>`;

  const front: WindowSpec = { title: `${APP} — Members`, x: frontX, y: frontY, w: frontW, h: frontH, content, active: true };
  const bodyHtml = desktop({
    theme,
    appName: APP,
    menus: ["File", "Edit", "View", "Members", "Window", "Help"],
    windows: [bgWin, front],
    rng,
  });

  // --- tasks -------------------------------------------------------------------------------
  const tasks: TaskSpec[] = [];
  const pickRows = rng.sample([...Array(nRows).keys()].filter((i) => !(ctxMenu && i > ctxRow && i <= ctxRow + 4)), 4);
  const [r1, r2, r3, r4] = pickRows as [number, number, number, number];
  const name = (i: number) => (rows[i] as (typeof rows)[number]).name;
  tasks.push({ target: `edit-${r1}`, instruction: `Click Edit in the row for ${name(r1)}`, role: "button", label: "Edit", relativeSpatial: true, denseGrid: true });
  tasks.push({ target: `del-${r2}`, instruction: `Delete ${name(r2)} using the Delete button in their row`, role: "button", label: "Delete", relativeSpatial: true, denseGrid: true });
  tasks.push({
    target: `copy-${r3}`,
    instruction: `Click the ${ORD[r3]} Copy button from the top of the list`,
    role: "button",
    label: "Copy",
    relativeSpatial: true,
    denseGrid: true,
  });
  const r4row = rows[r4] as (typeof rows)[number];
  tasks.push({
    target: `tog-${r4}`,
    instruction: rng.bool()
      ? `${r4row.active ? "Deactivate" : "Activate"} ${r4row.name} using the switch in the Active column`
      : `Toggle the Active switch in the ${ORD[r4]} row`,
    role: "switch",
    label: `Active ${r4row.name}`,
    relativeSpatial: true,
    denseGrid: true,
  });
  tasks.push(
    rng.pick<TaskSpec>([
      { target: `role-${r1}`, instruction: `Change the role of ${name(r1)} (currently ${rows[r1]?.role})`, role: "combobox", label: rows[r1]?.role ?? null, relativeSpatial: true, denseGrid: true },
      { target: `more-${r2}`, instruction: `Open the more-actions menu for ${name(r2)}`, role: "button", label: "More", relativeSpatial: true, denseGrid: true },
    ]),
  );

  // Background window: its close button and a visible note.
  tasks.push({ target: "bgwin-close", instruction: `Close the ${BG_APP} window in the background`, role: "button", label: "Close", relativeSpatial: true });
  if (bgLeft) {
    // Only a left-hand background window shows its note list past the front window.
    const ni = rng.int(0, 2);
    tasks.push({ target: `note-${ni}`, instruction: `Open the "${notes[ni]}" note in the ${BG_APP} window behind`, role: "listitem", label: notes[ni] ?? null, relativeSpatial: true });
  } else {
    tasks.push({ target: "bgwin-zoom", instruction: `Click the green zoom button of the ${BG_APP} window in the background`, role: "button", label: "Zoom", relativeSpatial: true });
  }

  if (ctxMenu) {
    const [cid, ctext] = rng.pick([
      ["ctx-rename", "Rename"],
      ["ctx-duplicate", "Duplicate"],
      ["ctx-move", "Move to team…"],
      ["ctx-download", "Download data"],
      ["ctx-remove", "Remove from workspace"],
    ] as const);
    tasks.push({ target: cid, instruction: `Choose "${ctext}" from the open context menu`, role: "menuitem", label: ctext });
  }
  tasks.push(
    rng.pick<TaskSpec>([
      { target: "invite", instruction: "Invite a new member", role: "button", label: "Invite" },
      { target: "export", instruction: "Export the member list", role: "button", label: "Export" },
      { target: "tab-pending", instruction: "Show pending members", role: "tab", label: "Pending" },
      { target: "search", instruction: "Click the member search field", role: "textbox", label: "Search members" },
    ]),
  );

  return { appName: APP, bodyHtml, css: CSS, tasks, windowCount: 2, overlay: ctxMenu };
}

export const distractors: Scene = { id: "distractors", build };
