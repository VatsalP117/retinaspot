/**
 * Ambiguous distractor layout ("Roster", fictional admin console): a members table
 * where every row has identical Edit / Remove buttons and a role dropdown, a
 * notification-settings column of identical toggles grouped under sections, and an
 * integrations card grid with identical Configure buttons and switches.
 * Instructions disambiguate by row label, ordinal, or neighbor ("relative-spatial").
 */
import { icon, type IconName } from "../src/icons.ts";
import { AVATAR_COLORS, KIT_CSS, ORDINAL, T, initials, mainWindow, people } from "../src/kit.ts";
import { esc, renderDesktop, seededClock, shellTargets, tgt, type DesktopSpec } from "../src/shell.ts";
import type { Scene, SceneContext, SceneRender, TargetSpec } from "../src/types.ts";

const APP = "Roster";
const ROLES = ["Owner", "Admin", "Editor", "Viewer", "Billing"];
const INTEGRATIONS: [string, IconName, string][] = [
  ["Calendar Sync", "calendar", "#ef4444"],
  ["Webhooks", "link", "#8b5cf6"],
  ["Cloud Storage", "folder", "#3b82f6"],
  ["Issue Tracker", "note", "#f97316"],
  ["SMS Alerts", "phone", "#22c55e"],
  ["Data Warehouse", "layers", "#14b8a6"],
  ["Email Relay", "mail", "#0ea5e9"],
  ["Audit Log", "lock", "#64748b"],
];
const NOTIFY: Record<string, string[]> = {
  Email: ["Weekly digest", "New sign-ups", "Failed payments", "Security alerts", "Product news"],
  Push: ["Mentions", "Direct messages", "Task assignments", "Comments on my items", "Daily reminders"],
};

const CSS = `
.ro-top { height: 50px; flex: none; display: flex; align-items: center; gap: 14px; padding: 0 20px; border-bottom: 1px solid var(--line); }
.ro-top .brand { font-weight: 800; font-size: 16px; }
.ro-tabs { display: flex; gap: 4px; margin-left: 18px; }
.ro-tab { height: 30px; padding: 0 12px; display: flex; align-items: center; border-radius: 6px; color: var(--text-dim); font-size: 13px; }
.ro-tab.on { background: var(--hover); color: var(--text); font-weight: 600; }
.ro-top .sp { flex: 1; }
.ro-search { width: 240px; height: 30px; border-radius: 7px; background: var(--hover); display: flex; align-items: center; gap: 8px; padding: 0 10px; color: var(--text-faint); font-size: 13px; }
.ro-body { flex: 1; min-height: 0; display: flex; gap: 20px; padding: 18px 20px 0; overflow: hidden; }
.ro-left { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.ro-h { display: flex; align-items: center; gap: 10px; font-size: 15px; font-weight: 700; }
.ro-h .sp { flex: 1; }
.ro-h small { font-weight: 400; color: var(--text-dim); font-size: 12px; }
.ro-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.ro-table th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--text-dim); font-weight: 600;
  padding: 0 10px 8px; border-bottom: 1px solid var(--line); }
.ro-table td { height: 42px; padding: 0 10px; border-bottom: 1px solid var(--line); white-space: nowrap; }
.ro-person { display: flex; align-items: center; gap: 10px; }
.ro-person .k-avatar { width: 26px; height: 26px; font-size: 10px; }
.ro-person .em { color: var(--text-dim); font-size: 12px; }
.ro-role { height: 26px; padding: 0 8px 0 10px; border-radius: 6px; border: 1px solid var(--line-strong); display: inline-flex; align-items: center; gap: 6px; font-size: 12px; }
.ro-pill { height: 20px; padding: 0 8px; border-radius: 10px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; }
.ro-pill.active { background: rgba(34,197,94,.15); color: #16a34a; } .ro-pill.invited { background: rgba(234,179,8,.18); color: #b58105; }
.ro-acts { display: flex; gap: 6px; justify-content: flex-end; }
.ro-pager { display: flex; align-items: center; gap: 4px; justify-content: flex-end; font-size: 12px; color: var(--text-dim); }
.ro-pg { width: 26px; height: 26px; border-radius: 6px; display: flex; align-items: center; justify-content: center; border: 1px solid var(--line); color: var(--text); }
.ro-pg.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.ro-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.ro-card { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 10px; }
.ro-card .t { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 13px; }
.ro-card .ic { width: 26px; height: 26px; border-radius: 7px; color: #fff; display: flex; align-items: center; justify-content: center; }
.ro-card .b { display: flex; align-items: center; justify-content: space-between; }
.ro-right { width: 330px; flex: none; border-left: 1px solid var(--line); padding-left: 20px; display: flex; flex-direction: column; gap: 6px; }
.ro-sec { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: var(--text-dim); margin: 12px 0 2px; }
.ro-row { height: 36px; display: flex; align-items: center; justify-content: space-between; font-size: 13px; border-bottom: 1px solid var(--line); }
`;

export const admin: Scene = {
  name: "admin",
  build(ctx: SceneContext): SceneRender {
    const { theme, screen } = ctx;
    const L = ctx.rng.fork("layout");
    const D = ctx.rng.fork("data");
    const P = ctx.rng.fork("phrasing");

    const dock = L.chance(0.4);
    const win = mainWindow(L, screen, { dock, minW: 1240, minH: 760 });
    const rowCount = L.int(6, 8);
    const members = people(D, rowCount);
    const roles = members.map((_, i) => (i === 0 ? "Owner" : D.pick(ROLES.slice(1))));
    const status = members.map((_, i) => (i > 0 && D.chance(0.25) ? "invited" : "active"));
    const integ = D.sample(INTEGRATIONS, 8);
    const integOn = integ.map(() => D.chance(0.5));
    const notifyOn = new Map(Object.values(NOTIFY).flat().map((n) => [n, D.chance(0.5)]));
    const page = 1;
    const pages = D.int(3, 5);
    const color = new Map(members.map((m, i) => [m, AVATAR_COLORS[(i + 2) % AVATAR_COLORS.length] as string]));
    const email = (m: string) => `${m.split(" ")[0]!.toLowerCase()}@example.com`;

    const rows = members
      .map(
        (m, i) =>
          `<tr><td><div class="ro-person"><span class="k-avatar" style="background:${color.get(m)}">${initials(m)}</span>` +
          `<div><div ${tgt(`name:${i}`)} role="link">${esc(m)}</div><div class="em">${email(m)}</div></div></div></td>` +
          `<td><div class="ro-role" role="combobox" ${tgt(`role:${i}`)}>${roles[i]}${icon("chevronDown", 12)}</div></td>` +
          `<td><span class="ro-pill ${status[i]}">${status[i] === "active" ? "Active" : "Invited"}</span></td>` +
          `<td><div class="ro-acts"><button class="k-btn sm" ${tgt(`edit:${i}`)}>Edit</button>` +
          `<button class="k-btn sm danger" ${tgt(`remove:${i}`)}>Remove</button></div></td></tr>`,
      )
      .join("");
    const pager =
      `<div class="ro-pager">Page ${page} of ${pages}<button class="ro-pg" aria-label="Previous page" ${tgt("pg:prev")}>${icon("chevronLeft", 13)}</button>` +
      Array.from({ length: pages }, (_, i) => `<button class="ro-pg${i + 1 === page ? " on" : ""}" ${tgt(`pg:${i + 1}`)}>${i + 1}</button>`).join("") +
      `<button class="ro-pg" aria-label="Next page" ${tgt("pg:next")}>${icon("chevronRight", 13)}</button></div>`;
    const cards = integ
      .map(
        ([n, ic, c], i) =>
          `<div class="ro-card"><div class="t"><span class="ic" style="background:${c}">${icon(ic, 15)}</span>${n}</div>` +
          `<div class="b"><button class="k-btn sm" ${tgt(`cfg:${i}`)}>Configure</button>` +
          `<span class="k-toggle${integOn[i] ? " on" : ""}" role="switch" aria-label="${n}" ${tgt(`itg:${i}`)}></span></div></div>`,
      )
      .join("");
    const notif = Object.entries(NOTIFY)
      .map(
        ([sec, items]) =>
          `<div class="ro-sec">${sec} notifications</div>` +
          items
            .map(
              (n) =>
                `<div class="ro-row"><span>${n}</span><span class="k-toggle${notifyOn.get(n) ? " on" : ""}" role="switch" aria-label="${n}" ${tgt(`nt:${sec}:${n}`)}></span></div>`,
            )
            .join(""),
      )
      .join("");

    const body =
      `<div class="ro-top"><span class="brand">${APP}</span><div class="ro-tabs">` +
      ["Overview", "Members", "Billing", "Security"].map((t) => `<div class="ro-tab${t === "Members" ? " on" : ""}" role="tab" ${tgt(`tab:${t}`)}>${t}</div>`).join("") +
      `</div><span class="sp"></span><div class="ro-search" role="searchbox" ${tgt("search")}>${icon("search", 14)}Search members</div>` +
      `<button class="k-icon" aria-label="Notifications" ${tgt("bell")}>${icon("bell", 16)}</button></div>` +
      `<div class="ro-body"><div class="ro-left"><div class="ro-h">Team members <small>${rowCount} people</small><span class="sp"></span>` +
      `<button class="k-btn sm" ${tgt("export")}>${icon("download", 13)}Export CSV</button><button class="k-btn sm primary" ${tgt("invite")}>${icon("plus", 13)}Invite member</button></div>` +
      `<table class="ro-table"><tr><th>Name</th><th>Role</th><th>Status</th><th></th></tr>${rows}</table>${pager}` +
      `<div class="ro-h">Integrations</div><div class="ro-cards">${cards}</div></div>` +
      `<div class="ro-right"><div class="ro-h">Notifications</div>${notif}</div></div>`;

    const desktop: DesktopSpec = {
      theme,
      appName: APP,
      menus: ["File", "Edit", "View", "Window", "Help"],
      clock: seededClock(L),
      windows: [{ id: "admin", title: `Members — ${APP}`, ...win, active: true, body }],
      dock,
      wallpaperHue: L.int(0, 359),
    };

    const rel: TargetSpec["hints"] = ["relative-spatial"];
    const relRow: TargetSpec["hints"] = ["dense-grid", "relative-spatial"];
    const pool: TargetSpec[] = [];
    members.forEach((m, i) => {
      const first = m.split(" ")[0];
      pool.push(
        P.chance(0.5)
          ? T(`edit:${i}`, "button", "Edit", `Click Edit in the row for ${m}`, relRow)
          : T(`edit:${i}`, "button", "Edit", `Click the ${ORDINAL[i]} Edit button from the top of the members table`, relRow),
        P.chance(0.5)
          ? T(`remove:${i}`, "button", "Remove", `Remove ${m} from the team`, relRow)
          : T(`remove:${i}`, "button", "Remove", `Click Remove in the row whose email is ${email(m)}`, relRow),
        T(`role:${i}`, "combobox", roles[i]!, `Change ${first}'s role (currently ${roles[i]})`, relRow),
        T(`name:${i}`, "link", m, `Open ${m}'s profile by clicking their name`, ["dense-grid"]),
      );
    });
    // Cards: 4 per row in a grid, so neighbors are well defined.
    integ.forEach(([n], i) => {
      const r = Math.floor(i / 4);
      const c = i % 4;
      const leftN = c > 0 ? integ[i - 1]![0] : null;
      const aboveN = r > 0 ? integ[i - 4]![0] : null;
      const pick = P.int(0, 2);
      const cfg =
        pick === 1 && leftN
          ? `Click Configure on the integration card to the right of ${leftN}`
          : pick === 2 && aboveN
            ? `Click Configure on the integration card directly below ${aboveN}`
            : `Click Configure on the ${n} integration card`;
      pool.push(
        T(`cfg:${i}`, "button", "Configure", cfg, rel),
        T(`itg:${i}`, "switch", n, `${integOn[i] ? "Disable" : "Enable"} the ${n} integration using its switch`, rel),
      );
    });
    for (const [sec, items] of Object.entries(NOTIFY)) {
      items.forEach((n, i) => {
        const on = notifyOn.get(n);
        pool.push(
          P.chance(0.5)
            ? T(`nt:${sec}:${n}`, "switch", n, `Turn ${on ? "off" : "on"} "${n}" ${sec.toLowerCase()} notifications`, rel)
            : T(`nt:${sec}:${n}`, "switch", n, `Flip the ${ORDINAL[i]} toggle under ${sec} notifications`, rel),
        );
      });
    }
    pool.push(
      ...["Overview", "Billing", "Security"].map((t) => T(`tab:${t}`, "tab", t, `Open the ${t} tab`)),
      T("search", "searchbox", "Search members", "Click the Search members box"),
      T("bell", "button", "Notifications", "Open notifications (bell icon in the header)"),
      T("export", "button", "Export CSV", "Export the members list as CSV"),
      T("invite", "button", "Invite member", "Invite a new member"),
      T("pg:prev", "button", "Previous page", "Go to the previous page of members"),
      T("pg:next", "button", "Next page", "Go to the next page of members"),
      ...Array.from({ length: pages - 1 }, (_, i) => T(`pg:${i + 2}`, "button", String(i + 2), `Go to page ${i + 2} of the members table`)),
      ...shellTargets(desktop),
    );
    return { appName: APP, html: renderDesktop(desktop, KIT_CSS + CSS), windowCount: 1, targets: pool };
  },
};
