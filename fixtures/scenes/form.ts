/**
 * Multi-step SaaS setup form ("Formwell", fictional): app nav sidebar, 4-step
 * stepper, text inputs, selects, radio group, plan cards, segmented control,
 * date field, checkboxes, toggles. Seeded overlays: cookie banner, toast, open
 * date picker (dense day grid), and a blocking modal whose backdrop occludes the
 * page (capture.ts rejects everything underneath automatically).
 */
import { icon, type IconName } from "../src/icons.ts";
import type { Rng } from "../src/rng.ts";
import { KIT_CSS, ORDINAL, T, mainWindow } from "../src/kit.ts";
import { esc, renderDesktop, seededClock, shellTargets, tgt, type DesktopSpec } from "../src/shell.ts";
import type { Scene, SceneContext, SceneRender, TargetSpec } from "../src/types.ts";

const APP = "Formwell";
const NAV: [string, IconName][] = [
  ["Dashboard", "chart"],
  ["Customers", "user"],
  ["Invoices", "note"],
  ["Reports", "layers"],
  ["Integrations", "link"],
  ["Settings", "gear"],
];
const STEPS = ["Account", "Company", "Plan & billing", "Review"];
const REGIONS = ["United States", "European Union", "Asia Pacific"];
const PLANS: [string, string][] = [
  ["Starter", "$12"],
  ["Team", "$29"],
  ["Enterprise", "$79"],
];
const WS_NAMES = ["Harbor Analytics", "Quartz Studio", "Lumen Health", "Orchard Supply", "Tidal Energy", "Ember Retail"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const CSS = `
.fw-body { flex: 1; min-height: 0; display: flex; position: relative; }
.fw-nav { width: 200px; flex: none; border-right: 1px solid var(--line); padding: 14px 10px; display: flex; flex-direction: column; gap: 2px;
  background: var(--header-bg); }
.fw-brand { font-weight: 800; font-size: 15px; padding: 0 8px 14px; }
.fw-navi { height: 30px; display: flex; align-items: center; gap: 10px; padding: 0 10px; border-radius: 6px; color: var(--text-dim); font-size: 13px; }
.fw-navi.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.fw-main { flex: 1; min-width: 0; overflow: hidden; padding: 22px 34px 0; display: flex; flex-direction: column; }
.fw-title { font-size: 22px; font-weight: 700; }
.fw-sub { color: var(--text-dim); margin-top: 4px; font-size: 13px; }
.fw-steps { display: flex; align-items: center; gap: 10px; margin: 18px 0 16px; }
.fw-step { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-dim); }
.fw-step .n { width: 24px; height: 24px; border-radius: 50%; border: 1.5px solid var(--line-strong); display: flex; align-items: center;
  justify-content: center; font-size: 12px; font-weight: 600; }
.fw-step.done .n { background: var(--accent); border-color: var(--accent); color: #fff; }
.fw-step.cur { color: var(--text); font-weight: 600; } .fw-step.cur .n { border-color: var(--accent); color: var(--accent); }
.fw-line { width: 40px; height: 1.5px; background: var(--line-strong); }
.fw-card { border: 1px solid var(--line); border-radius: 12px; padding: 18px 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 14px 26px; }
.fw-f { display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-dim); }
.fw-f.full { grid-column: 1 / -1; }
.fw-select { justify-content: space-between; }
.fw-radios { display: flex; gap: 18px; color: var(--text); font-weight: 400; font-size: 13px; }
.fw-radios label, .fw-opt { display: flex; align-items: center; gap: 8px; }
.fw-plans { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.fw-plan { border: 1px solid var(--line-strong); border-radius: 10px; padding: 10px 12px; display: flex; align-items: center; gap: 10px; color: var(--text); }
.fw-plan.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.fw-plan b { font-size: 14px; } .fw-plan span { color: var(--text-dim); font-weight: 400; }
.fw-seg { display: inline-flex; padding: 2px; border-radius: 7px; background: var(--hover); width: max-content; }
.fw-seg div { height: 24px; padding: 0 14px; display: flex; align-items: center; border-radius: 5px; color: var(--text-dim); font-weight: 500; }
.fw-seg div.on { background: var(--control-bg); color: var(--text); box-shadow: 0 1px 2px rgba(0,0,0,.2); }
.fw-date { display: flex; gap: 6px; } .fw-date .k-input { flex: 1; }
.fw-opts { display: flex; flex-direction: column; gap: 10px; color: var(--text); font-weight: 400; font-size: 13px; }
.fw-foot { display: flex; gap: 10px; padding: 16px 0; margin-top: auto; justify-content: flex-end; }
.fw-foot .back { margin-right: auto; }
.fw-cookie { position: absolute; left: 16px; right: 16px; bottom: 14px; z-index: 70; background: var(--popover-bg); border-radius: 12px;
  box-shadow: var(--shadow); border: 0.5px solid var(--line-strong); padding: 14px 16px; display: flex; align-items: center; gap: 12px; font-size: 13px; }
.fw-cookie p { flex: 1; color: var(--text-dim); }
.fw-toast { position: absolute; top: 14px; right: 16px; z-index: 75; width: 300px; background: var(--popover-bg); border-radius: 10px;
  box-shadow: var(--shadow); border: 0.5px solid var(--line-strong); padding: 12px 10px 12px 14px; display: flex; align-items: center; gap: 10px; font-size: 13px; }
.fw-toast .dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; flex: none; }
.fw-toast .m { flex: 1; }
.fw-link { color: var(--accent); font-weight: 600; font-size: 13px; }
.fw-dp { position: absolute; z-index: 65; width: 248px; background: var(--popover-bg); border-radius: 10px; box-shadow: var(--shadow);
  border: 0.5px solid var(--line-strong); padding: 10px; }
.fw-dp .hd { display: flex; align-items: center; justify-content: space-between; font-weight: 600; font-size: 13px; margin-bottom: 6px; }
.fw-dp .grid { display: grid; grid-template-columns: repeat(7, 32px); gap: 1px 2px; font-size: 12px; text-align: center; }
.fw-dp .dow { color: var(--text-faint); height: 20px; line-height: 20px; font-size: 11px; }
.fw-day { height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-variant-numeric: tabular-nums; }
.fw-day.sel { background: var(--accent); color: #fff; font-weight: 600; }
.fw-day.today { box-shadow: inset 0 0 0 1px var(--accent); }
.fw-modal-title { font-size: 16px; font-weight: 700; display: flex; justify-content: space-between; align-items: center; }
.fw-modal p { color: var(--text-dim); font-size: 13px; line-height: 1.5; }
.fw-modal .acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
`;

type Overlay = "cookie" | "toast" | "datepicker" | "modal";

function pickOverlays(rng: Rng): Set<Overlay> {
  const out = new Set<Overlay>();
  const r = rng.next();
  if (r < 0.2) return out;
  if (r < 0.4) out.add("modal");
  else if (r < 0.65) out.add("datepicker");
  if (!out.has("modal") && rng.chance(0.45)) out.add("cookie");
  if (rng.chance(0.35)) out.add("toast");
  return out;
}

export const form: Scene = {
  name: "form",
  build(ctx: SceneContext): SceneRender {
    const { theme, screen } = ctx;
    const L = ctx.rng.fork("layout");
    const D = ctx.rng.fork("data");
    const P = ctx.rng.fork("phrasing");

    const dock = L.chance(0.5);
    const win = mainWindow(L, screen, { dock, minW: 1100, minH: 740 });
    const overlays = pickOverlays(L);
    const step = 2; // "Plan & billing" is current
    const wsName = D.pick(WS_NAMES);
    const region = D.int(0, 2);
    const plan = D.int(0, 2);
    const annual = D.chance(0.5);
    const year = 2027;
    const month = D.int(0, 11);
    const day = D.int(1, 28);
    const optUpdates = D.chance(0.5);
    const sso = D.chance(0.5);
    const twofa = D.chance(0.5);
    const teamSize = D.pick(["1–10", "11–50", "51–200", "201–1000"]);
    const industry = D.pick(["Healthcare", "Retail", "Energy", "Software", "Logistics"]);
    const dateStr = `${MONTHS[month]!.slice(0, 3)} ${day}, ${year}`;

    const nav = NAV.map(
      ([n, ic], i) => `<div class="fw-navi${i === 5 ? " active" : ""}" role="link" ${tgt(`nav:${n}`)}>${icon(ic, 15)}${n}</div>`,
    ).join("");
    const steps = STEPS.map(
      (s, i) =>
        `${i ? '<div class="fw-line"></div>' : ""}<div class="fw-step${i < step ? " done" : i === step ? " cur" : ""}" role="button" ${tgt(`step:${s}`)}>` +
        `<span class="n">${i < step ? icon("checkbox", 12, 2) : i + 1}</span>${s}</div>`,
    ).join("");

    const radios = REGIONS.map(
      (r, i) => `<label role="radio" ${tgt(`region:${r}`)}><span class="k-radio${i === region ? " on" : ""}"></span>${r}</label>`,
    ).join("");
    const plans = PLANS.map(
      ([p, price], i) =>
        `<div class="fw-plan${i === plan ? " on" : ""}" role="radio" ${tgt(`plan:${p}`)}><span class="k-radio${i === plan ? " on" : ""}"></span>` +
        `<div><b>${p}</b><br><span>${price}/seat/mo</span></div></div>`,
    ).join("");
    const check = (id: string, on: boolean, label: string) =>
      `<div class="fw-opt"><span class="k-check${on ? " on" : ""}" role="checkbox" aria-label="${esc(label)}" ${tgt(id)}>${on ? icon("checkbox", 11, 2.2) : ""}</span>${esc(label)}</div>`;
    const toggle = (id: string, on: boolean, label: string) =>
      `<div class="fw-opt"><span class="k-toggle${on ? " on" : ""}" role="switch" aria-label="${esc(label)}" ${tgt(id)}></span>${esc(label)}</div>`;

    const card =
      `<div class="fw-card">` +
      `<div class="fw-f">Workspace name<div class="k-input" role="textbox" ${tgt("in:name")}>${esc(wsName)}</div></div>` +
      `<div class="fw-f">Billing email<div class="k-input placeholder" role="textbox" ${tgt("in:email")}>billing@example.com</div></div>` +
      `<div class="fw-f">Team size<div class="k-input fw-select" role="combobox" ${tgt("sel:size")}>${teamSize}${icon("chevronDown", 14)}</div></div>` +
      `<div class="fw-f">Industry<div class="k-input fw-select" role="combobox" ${tgt("sel:industry")}>${industry}${icon("chevronDown", 14)}</div></div>` +
      `<div class="fw-f full">Data region<div class="fw-radios">${radios}</div></div>` +
      `<div class="fw-f full">Plan<div class="fw-plans">${plans}</div></div>` +
      `<div class="fw-f">Billing cycle<div class="fw-seg"><div class="${annual ? "" : "on"}" role="radio" ${tgt("cycle:monthly")}>Monthly</div>` +
      `<div class="${annual ? "on" : ""}" role="radio" ${tgt("cycle:annual")}>Annual (save 15%)</div></div></div>` +
      `<div class="fw-f">Start date<div class="fw-date"><div class="k-input" role="textbox" ${tgt("in:date")}>${dateStr}</div>` +
      `<button class="k-btn" aria-label="Open calendar" ${tgt("date-btn")} style="width:30px;height:30px;padding:0">${icon("calendarDay", 15)}</button></div></div>` +
      `<div class="fw-f"><div class="fw-opts">${check("chk:updates", optUpdates, "Send me product updates")}${check("chk:terms", false, "I agree to the Terms of Service")}</div></div>` +
      `<div class="fw-f"><div class="fw-opts">${toggle("tg:sso", sso, "Enable single sign-on (SSO)")}${toggle("tg:2fa", twofa, "Require two-factor authentication")}</div></div>` +
      `</div>`;
    const foot =
      `<div class="fw-foot"><button class="k-btn back" ${tgt("btn:back")}>${icon("chevronLeft", 14)}Back</button>` +
      `<button class="k-btn" ${tgt("btn:draft")}>Save draft</button><button class="k-btn primary" ${tgt("btn:continue")}>Continue</button></div>`;

    let overlayHtml = "";
    const om: TargetSpec["hints"] = ["overlapping-modal"];
    const overlayTargets: TargetSpec[] = [];
    if (overlays.has("cookie")) {
      overlayHtml +=
        `<div class="fw-cookie" data-rs-layer="cookie" role="dialog"><p>We use cookies to keep you signed in and to measure usage. You can change this any time.</p>` +
        `<button class="k-btn sm" ${tgt("ck:customize")}>Customize</button><button class="k-btn sm" ${tgt("ck:reject")}>Reject all</button>` +
        `<button class="k-btn sm primary" ${tgt("ck:accept")}>Accept all</button>` +
        `<button class="k-icon" aria-label="Dismiss cookie banner" ${tgt("ck:close")}>${icon("close", 14)}</button></div>`;
      overlayTargets.push(
        T("ck:customize", "button", "Customize", "Customize cookie settings in the banner", om),
        T("ck:reject", "button", "Reject all", "Reject all cookies", om),
        T("ck:accept", "button", "Accept all", "Accept all cookies", om),
        T("ck:close", "button", "Dismiss cookie banner", "Dismiss the cookie banner with its × button", om),
      );
    }
    if (overlays.has("toast")) {
      overlayHtml +=
        `<div class="fw-toast" data-rs-layer="toast" role="status"><span class="dot"></span><span class="m">Draft saved</span>` +
        `<span class="fw-link" role="button" ${tgt("toast:undo")}>Undo</span>` +
        `<button class="k-icon" aria-label="Dismiss notification" ${tgt("toast:close")}>${icon("close", 13)}</button></div>`;
      overlayTargets.push(
        T("toast:undo", "button", "Undo", 'Click Undo in the "Draft saved" notification', om),
        T("toast:close", "button", "Dismiss notification", 'Close the "Draft saved" notification', om),
      );
    }
    let dpHtml = "";
    if (overlays.has("datepicker")) {
      const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
      const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      const cells = [
        ..."SMTWTFS".split("").map((d) => `<div class="dow">${d}</div>`),
        ...Array.from({ length: first }, () => "<div></div>"),
        ...Array.from(
          { length: days },
          (_, i) => `<div class="fw-day${i + 1 === day ? " sel" : ""}" role="gridcell" ${tgt(`day:${i + 1}`)}>${i + 1}</div>`,
        ),
      ].join("");
      dpHtml =
        `<div class="fw-dp" data-rs-layer="datepicker" role="dialog" style="right:${L.int(70, 110)}px;top:${L.int(464, 476)}px"><div class="hd">` +
        `<button class="k-icon" aria-label="Previous month" ${tgt("dp:prev")}>${icon("chevronLeft", 14)}</button>${MONTHS[month]} ${year}` +
        `<button class="k-icon" aria-label="Next month" ${tgt("dp:next")}>${icon("chevronRight", 14)}</button></div><div class="grid">${cells}</div></div>`;
      const dg: TargetSpec["hints"] = ["overlapping-modal", "dense-grid"];
      for (const d of D.sample(Array.from({ length: days }, (_, i) => i + 1), 8)) {
        overlayTargets.push(T(`day:${d}`, "gridcell", String(d), `Pick ${MONTHS[month]} ${d} in the open date picker`, dg));
      }
      overlayTargets.push(
        T("dp:prev", "button", "Previous month", "Go to the previous month in the date picker", om),
        T("dp:next", "button", "Next month", "Go to the next month in the date picker", om),
      );
    }
    if (overlays.has("modal")) {
      overlayHtml +=
        `<div class="k-backdrop" data-rs-layer="backdrop"></div><div class="k-modal fw-modal" data-rs-layer="modal" role="dialog" ` +
        `style="width:400px;left:calc(50% - 200px);top:${L.int(160, 240)}px"><div class="fw-modal-title">Leave setup?` +
        `<button class="k-icon" aria-label="Close dialog" ${tgt("modal:close")}>${icon("close", 14)}</button></div>` +
        `<p>Your progress on “Plan & billing” hasn't been saved. You can save a draft and finish later.</p>` +
        `<div class="acts"><button class="k-btn" ${tgt("modal:cancel")}>Keep editing</button><button class="k-btn" ${tgt("modal:draft")}>Save draft</button>` +
        `<button class="k-btn primary" style="background:#e5484d;border-color:#e5484d" ${tgt("modal:leave")}>Leave</button></div></div>`;
      overlayTargets.push(
        T("modal:close", "button", "Close dialog", 'Close the "Leave setup?" dialog with its × button', om),
        T("modal:cancel", "button", "Keep editing", 'Click "Keep editing" in the dialog', om),
        T("modal:draft", "button", "Save draft", "Save a draft from the dialog", om),
        T("modal:leave", "button", "Leave", "Confirm leaving setup in the dialog", om),
      );
    }

    const body =
      `<div class="fw-body"><div class="fw-nav"><div class="fw-brand">${APP}</div>${nav}</div>` +
      `<div class="fw-main"><div class="fw-title">Set up your workspace</div><div class="fw-sub">Step ${step + 1} of 4 · You can change these later in Settings.</div>` +
      `<div class="fw-steps">${steps}</div>${card}${foot}</div>${dpHtml}${overlayHtml}</div>`;

    const desktop: DesktopSpec = {
      theme,
      appName: APP,
      menus: ["File", "Edit", "View", "History", "Window", "Help"],
      clock: seededClock(L),
      windows: [{ id: "app", title: `Workspace setup — ${APP}`, ...win, active: true, body }],
      dock,
      wallpaperHue: L.int(0, 359),
    };

    const rel: TargetSpec["hints"] = ["relative-spatial"];
    // Seeded choice between direct and relative phrasing (never both for one target).
    const say = (direct: string, relative: string): [string, TargetSpec["hints"]] =>
      P.chance(0.4) ? [relative, rel] : [direct, []];
    const planT = PLANS.map(([p], i) => {
      const [ins, h] = say(`Choose the ${p} plan`, `Choose the ${ORDINAL[i]} plan card from the left`);
      return T(`plan:${p}`, "radio", p, ins, h);
    });
    const regionT = REGIONS.map((r, i) => {
      const [ins, h] = say(`Select ${r} as the data region`, `Select the ${ORDINAL[i]} data region option`);
      return T(`region:${r}`, "radio", r, ins, h);
    });
    const pool: TargetSpec[] = [
      ...NAV.filter((_, i) => i !== 5).map(([n]) => T(`nav:${n}`, "link", n, `Go to ${n} in the sidebar`)),
      T(`step:${STEPS[0]}`, "button", STEPS[0]!, `Go back to the "${STEPS[0]}" step in the progress bar`),
      T(`step:${STEPS[1]}`, "button", STEPS[1]!, `Go back to the "${STEPS[1]}" step in the progress bar`),
      T(`step:${STEPS[3]}`, "button", STEPS[3]!, `Jump to the "${STEPS[3]}" step in the progress bar`),
      T("in:name", "textbox", "Workspace name", "Edit the workspace name"),
      T("in:email", "textbox", "Billing email", "Click the billing email field"),
      T("sel:size", "combobox", "Team size", "Open the Team size dropdown"),
      T("sel:industry", "combobox", "Industry", "Open the Industry dropdown"),
      ...regionT,
      ...planT,
      annual ? T("cycle:monthly", "radio", "Monthly", "Switch billing to Monthly") : T("cycle:annual", "radio", "Annual", "Switch billing to Annual"),
      T("in:date", "textbox", "Start date", "Click the start date field"),
      T("date-btn", "button", "Open calendar", "Open the calendar next to the start date"),
      T("chk:updates", "checkbox", "Send me product updates", `${optUpdates ? "Uncheck" : "Check"} "Send me product updates"`),
      T("chk:terms", "checkbox", "I agree to the Terms of Service", "Agree to the Terms of Service"),
      T("tg:sso", "switch", "Enable single sign-on (SSO)", `Turn ${sso ? "off" : "on"} single sign-on (SSO)`),
      T("tg:2fa", "switch", "Require two-factor authentication", `Turn ${twofa ? "off" : "on"} the two-factor authentication requirement`),
      T("btn:back", "button", "Back", "Go back to the previous step"),
      T("btn:draft", "button", "Save draft", overlays.has("modal") ? "Click Save draft at the bottom of the form" : "Save a draft"),
      T("btn:continue", "button", "Continue", "Continue to the next step"),
      ...overlayTargets,
      ...shellTargets(desktop),
    ];
    return { appName: APP, html: renderDesktop(desktop, KIT_CSS + CSS), windowCount: 1, targets: pool };
  },
};
