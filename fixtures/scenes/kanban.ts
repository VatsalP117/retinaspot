/**
 * Issue-tracker kanban board ("Tracklet", fictional): project sidebar, filter bar,
 * five columns whose headers each carry identical "+" and "…" buttons, issue cards
 * with id, title, faint priority glyph, label chips and assignee avatar. Seeded
 * variants: column count/order of cards, an open context menu on one card
 * (overlapping-modal), and an inactive second window (a small "Release checklist").
 */
import { icon, type IconName } from "../src/icons.ts";
import { AVATAR_COLORS, KIT_CSS, ORDINAL, T, initials, mainWindow, people } from "../src/kit.ts";
import { MENU_BAR_H, esc, renderDesktop, seededClock, shellTargets, tgt, type DesktopSpec, type WindowSpec } from "../src/shell.ts";
import type { Scene, SceneContext, SceneRender, TargetSpec } from "../src/types.ts";

const APP = "Tracklet";
const COLUMNS = ["Backlog", "Todo", "In Progress", "In Review", "Done"];
const PROJECTS = ["Web App", "Mobile", "Billing", "Infra", "Design System"];
const TITLES = [
  "Fix date picker overflow on narrow screens", "Add CSV export to reports", "Rate-limit login attempts", "Migrate cron jobs to queue workers",
  "Dark mode contrast for disabled buttons", "Retry failed webhook deliveries", "Cache avatar thumbnails", "Paginate audit log API",
  "Keyboard shortcut for quick search", "Flaky checkout e2e test", "Update onboarding checklist copy", "Remove legacy feature flags",
  "Show unread count in tab title", "Support SSO for Team plan", "Optimize dashboard query p95", "Empty state for integrations page",
  "Bulk-assign issues", "Localize invoice emails", "Crash when uploading HEIC images", "Add retry button to sync errors",
];
const LABELS: [string, string][] = [["bug", "#ef4444"], ["feature", "#8b5cf6"], ["perf", "#f97316"], ["design", "#ec4899"], ["infra", "#14b8a6"]];
const PRIORITY: [string, IconName][] = [["Urgent", "info"], ["High", "alignBottom"], ["Medium", "alignMiddle"], ["Low", "alignTop"]];

const CSS = `
.tk-body { flex: 1; min-height: 0; display: flex; position: relative; }
.tk-side { width: 210px; flex: none; background: var(--header-bg); border-right: 1px solid var(--line); padding: 12px 8px; display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
.tk-side .sec { font-size: 11px; font-weight: 600; color: var(--text-dim); padding: 12px 8px 4px; }
.tk-si { height: 28px; padding: 0 8px; border-radius: 6px; display: flex; align-items: center; gap: 8px; color: var(--text-dim); }
.tk-si.on { background: var(--hover); color: var(--text); font-weight: 600; }
.tk-si .dot { width: 10px; height: 10px; border-radius: 3px; }
.tk-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.tk-bar { height: 44px; flex: none; display: flex; align-items: center; gap: 8px; padding: 0 14px; border-bottom: 1px solid var(--line); font-size: 13px; }
.tk-bar .ttl { font-weight: 700; margin-right: 10px; }
.tk-chip { height: 26px; padding: 0 10px; border-radius: 6px; border: 1px dashed var(--line-strong); display: flex; align-items: center; gap: 6px; color: var(--text-dim); font-size: 12px; }
.tk-bar .sp { flex: 1; }
.tk-cols { flex: 1; min-height: 0; display: flex; gap: 10px; padding: 12px 14px; overflow: hidden; }
.tk-col { width: 250px; flex: none; display: flex; flex-direction: column; gap: 8px; }
.tk-ch { height: 30px; display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; padding: 0 2px 0 4px; }
.tk-ch .n { color: var(--text-faint); font-weight: 500; }
.tk-ch .sp { flex: 1; }
.tk-card { border: 1px solid var(--line); border-radius: 8px; padding: 9px 10px; background: var(--win-bg); display: flex; flex-direction: column; gap: 7px;
  box-shadow: 0 1px 2px rgba(0,0,0,.06); }
.tk-card.ctx { box-shadow: 0 0 0 1.5px var(--accent); }
.tk-card .top { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--text-faint); font-family: var(--mono); }
.tk-card .top .sp { flex: 1; }
.tk-card .tt { font-size: 13px; line-height: 1.35; }
.tk-card .meta { display: flex; align-items: center; gap: 6px; }
.tk-pri { width: 18px; height: 18px; display: flex; align-items: center; justify-content: center; color: var(--text-faint); border-radius: 4px; }
.tk-lab { height: 18px; padding: 0 7px; border-radius: 9px; border: 1px solid var(--line-strong); font-size: 11px; display: flex; align-items: center; gap: 4px; color: var(--text-dim); }
.tk-lab i { width: 6px; height: 6px; border-radius: 50%; }
.tk-card .k-avatar { width: 20px; height: 20px; font-size: 8px; margin-left: auto; }
.tk-menu { position: absolute; z-index: 70; width: 210px; background: var(--popover-bg); border-radius: 8px; box-shadow: var(--shadow);
  border: 0.5px solid var(--line-strong); padding: 5px; font-size: 13px; }
.tk-mi { height: 26px; display: flex; align-items: center; gap: 8px; padding: 0 8px; border-radius: 5px; }
.tk-mi .kbd { margin-left: auto; color: var(--text-faint); font-size: 11px; }
.tk-menu hr { border: none; border-top: 1px solid var(--line); margin: 4px; }
.tk-check { padding: 14px 18px; display: flex; flex-direction: column; gap: 10px; font-size: 13px; }
.tk-check div { display: flex; align-items: center; gap: 8px; }
`;

export const kanban: Scene = {
  name: "kanban",
  build(ctx: SceneContext): SceneRender {
    const { theme, screen } = ctx;
    const L = ctx.rng.fork("layout");
    const D = ctx.rng.fork("data");

    const dock = L.chance(0.5);
    const withChecklist = L.chance(0.35);
    const win = mainWindow(L, screen, { dock, minW: 1200, minH: 720, leftReserve: withChecklist ? 120 : 0 });
    const ctxMenu = L.chance(0.4);
    const project = D.int(0, PROJECTS.length - 1);
    const folks = people(D, 6);
    const color = new Map(folks.map((p, i) => [p, AVATAR_COLORS[(i + 4) % AVATAR_COLORS.length] as string]));
    const prefix = D.pick(["WEB", "APP", "BIL", "OPS"]);
    let idn = D.int(100, 800);
    const titles = D.shuffle(TITLES);
    let ti = 0;
    const cols = COLUMNS.map((c) => ({
      name: c,
      cards: Array.from({ length: D.int(2, 4) }, () => ({
        id: `${prefix}-${(idn += D.int(1, 7))}`,
        title: titles[ti++] as string, // 5 cols × ≤4 cards ≤ TITLES.length: unique
        pri: D.int(0, 3),
        label: D.pick(LABELS),
        who: D.pick(folks),
      })),
    }));
    const allCards = cols.flatMap((c, ci) => c.cards.map((k, ki) => ({ ...k, ci, ki })));
    const ctxCard = ctxMenu ? D.pick(allCards.filter((k) => k.ci < 4 && k.ki < 3)) : null;

    const side =
      `<div class="tk-side"><div class="tk-si" role="button" ${tgt("inbox")}>${icon("mail", 14)}Inbox<span class="k-badge" style="margin-left:auto">${D.int(1, 9)}</span></div>` +
      `<div class="tk-si" role="button" ${tgt("my-issues")}>${icon("user", 14)}My issues</div><div class="sec">Projects</div>` +
      PROJECTS.map(
        (p, i) => `<div class="tk-si${i === project ? " on" : ""}" role="link" ${tgt(`proj:${p}`)}><span class="dot" style="background:${AVATAR_COLORS[i]}"></span>${p}</div>`,
      ).join("") +
      `</div>`;
    const bar =
      `<div class="tk-bar"><span class="ttl">${PROJECTS[project]}</span>` +
      `<div class="tk-chip" role="button" ${tgt("f:assignee")}>${icon("user", 12)}Assignee</div>` +
      `<div class="tk-chip" role="button" ${tgt("f:label")}>${icon("bookmark", 12)}Label</div>` +
      `<div class="tk-chip" role="button" ${tgt("f:priority")}>${icon("alignBottom", 12)}Priority</div><span class="sp"></span>` +
      `<button class="k-icon" aria-label="Board settings" ${tgt("settings")}>${icon("gear", 15)}</button>` +
      `<button class="k-btn sm primary" ${tgt("new")}>${icon("plus", 13)}New issue</button></div>`;
    const colsHtml = cols
      .map(
        (c, ci) =>
          `<div class="tk-col"><div class="tk-ch">${esc(c.name)}<span class="n">${c.cards.length}</span><span class="sp"></span>` +
          `<button class="k-icon" aria-label="Add issue to ${c.name}" ${tgt(`col-add:${ci}`)}>${icon("plus", 14)}</button>` +
          `<button class="k-icon" aria-label="${c.name} column options" ${tgt(`col-more:${ci}`)}>${icon("more", 14, 2.4)}</button></div>` +
          c.cards
            .map((k) => {
              const [pn, pic] = PRIORITY[k.pri]!;
              return (
                `<div class="tk-card${ctxCard?.id === k.id ? " ctx" : ""}" role="article" ${tgt(`card:${k.id}`)}><div class="top">${k.id}</div>` +
                `<div class="tt">${esc(k.title)}</div><div class="meta">` +
                `<button class="tk-pri" aria-label="Priority: ${pn}" ${tgt(`pri:${k.id}`)}>${icon(pic, 13)}</button>` +
                `<span class="tk-lab"><i style="background:${k.label[1]}"></i>${k.label[0]}</span>` +
                `<span class="k-avatar" role="button" aria-label="Assignee ${esc(k.who)}" ${tgt(`who:${k.id}`)} style="background:${color.get(k.who)}">${initials(k.who)}</span></div></div>`
              );
            })
            .join("") +
          `</div>`,
      )
      .join("");

    let menu = "";
    const menuTargets: TargetSpec[] = [];
    if (ctxCard) {
      const om: TargetSpec["hints"] = ["overlapping-modal"];
      const items: [string, string, IconName, string][] = [
        ["assign", "Assign to…", "user", "A"],
        ["priority", "Change priority", "alignBottom", "P"],
        ["label", "Add label", "bookmark", "L"],
        ["copy", "Copy link", "link", "⌘L"],
        ["dup", "Duplicate", "copy", "⌘D"],
        ["delete", "Delete issue", "trash", "⌫"],
      ];
      const left = 210 + 14 + ctxCard.ci * 260 + 150;
      const top = 44 + 12 + 38 + ctxCard.ki * 96 + 40;
      menu =
        `<div class="tk-menu" role="menu" data-rs-layer="context-menu" style="left:${left}px;top:${top}px">` +
        items
          .map(([k, lbl, ic, kbd], i) => `${i === 5 ? "<hr>" : ""}<div class="tk-mi" role="menuitem" ${tgt(`menu:${k}`)}${k === "delete" ? ' style="color:#e5484d"' : ""}>${icon(ic, 13)}${lbl}<span class="kbd">${kbd}</span></div>`)
          .join("") +
        `</div>`;
      for (const [k, lbl] of items) {
        menuTargets.push(T(`menu:${k}`, "menuitem", lbl, `In the context menu open on ${ctxCard.id}, choose "${lbl.replace("…", "")}"`, om));
      }
    }

    const body = `<div class="tk-body">${side}<div class="tk-main">${bar}<div class="tk-cols">${colsHtml}</div></div>${menu}</div>`;
    const windows: WindowSpec[] = [];
    if (withChecklist) {
      windows.push({
        id: "checklist",
        title: "Release checklist",
        x: L.int(8, 30),
        y: MENU_BAR_H + L.int(8, 30),
        w: 330,
        h: 300,
        active: false,
        body: `<div class="tk-check"><div><span class="k-check on">${icon("checkbox", 11, 2.2)}</span>Changelog drafted</div><div><span class="k-check"></span>QA sign-off</div><div><span class="k-check"></span>Announce in #general</div></div>`,
      });
    }
    windows.push({ id: "board", title: `${PROJECTS[project]} board — ${APP}`, ...win, active: true, body });

    const desktop: DesktopSpec = {
      theme,
      appName: APP,
      menus: ["File", "Edit", "View", "Issue", "Window", "Help"],
      clock: seededClock(L),
      windows,
      dock,
      wallpaperHue: L.int(0, 359),
    };

    const rel: TargetSpec["hints"] = ["relative-spatial"];
    const pool: TargetSpec[] = [
      T("inbox", "button", "Inbox", "Open the Inbox"),
      T("my-issues", "button", "My issues", "Show my issues"),
      ...PROJECTS.filter((_, i) => i !== project).map((p) => T(`proj:${p}`, "link", p, `Switch to the ${p} project in the sidebar`)),
      T("f:assignee", "button", "Assignee", "Filter the board by assignee"),
      T("f:label", "button", "Label", "Filter the board by label"),
      T("f:priority", "button", "Priority", "Filter the board by priority"),
      T("settings", "button", "Board settings", "Open board settings (gear icon)"),
      T("new", "button", "New issue", "Create a new issue"),
      ...cols.flatMap((c, ci) => [
        T(`col-add:${ci}`, "button", `Add issue to ${c.name}`, `Add an issue to the ${c.name} column using the + in its header`, rel),
        T(`col-more:${ci}`, "button", `${c.name} column options`, `Open the options (…) menu of the ${ORDINAL[ci]} column`, rel),
      ]),
      ...allCards.flatMap((k) => [
        T(`card:${k.id}`, "article", k.title, `Open issue ${k.id}`),
        T(`pri:${k.id}`, "button", `Priority: ${PRIORITY[k.pri]![0]}`, `Change the priority of ${k.id} using the priority icon on its card`, rel),
        T(`who:${k.id}`, "button", `Assignee ${k.who}`, `Click the assignee avatar on the "${k.title}" card`, rel),
      ]),
      ...menuTargets,
      ...shellTargets(desktop),
    ];
    return { appName: APP, html: renderDesktop(desktop, KIT_CSS + CSS), windowCount: windows.length, targets: pool };
  },
};
