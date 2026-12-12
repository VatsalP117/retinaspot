/**
 * Multi-step SaaS settings form with dropdowns, radios, checkboxes, switches, a date
 * field and plan cards with identical "Select" buttons. Each seed picks an overlay
 * state: none, open dropdown, open date picker, modal dialog, or toast + cookie banner.
 * Controls hidden under an overlay are proposed too and must be rejected by capture.
 */

import { companies, people } from "../src/data.ts";
import { icon } from "../src/icons.ts";
import type { Rng } from "../src/rng.ts";
import { desktop, MENU_BAR_H } from "../src/shell.ts";
import type { Scene, SceneContext, SceneSpec, TaskSpec } from "../src/types.ts";

const APP = "Plinth";

type Overlay = "none" | "dropdown" | "datepicker" | "modal" | "banners";

const COUNTRIES = [
  "Australia", "Austria", "Belgium", "Canada", "Denmark", "Finland", "France", "Germany", "Ireland",
  "Italy", "Japan", "Netherlands", "Norway", "Portugal", "Spain", "Sweden", "Switzerland",
] as const;
const STEPS = ["Account", "Plan", "Billing", "Review"] as const;
const PLANS = [
  ["starter", "Starter", 12],
  ["team", "Team", 29],
  ["business", "Business", 59],
] as const;
const NOTIFS = ["Email me invoices", "Weekly usage report", "Product updates", "Security alerts"] as const;
const SWITCHES = ["Enable single sign-on", "Require two-factor auth", "Allow guest access"] as const;
const CYCLES = ["Monthly", "Annual", "Every two years"] as const;
const MONTHS = [
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
] as const;
const NAV = [
  ["home", "home", "Overview"],
  ["inbox", "inbox", "Inbox"],
  ["reports", "chartPie", "Reports"],
  ["people", "users", "Members"],
  ["settings", "gear", "Settings"],
] as const;

const CSS = `
.fm { display: flex; height: 100%; font-size: 13px; position: relative; }
.fm-nav { width: 200px; flex: none; background: var(--win-bg-2); border-right: 1px solid var(--line); padding: 14px 10px; display: flex; flex-direction: column; gap: 2px; }
.fm-nav .brand { font-weight: 800; font-size: 15px; padding: 2px 8px 14px; display: flex; align-items: center; gap: 8px; }
.fm-nav .brand i { width: 22px; height: 22px; border-radius: 6px; background: var(--accent); display: block; }
.fm-nav .ni { height: 30px; display: flex; align-items: center; gap: 9px; padding: 0 9px; border-radius: 6px; color: var(--fg-2); }
.fm-nav .ni.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.fm-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.fm-top { height: 52px; flex: none; display: flex; align-items: center; padding: 0 24px; border-bottom: 1px solid var(--line); gap: 12px; }
.fm-top h1 { font-size: 16px; margin: 0; }
.fm-top .who { margin-left: auto; display: flex; align-items: center; gap: 8px; color: var(--fg-2); font-size: 12.5px; }
.fm-top .av { width: 28px; height: 28px; border-radius: 50%; background: #b067d1; color: #fff; font-weight: 700; font-size: 11px; display: flex; align-items: center; justify-content: center; }
.fm-steps { display: flex; align-items: center; gap: 8px; padding: 16px 24px 6px; flex: none; }
.fm-step { display: flex; align-items: center; gap: 8px; color: var(--fg-2); white-space: nowrap; }
.fm-step .n { width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid var(--line); display: flex; align-items: center; justify-content: center; font-size: 11.5px; font-weight: 700; }
.fm-step.done .n { background: var(--accent); border-color: var(--accent); color: #fff; }
.fm-step.cur { color: var(--fg); font-weight: 600; }
.fm-step.cur .n { border-color: var(--accent); color: var(--accent); }
.fm-steps .bar { width: 48px; height: 2px; background: var(--line); }
.fm-body { flex: 1; min-height: 0; overflow: hidden; padding: 10px 24px; display: grid; grid-template-columns: 1fr 1fr; gap: 14px 28px; align-content: start; }
.fm-sec { border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; background: var(--win-bg); }
.fm-sec h3 { margin: 0 0 10px; font-size: 13.5px; }
.fm-sec.wide { grid-column: 1 / -1; }
.fm-f { margin-bottom: 10px; position: relative; }
.fm-f label { display: block; font-size: 12px; color: var(--fg-2); margin-bottom: 4px; font-weight: 600; }
.fm-in { height: 32px; border: 1px solid var(--line); border-radius: 7px; display: flex; align-items: center; padding: 0 10px; background: var(--win-bg); gap: 6px; }
.fm-in.sel { justify-content: space-between; }
.fm-in.focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.fm-in .ph { color: var(--fg-3); }
.fm-in .cal { margin-left: auto; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; border-radius: 5px; color: var(--fg-2); }
.fm-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.fm-radio, .fm-check, .fm-sw { display: flex; align-items: center; gap: 8px; height: 26px; }
.fm-radio .dot { width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid var(--fg-3); display: flex; align-items: center; justify-content: center; flex: none; }
.fm-radio.on .dot { border-color: var(--accent); }
.fm-radio.on .dot::after { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
.fm-check .box { width: 16px; height: 16px; border-radius: 4px; border: 1.5px solid var(--fg-3); display: flex; align-items: center; justify-content: center; flex: none; color: #fff; }
.fm-check.on .box { background: var(--accent); border-color: var(--accent); }
.fm-sw { justify-content: space-between; height: 30px; }
.fm-sw .tg { width: 34px; height: 20px; border-radius: 10px; background: var(--line); position: relative; flex: none; }
.fm-sw .tg::after { content: ""; position: absolute; left: 2px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
.fm-sw.on .tg { background: #2fbf71; }
.fm-sw.on .tg::after { left: 16px; }
.fm-plans { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.fm-plan { border: 1px solid var(--line); border-radius: 9px; padding: 12px; display: flex; flex-direction: column; gap: 6px; }
.fm-plan.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.fm-plan .pr { font-size: 20px; font-weight: 700; }
.fm-plan .pr small { font-size: 12px; color: var(--fg-2); font-weight: 400; }
.btn { height: 30px; padding: 0 14px; border-radius: 7px; border: 1px solid var(--line); background: var(--win-bg); display: inline-flex; align-items: center; justify-content: center; font-weight: 600; white-space: nowrap; }
.btn.pri { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn.danger { background: #e5484d; border-color: #e5484d; color: #fff; }
.fm-foot { height: 58px; flex: none; display: flex; align-items: center; gap: 10px; padding: 0 24px; border-top: 1px solid var(--line); }
.fm-foot .sp { flex: 1; }
.pop { position: absolute; z-index: 50; background: var(--win-bg); border: 1px solid var(--line); border-radius: 9px; box-shadow: 0 10px 30px rgba(0,0,0,.22); }
.pop.dd { left: 0; right: 0; top: calc(100% + 4px); padding: 4px; max-height: 236px; overflow: hidden; }
.pop.dd .op { height: 26px; display: flex; align-items: center; padding: 0 10px; border-radius: 5px; }
.pop.dd .op.hl { background: var(--accent); color: #fff; }
.pop.dp { left: 0; top: calc(100% + 4px); width: 252px; padding: 10px; }
.dp-h { display: flex; align-items: center; justify-content: space-between; font-weight: 700; margin-bottom: 6px; }
.dp-h .nb { width: 24px; height: 24px; border-radius: 5px; display: flex; align-items: center; justify-content: center; color: var(--fg-2); }
.dp-g { display: grid; grid-template-columns: repeat(7, 32px); grid-auto-rows: 28px; }
.dp-g .dw { font-size: 10.5px; color: var(--fg-3); display: flex; align-items: center; justify-content: center; font-weight: 600; }
.dp-g .d { display: flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 12px; }
.dp-g .d.out { color: var(--fg-3); }
.dp-g .d.on { background: var(--accent); color: #fff; font-weight: 700; }
.dp-g .d.today { box-shadow: inset 0 0 0 1px var(--accent); }
.scrim { position: absolute; inset: 0; background: rgba(0,0,0,.32); z-index: 80; }
.modal { position: absolute; z-index: 90; left: 50%; top: 42%; transform: translate(-50%, -50%); width: 400px; background: var(--win-bg);
  border-radius: 12px; box-shadow: 0 24px 70px rgba(0,0,0,.4); padding: 20px; }
.modal h2 { margin: 0 0 8px; font-size: 16px; }
.modal p { margin: 0 0 18px; color: var(--fg-2); line-height: 1.45; }
.modal .x { position: absolute; right: 12px; top: 12px; width: 24px; height: 24px; border-radius: 6px; display: flex; align-items: center; justify-content: center; color: var(--fg-2); }
.modal .acts { display: flex; justify-content: flex-end; gap: 8px; }
.toast { position: absolute; z-index: 70; right: 20px; bottom: var(--toast-b); width: 300px; background: #26262a; color: #f2f2f4; border-radius: 10px;
  padding: 12px 12px 12px 14px; display: flex; align-items: center; gap: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.35); }
.toast .msg { flex: 1; font-size: 12.5px; }
.toast .u { color: #7db3ff; font-weight: 700; }
.toast .x { width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; color: #aaa; }
.cookie { position: absolute; z-index: 60; left: 0; right: 0; bottom: 0; padding: 14px 24px; background: var(--win-bg-3); border-top: 1px solid var(--line);
  display: flex; align-items: center; gap: 10px; box-shadow: 0 -6px 20px rgba(0,0,0,.12); }
.cookie .msg { flex: 1; color: var(--fg-2); font-size: 12.5px; }
`;

function build(ctx: SceneContext): SceneSpec {
  const { rng, theme } = ctx;
  const winX = rng.int(30, 110);
  const winY = MENU_BAR_H + rng.int(8, 26);
  const winW = 1470 - winX - rng.int(30, 110);
  const winH = 956 - winY - rng.int(12, 30);
  const overlay: Overlay = rng.pick(["none", "dropdown", "datepicker", "modal", "banners"] as const);

  const company = companies(rng, 1)[0] as string;
  const [userName] = people(rng, 1) as [string];
  const email = `${userName.split(" ")[0]?.toLowerCase()}@${company.split(" ")[0]?.toLowerCase()}.example`;
  const step = rng.int(1, 2);
  const country = rng.pick(COUNTRIES);
  const cycle = rng.int(0, 2);
  const plan = rng.int(0, 2);
  const checks = NOTIFS.map(() => rng.bool());
  const switches = SWITCHES.map(() => rng.bool());
  const month = rng.int(0, 11);
  const day = rng.int(3, 26);
  const dateStr = `${String(month + 1).padStart(2, "0")}/${String(day).padStart(2, "0")}/2027`;
  const seats = rng.int(3, 120);

  // --- overlays (built first: some live inside fields) -------------------------------
  let ddPop = "";
  let dpPop = "";
  let topOverlay = "";
  let confirmText = "";
  let cancelText = "";
  const visibleCountries = COUNTRIES.slice(0, 0);
  if (overlay === "dropdown") {
    const start = Math.max(0, Math.min(COUNTRIES.indexOf(country) - 3, COUNTRIES.length - 8));
    visibleCountries.push(...COUNTRIES.slice(start, start + 8));
    ddPop = `<div class="pop dd">${visibleCountries
      .map((c) => `<div class="op${c === country ? " hl" : ""}" data-rs-target="opt-${c}">${c}</div>`)
      .join("")}</div>`;
  }
  // Calendar for the selected month in 2027 (Monday first).
  const first = new Date(Date.UTC(2027, month, 1)).getUTCDay(); // 0 = Sunday
  const lead = (first + 6) % 7;
  const daysIn = new Date(Date.UTC(2027, month + 1, 0)).getUTCDate();
  if (overlay === "datepicker") {
    const cells: string[] = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => `<div class="dw">${d}</div>`);
    for (let i = 0; i < lead; i++) cells.push(`<div class="d out">${new Date(Date.UTC(2027, month, 0 - lead + i + 1)).getUTCDate()}</div>`);
    for (let d = 1; d <= daysIn; d++) cells.push(`<div class="d${d === day ? " on" : ""}" data-rs-target="day-${d}">${d}</div>`);
    let trail = 1;
    while (cells.length % 7 !== 0) cells.push(`<div class="d out">${trail++}</div>`);
    dpPop = `<div class="pop dp"><div class="dp-h"><button class="nb" aria-label="Previous month" data-rs-target="dp-prev">${icon("chevronLeft", 13)}</button>${MONTHS[month]} 2027<button class="nb" aria-label="Next month" data-rs-target="dp-next">${icon("chevronRight", 13)}</button></div><div class="dp-g">${cells.join("")}</div></div>`;
  }
  if (overlay === "modal") {
    const kind = rng.pick(["discard", "remove"] as const);
    confirmText = kind === "discard" ? "Discard" : "Remove member";
    cancelText = kind === "discard" ? "Keep editing" : "Cancel";
    topOverlay =
      `<div class="scrim"></div><div class="modal" role="dialog"><button class="x" aria-label="Close dialog" data-rs-target="md-close">${icon("close", 13)}</button>` +
      (kind === "discard"
        ? `<h2>Discard unsaved changes?</h2><p>You edited ${rng.int(2, 6)} fields on this step. If you leave now, those changes will be lost.</p><div class="acts"><button class="btn" data-rs-target="md-cancel">Keep editing</button><button class="btn danger" data-rs-target="md-confirm">Discard</button></div>`
        : `<h2>Remove ${userName} from ${company}?</h2><p>They will lose access to all projects immediately. You can invite them again later.</p><div class="acts"><button class="btn" data-rs-target="md-cancel">Cancel</button><button class="btn danger" data-rs-target="md-confirm">Remove member</button></div>`) +
      `</div>`;
  }
  if (overlay === "banners") {
    topOverlay =
      `<div class="toast" style="--toast-b:${rng.int(70, 96)}px">${icon("checkCircle", 16)}<div class="msg">Draft saved · ${rng.int(2, 9)} changes</div>` +
      `<button class="u" data-rs-target="toast-undo">Undo</button><button class="x" aria-label="Dismiss notification" data-rs-target="toast-close">${icon("close", 12)}</button></div>` +
      `<div class="cookie"><div class="msg">We use cookies to keep you signed in and to measure usage. You can change this at any time.</div>` +
      `<button class="btn" data-rs-target="ck-prefs">Preferences</button><button class="btn" data-rs-target="ck-reject">Reject all</button><button class="btn pri" data-rs-target="ck-accept">Accept all</button></div>`;
  }

  // --- page -----------------------------------------------------------------------------
  const nav = NAV.map(([id, ic, label]) => `<div class="ni${id === "settings" ? " on" : ""}" data-rs-target="nav-${id}">${icon(ic, 15)}${label}</div>`).join("");
  const steps = STEPS.map((s, i) => {
    const cls = i < step ? "done" : i === step ? "cur" : "";
    return `${i ? '<div class="bar"></div>' : ""}<div class="fm-step ${cls}" data-rs-target="step-${i}"><span class="n">${i < step ? icon("check", 11) : i + 1}</span>${s}</div>`;
  }).join("");

  const radio = (on: boolean, label: string, id: string) =>
    `<div class="fm-radio${on ? " on" : ""}"><span class="dot" data-rs-target="${id}"></span><span data-rs-target="${id}-label">${label}</span></div>`;
  const check = (on: boolean, label: string, id: string) =>
    `<div class="fm-check${on ? " on" : ""}"><span class="box" data-rs-target="${id}">${on ? icon("check", 11) : ""}</span><span data-rs-target="${id}-label">${label}</span></div>`;

  const body = `
<div class="fm-body">
  <div class="fm-sec">
    <h3>Organization</h3>
    <div class="fm-f"><label>Company name</label><div class="fm-in" data-rs-target="in-company">${company}</div></div>
    <div class="fm-f"><label>Billing email</label><div class="fm-in" data-rs-target="in-email">${email}</div></div>
    <div class="fm-row2">
      <div class="fm-f"><label>Country</label><div class="fm-in sel${overlay === "dropdown" ? " focus" : ""}" data-rs-target="in-country">${country}${icon("chevronDown", 12)}</div>${ddPop}</div>
      <div class="fm-f"><label>Seats</label><div class="fm-in" data-rs-target="in-seats">${seats}</div></div>
    </div>
    <div class="fm-f"><label>Start date</label><div class="fm-in${overlay === "datepicker" ? " focus" : ""}" data-rs-target="in-date">${dateStr}<button class="cal" aria-label="Open calendar" data-rs-target="in-date-cal">${icon("calendar", 14)}</button></div>${dpPop}</div>
  </div>
  <div class="fm-sec">
    <h3>Billing cycle</h3>
    ${CYCLES.map((c, i) => radio(i === cycle, c, `cyc-${i}`)).join("")}
    <h3 style="margin-top:12px">Notifications</h3>
    ${NOTIFS.map((n, i) => check(checks[i] as boolean, n, `nt-${i}`)).join("")}
    <h3 style="margin-top:12px">Security</h3>
    ${SWITCHES.map((s, i) => `<div class="fm-sw${switches[i] ? " on" : ""}"><span>${s}</span><span class="tg" data-rs-target="sw-${i}"></span></div>`).join("")}
  </div>
  <div class="fm-sec wide">
    <h3>Plan</h3>
    <div class="fm-plans">${PLANS.map(
      ([id, name, price], i) =>
        `<div class="fm-plan${i === plan ? " on" : ""}"><b>${name}</b><div class="pr">$${price}<small> / seat / mo</small></div>` +
        `<button class="btn${i === plan ? " pri" : ""}" data-rs-target="plan-${id}">${i === plan ? "Selected" : "Select"}</button></div>`,
    ).join("")}</div>
  </div>
</div>`;

  const content = `
<div class="fm">
  <div class="fm-nav"><div class="brand"><i></i>${APP}</div>${nav}</div>
  <div class="fm-main">
    <div class="fm-top"><h1>Workspace setup</h1><div class="who"><span>${userName}</span><span class="av">${userName.split(" ").map((p) => p[0]).join("")}</span></div></div>
    <div class="fm-steps">${steps}</div>
    ${body}
    <div class="fm-foot"><button class="btn" data-rs-target="ft-back">Back</button><div class="sp"></div>
      <button class="btn" data-rs-target="ft-draft">Save draft</button><button class="btn pri" data-rs-target="ft-next">Continue</button></div>
  </div>
  ${topOverlay}
</div>`;

  const bodyHtml = desktop({
    theme,
    appName: APP,
    menus: ["File", "Edit", "View", "History", "Window", "Help"],
    windows: [{ title: `${APP} — Workspace setup`, x: winX, y: winY, w: winW, h: winH, content, active: true }],
    rng,
  });

  // --- tasks --------------------------------------------------------------------------------
  const base: TaskSpec[] = [];
  const otherCycle = rng.pick([0, 1, 2].filter((i) => i !== cycle));
  base.push({ target: `cyc-${otherCycle}`, instruction: `Select the "${CYCLES[otherCycle]}" billing cycle`, role: "radio", label: CYCLES[otherCycle] ?? null });
  const ni = rng.int(0, NOTIFS.length - 1);
  base.push({
    target: `nt-${ni}`,
    instruction: `${checks[ni] ? "Uncheck" : "Check"} the "${NOTIFS[ni]}" checkbox`,
    role: "checkbox",
    label: NOTIFS[ni] ?? null,
  });
  const si = rng.int(0, SWITCHES.length - 1);
  base.push({
    target: `sw-${si}`,
    instruction: `Turn ${switches[si] ? "off" : "on"} the "${SWITCHES[si]}" switch`,
    role: "switch",
    label: SWITCHES[si] ?? null,
    relativeSpatial: true,
  });
  const otherPlan = rng.pick([0, 1, 2].filter((i) => i !== plan));
  const [pid, pname] = PLANS[otherPlan] as (typeof PLANS)[number];
  base.push({ target: `plan-${pid}`, instruction: `Click "Select" on the ${pname} plan card`, role: "button", label: "Select", relativeSpatial: true });
  const toStep = rng.pick([0, 1, 2, 3].filter((i) => i !== step));
  base.push({ target: `step-${toStep}`, instruction: `Go to the "${STEPS[toStep]}" step in the progress bar`, role: "link", label: STEPS[toStep] ?? null });
  base.push(
    rng.pick<TaskSpec>([
      { target: "ft-next", instruction: "Continue to the next step", role: "button", label: "Continue" },
      { target: "ft-draft", instruction: "Save this form as a draft", role: "button", label: "Save draft" },
      { target: "ft-back", instruction: "Go back to the previous step", role: "button", label: "Back" },
    ]),
    rng.pick<TaskSpec>([
      { target: "in-date-cal", instruction: "Open the calendar for the Start date field", role: "button", label: "Open calendar" },
      { target: "in-country", instruction: "Open the Country dropdown", role: "combobox", label: country },
      { target: "in-seats", instruction: "Click the Seats field", role: "textbox", label: String(seats) },
      { target: `nav-${rng.pick(["home", "inbox", "reports", "people"])}`, instruction: "", role: "link", label: null },
    ]),
  );
  // Fill in the nav instruction now that we know which item was picked.
  const navTask = base[base.length - 1] as TaskSpec;
  if (navTask.target.startsWith("nav-")) {
    const n = NAV.find(([id]) => `nav-${id}` === navTask.target) as (typeof NAV)[number];
    navTask.instruction = `Open ${n[2]} in the left navigation`;
    navTask.label = n[2];
  }

  const over: TaskSpec[] = [];
  if (overlay === "dropdown") {
    const pickC = rng.pick(visibleCountries.filter((c) => c !== country));
    over.push({ target: `opt-${pickC}`, instruction: `Choose ${pickC} from the open country list`, role: "option", label: pickC });
  } else if (overlay === "datepicker") {
    const d = rng.pick([...Array(daysIn).keys()].map((i) => i + 1).filter((x) => x !== day));
    over.push(
      { target: `day-${d}`, instruction: `Pick ${MONTHS[month]} ${d} in the open date picker`, role: "gridcell", label: String(d), denseGrid: true },
      rng.pick<TaskSpec>([
        { target: "dp-next", instruction: "Go to the next month in the date picker", role: "button", label: "Next month" },
        { target: "dp-prev", instruction: "Go to the previous month in the date picker", role: "button", label: "Previous month" },
      ]),
    );
  } else if (overlay === "modal") {
    over.push(
      rng.pick<TaskSpec>([
        { target: "md-confirm", instruction: "Confirm the action in the dialog", role: "button", label: confirmText },
        { target: "md-cancel", instruction: "Cancel the dialog without making changes", role: "button", label: cancelText },
      ]),
      { target: "md-close", instruction: "Close the dialog using its X button", role: "button", label: "Close dialog" },
    );
  } else if (overlay === "banners") {
    over.push(
      rng.pick<TaskSpec>([
        { target: "toast-undo", instruction: "Undo the save from the notification", role: "button", label: "Undo" },
        { target: "toast-close", instruction: "Dismiss the 'Draft saved' notification", role: "button", label: "Dismiss notification" },
      ]),
      rng.pick<TaskSpec>([
        { target: "ck-accept", instruction: "Accept all cookies", role: "button", label: "Accept all" },
        { target: "ck-reject", instruction: "Reject all cookies", role: "button", label: "Reject all" },
        { target: "ck-prefs", instruction: "Open cookie preferences", role: "button", label: "Preferences" },
      ]),
    );
  }
  // Under a modal, every base control is covered: capture must reject them all.
  const tasks = [...over, ...base];
  return { appName: APP, bodyHtml, css: CSS, tasks, windowCount: 1, overlay: overlay !== "none" };
}

export const form: Scene = { id: "form", build };
