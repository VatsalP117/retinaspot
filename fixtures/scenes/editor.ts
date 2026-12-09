/**
 * Icon-heavy design editor ("Inkwell", fictional): 22pt tool rail, document tabs
 * with tiny close buttons, layers panel with faint per-row eye/lock icons,
 * inspector with align icon grid and X/Y/W/H fields, canvas frames. Seeded
 * variants: Dock, tab set, layer order/selection, optional color-picker popover.
 */
import { icon, type IconName } from "../src/icons.ts";
import { KIT_CSS, ORDINAL, T, mainWindow } from "../src/kit.ts";
import { esc, renderDesktop, seededClock, shellTargets, tgt, type DesktopSpec } from "../src/shell.ts";
import type { Scene, SceneContext, SceneRender, TargetSpec } from "../src/types.ts";

const APP = "Inkwell";

const TOOLS: [string, string, IconName, string][] = [
  ["move", "Move", "cursor", "Switch to the Move (pointer) tool"],
  ["frame", "Frame", "frame", "Select the Frame tool"],
  ["rect", "Rectangle", "square", "Select the Rectangle tool"],
  ["ellipse", "Ellipse", "circle", "Select the Ellipse tool"],
  ["pen", "Pen", "pen", "Select the Pen tool"],
  ["text", "Text", "type", "Select the Text tool"],
  ["image", "Place image", "photo", "Use the Place image tool"],
  ["hand", "Hand", "hand", "Select the Hand (pan) tool"],
  ["comment", "Comment", "comment", "Select the Comment tool"],
];

const ALIGN: [string, string, IconName, string][] = [
  ["left", "Align left", "alignHLeft", "Align the selection to the left edge"],
  ["hcenter", "Align horizontal centers", "alignHCenter", "Align the selection's horizontal centers"],
  ["right", "Align right", "alignHRight", "Align the selection to the right edge"],
  ["top", "Align top", "alignTop", "Align the selection to the top edge"],
  ["vcenter", "Align vertical centers", "alignMiddle", "Align the selection's vertical centers"],
  ["bottom", "Align bottom", "alignBottom", "Align the selection to the bottom edge"],
  ["distribute", "Distribute", "distribute", "Distribute the selected layers evenly"],
];

const LAYER_NAMES = ["Nav Bar", "Hero Title", "Hero Image", "CTA Button", "Feature Grid", "Pricing Card", "Testimonial", "FAQ", "Footer", "Logo", "Background", "Divider", "Badge", "Avatar Stack"];
const LAYER_ICONS: IconName[] = ["frame", "type", "photo", "square", "frame", "square", "type", "type", "frame", "circle", "square", "square", "circle", "frame"];
const DOCS = ["Landing v3", "Icon Set", "Onboarding Flow", "Email Header", "Pitch Deck"];
const SWATCHES = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#6366f1", "#a855f7", "#ec4899", "#f43f5e", "#0f172a", "#475569", "#94a3b8", "#e2e8f0", "#ffffff", "#000000"];

const CSS = `
.ik-top { height: 40px; flex: none; display: flex; align-items: center; border-bottom: 1px solid var(--line);
  background: var(--header-bg); padding: 0 8px; gap: 4px; }
.ik-tab { height: 28px; display: flex; align-items: center; gap: 6px; padding: 0 6px 0 12px; border-radius: 6px;
  font-size: 12px; color: var(--text-dim); }
.ik-tab.active { background: var(--win-bg); color: var(--text); box-shadow: 0 0 0 1px var(--line); }
.ik-x { width: 14px; height: 14px; border-radius: 3px; display: flex; align-items: center; justify-content: center; color: var(--text-dim); }
.ik-zoom { margin-left: auto; display: flex; align-items: center; gap: 2px; font-size: 12px; color: var(--text-dim); }
.ik-zoom .pct { width: 46px; text-align: center; }
.ik-right { margin-left: 24px; display: flex; align-items: center; gap: 8px; }
.ik-main { flex: 1; min-height: 0; display: flex; }
.ik-rail { width: 38px; flex: none; border-right: 1px solid var(--line); display: flex; flex-direction: column;
  align-items: center; gap: 4px; padding-top: 8px; background: var(--header-bg); }
.ik-tool { width: 22px; height: 22px; border-radius: 5px; display: flex; align-items: center; justify-content: center; color: var(--text); }
.ik-tool.active { background: var(--accent); color: #fff; }
.ik-layers { width: 224px; flex: none; border-right: 1px solid var(--line); display: flex; flex-direction: column; }
.ik-ph { height: 32px; flex: none; display: flex; align-items: center; padding: 0 8px 0 12px; font-size: 11px;
  font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--text-dim); gap: 2px; }
.ik-ph .sp { flex: 1; }
.ik-mini { width: 18px; height: 18px; border-radius: 4px; display: flex; align-items: center; justify-content: center; color: var(--text-dim); }
.ik-layer { height: 26px; display: flex; align-items: center; gap: 6px; padding: 0 6px 0 12px; font-size: 12px; }
.ik-layer.sel { background: var(--accent-soft); }
.ik-layer .nm { flex: 1; overflow: hidden; white-space: nowrap; }
.ik-layer .lt { color: var(--text-dim); display: flex; }
.ik-faint { width: 16px; height: 16px; display: flex; align-items: center; justify-content: center; color: var(--text-faint); border-radius: 3px; }
.ik-canvas { flex: 1; min-width: 0; position: relative; overflow: hidden; background: var(--header-bg);
  background-image: radial-gradient(var(--line-strong) 1px, transparent 1px); background-size: 16px 16px; }
.ik-frame { position: absolute; background: var(--win-bg); border-radius: 4px; box-shadow: 0 1px 4px rgba(0,0,0,.15); }
.ik-frame.sel { outline: 1.5px solid var(--accent); }
.ik-flabel { position: absolute; top: -18px; left: 0; font-size: 11px; color: var(--text-dim); white-space: nowrap; }
.ik-fbar { position: absolute; border-radius: 3px; }
.ik-insp { width: 248px; flex: none; border-left: 1px solid var(--line); display: flex; flex-direction: column; font-size: 12px; }
.ik-sec { padding: 10px 12px; border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 8px; }
.ik-sec h4 { font-size: 11px; font-weight: 700; color: var(--text-dim); text-transform: uppercase; letter-spacing: .04em;
  display: flex; align-items: center; justify-content: space-between; }
.ik-aligns { display: flex; gap: 6px; }
.ik-al { width: 22px; height: 22px; border-radius: 5px; display: flex; align-items: center; justify-content: center; color: var(--text); }
.ik-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.ik-field { height: 24px; border-radius: 5px; background: var(--hover); display: flex; align-items: center; gap: 6px; padding: 0 8px;
  font-variant-numeric: tabular-nums; }
.ik-field b { color: var(--text-dim); font-weight: 500; width: 10px; }
.ik-fill { display: flex; align-items: center; gap: 8px; }
.ik-sw { width: 18px; height: 18px; border-radius: 4px; border: 1px solid var(--line-strong); flex: none; }
.ik-fill .hex { flex: 1; font-family: var(--mono); }
.ik-status { height: 24px; flex: none; border-top: 1px solid var(--line); display: flex; align-items: center; padding: 0 10px;
  font-size: 11px; color: var(--text-dim); gap: 10px; background: var(--header-bg); }
.ik-pop { position: absolute; z-index: 60; width: 212px; background: var(--popover-bg); border-radius: 10px; box-shadow: var(--shadow);
  border: 0.5px solid var(--line-strong); padding: 10px; display: flex; flex-direction: column; gap: 8px; }
.ik-grad { height: 110px; border-radius: 6px; background: linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, var(--pick)); }
.ik-swatches { display: grid; grid-template-columns: repeat(8, 18px); gap: 6px; }
.ik-swatches .ik-sw { border-radius: 4px; }
`;

export const editor: Scene = {
  name: "editor",
  build(ctx: SceneContext): SceneRender {
    const { theme, screen } = ctx;
    const L = ctx.rng.fork("layout");
    const D = ctx.rng.fork("data");
    const P = ctx.rng.fork("targets");

    const dock = L.chance(0.5);
    const win = mainWindow(L, screen, { dock, minW: 1180, minH: 700 });
    const docs = L.sample(DOCS, L.int(3, 5));
    const activeDoc = 0;
    const activeTool = L.int(0, 2);
    const layerIdx = L.sample(LAYER_NAMES.map((_, i) => i), L.int(10, 13));
    const layers = layerIdx.map((i) => ({ name: LAYER_NAMES[i] as string, icon: LAYER_ICONS[i] as IconName }));
    const hidden = new Set(layers.filter(() => D.chance(0.2)).map((l) => l.name));
    const locked = new Set(layers.filter(() => D.chance(0.2)).map((l) => l.name));
    const selLayer = D.int(0, layers.length - 1);
    const sel = layers[selLayer]!.name;
    const fillHex = D.pick(SWATCHES.slice(0, 10));
    const popover = L.chance(0.4);
    const zoom = D.pick([50, 75, 100, 125, 150]);

    // ---------- top bar ----------
    const tabs = docs
      .map(
        (d, i) =>
          `<div class="ik-tab${i === activeDoc ? " active" : ""}" role="tab" ${tgt(`doc:${d}`)}>${esc(d)}` +
          `<button class="ik-x" aria-label="Close ${esc(d)}" ${tgt(`doc-close:${d}`)}>${icon("close", 12, 1.6)}</button></div>`,
      )
      .join("");
    const top =
      `<div class="ik-top">${tabs}<div class="ik-zoom">` +
      `<button class="ik-mini" aria-label="Zoom out" ${tgt("zoom-out")}>${icon("zoomOut", 15)}</button>` +
      `<span class="pct">${zoom}%</span>` +
      `<button class="ik-mini" aria-label="Zoom in" ${tgt("zoom-in")}>${icon("zoomIn", 15)}</button>` +
      `<button class="ik-mini" aria-label="Zoom to fit" ${tgt("zoom-fit")}>${icon("fit", 15)}</button></div>` +
      `<div class="ik-right"><button class="ik-mini" aria-label="Present" ${tgt("present")}>${icon("play", 15)}</button>` +
      `<button class="k-btn primary sm" ${tgt("share")}>Share</button></div></div>`;

    // ---------- rail / layers ----------
    const rail = TOOLS.map(
      ([k, label, ic], i) =>
        `<button class="ik-tool${i === activeTool ? " active" : ""}" aria-label="${label}" ${tgt(`tool:${k}`)}>${icon(ic, 16)}</button>`,
    ).join("");
    const layerRows = layers
      .map((l, i) => {
        const h = hidden.has(l.name);
        const lk = locked.has(l.name);
        return (
          `<div class="ik-layer${i === selLayer ? " sel" : ""}" role="treeitem" ${tgt(`layer:${l.name}`)}>` +
          `<span class="lt">${icon(l.icon, 13)}</span><span class="nm">${esc(l.name)}</span>` +
          `<button class="ik-faint" aria-label="${lk ? "Unlock" : "Lock"} ${esc(l.name)}" ${tgt(`lock:${l.name}`)}>${icon(lk ? "lock" : "unlock", 13)}</button>` +
          `<button class="ik-faint" aria-label="${h ? "Show" : "Hide"} ${esc(l.name)}" ${tgt(`eye:${l.name}`)}>${icon(h ? "eyeOff" : "eye", 13)}</button></div>`
        );
      })
      .join("");
    const layersPanel =
      `<div class="ik-layers"><div class="ik-ph">Layers<span class="sp"></span>` +
      `<button class="ik-mini" aria-label="Search layers" ${tgt("layers-search")}>${icon("search", 13)}</button>` +
      `<button class="ik-mini" aria-label="Add layer" ${tgt("layers-add")}>${icon("plus", 13)}</button></div>${layerRows}</div>`;

    // ---------- canvas ----------
    const frameNames = layers.filter((l) => l.icon === "frame").map((l) => l.name).slice(0, 3);
    const canvasFrames = frameNames
      .map((name, i) => {
        const x = 60 + i * 230 + D.int(0, 30);
        const y = 70 + D.int(0, 80);
        const w = D.int(170, 200);
        const h = D.int(200, 300);
        const bars = Array.from({ length: 4 }, (_, j) => `<div class="ik-fbar" style="left:14px;top:${20 + j * 36}px;width:${D.int(60, w - 30)}px;height:${j === 0 ? 18 : 10}px;background:${j === 0 ? fillHex : "var(--line-strong)"}"></div>`).join("");
        return `<div class="ik-frame${name === sel ? " sel" : ""}" role="group" aria-label="${esc(name)}" ${tgt(`frame:${name}`)} style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><div class="ik-flabel">${esc(name)}</div>${bars}</div>`;
      })
      .join("");

    // ---------- inspector ----------
    const aligns = ALIGN.map(([k, label, ic]) => `<button class="ik-al" aria-label="${label}" ${tgt(`align:${k}`)}>${icon(ic, 15)}</button>`).join("");
    const fields = (["X", "Y", "W", "H"] as const)
      .map((f) => `<div class="ik-field" role="textbox" aria-label="${f}" ${tgt(`field:${f}`)}><b>${f}</b>${D.int(f === "W" || f === "H" ? 40 : 0, 640)}</div>`)
      .join("");
    const insp =
      `<div class="ik-insp"><div class="ik-sec"><h4>Align</h4><div class="ik-aligns">${aligns}</div></div>` +
      `<div class="ik-sec"><h4>Layout</h4><div class="ik-fields">${fields}</div></div>` +
      `<div class="ik-sec"><h4>Fill<button class="ik-mini" aria-label="Add fill" ${tgt("fill-add")}>${icon("plus", 13)}</button></h4>` +
      `<div class="ik-fill"><div class="ik-sw" role="button" aria-label="Fill color" ${tgt("fill-swatch")} style="background:${fillHex}"></div>` +
      `<span class="hex">${fillHex.slice(1).toUpperCase()}</span>` +
      `<button class="ik-mini" aria-label="Toggle fill visibility" ${tgt("fill-eye")}>${icon("eye", 13)}</button></div></div>` +
      `<div class="ik-sec"><h4>Stroke<button class="ik-mini" aria-label="Add stroke" ${tgt("stroke-add")}>${icon("plus", 13)}</button></h4></div>` +
      `<div class="ik-sec"><h4>Export<button class="ik-mini" aria-label="Add export setting" ${tgt("export-add")}>${icon("plus", 13)}</button></h4>` +
      `<button class="k-btn sm" ${tgt("export")}>Export ${esc(sel)}</button></div></div>`;

    let pop = "";
    const popTargets: TargetSpec[] = [];
    if (popover) {
      const sw = SWATCHES.map((c, i) => `<div class="ik-sw" role="button" aria-label="Swatch ${c}" ${tgt(`swatch:${i}`)} style="background:${c}"></div>`).join("");
      pop =
        `<div class="ik-pop" role="dialog" aria-label="Color picker" data-rs-layer="popover" style="right:258px;top:${D.int(150, 230)}px;--pick:${fillHex}">` +
        `<div class="ik-grad"></div><div class="ik-swatches">${sw}</div></div>`;
      for (let i = 0; i < SWATCHES.length; i++) {
        const row = i < 8 ? "top" : "bottom";
        const col = i % 8;
        popTargets.push(T(`swatch:${i}`, "button", `Swatch ${SWATCHES[i]}`, `In the color picker, click the ${ORDINAL[col]} swatch in the ${row} row`, ["overlapping-modal", "relative-spatial"]));
      }
    }

    const status =
      `<div class="ik-status"><span>${layers.length} layers</span><span>1 selected</span><span style="margin-left:auto"></span>` +
      `<button class="ik-mini" aria-label="Notifications" ${tgt("status-bell")}>${icon("bell", 12)}</button>` +
      `<button class="ik-mini" aria-label="Help" ${tgt("status-help")}>${icon("info", 12)}</button></div>`;

    const body =
      `${top}<div class="ik-main"><div class="ik-rail">${rail}</div>${layersPanel}` +
      `<div class="ik-canvas" data-rs-layer="canvas">${canvasFrames}</div>${insp}${pop}</div>${status}`;

    const desktop: DesktopSpec = {
      theme,
      appName: APP,
      menus: ["File", "Edit", "View", "Object", "Text", "Arrange", "Window", "Help"],
      clock: seededClock(L),
      windows: [{ id: "doc", title: `${docs[activeDoc]} — ${APP}`, ...win, active: true, body }],
      dock,
      wallpaperHue: L.int(0, 359),
    };

    const rel: TargetSpec["hints"] = ["relative-spatial"];
    const pool: TargetSpec[] = [
      ...TOOLS.map(([k, label, , ins]) => T(`tool:${k}`, "button", label, ins)),
      ...ALIGN.map(([k, label, , ins]) => T(`align:${k}`, "button", label, ins)),
      ...docs.slice(1).map((d) => T(`doc:${d}`, "tab", d, `Switch to the "${d}" document tab`)),
      ...docs.map((d) => T(`doc-close:${d}`, "button", `Close ${d}`, `Close the "${d}" document tab using its × button`, rel)),
      T("zoom-out", "button", "Zoom out", "Zoom out of the canvas"),
      T("zoom-in", "button", "Zoom in", "Zoom in on the canvas"),
      T("zoom-fit", "button", "Zoom to fit", "Zoom the canvas to fit all frames"),
      T("present", "button", "Present", "Start presenting (play button in the top bar)"),
      T("share", "button", "Share", "Share this design file"),
      T("layers-search", "button", "Search layers", "Search the layers list"),
      T("layers-add", "button", "Add layer", "Add a new layer from the Layers panel header"),
      ...layers.map((l) => T(`layer:${l.name}`, "treeitem", l.name, `Select the "${l.name}" layer in the Layers panel`)),
      ...layers.map((l) => T(`eye:${l.name}`, "button", `${hidden.has(l.name) ? "Show" : "Hide"} ${l.name}`, `${hidden.has(l.name) ? "Show" : "Hide"} the "${l.name}" layer using its eye icon`, rel)),
      ...layers.map((l) => T(`lock:${l.name}`, "button", `${locked.has(l.name) ? "Unlock" : "Lock"} ${l.name}`, `${locked.has(l.name) ? "Unlock" : "Lock"} the "${l.name}" layer`, rel)),
      ...frameNames.map((n) => T(`frame:${n}`, "group", n, `Select the "${n}" frame on the canvas`)),
      ...(["X", "Y", "W", "H"] as const).map((f) =>
        T(`field:${f}`, "textbox", f, `Edit the ${{ X: "X position", Y: "Y position", W: "width (W)", H: "height (H)" }[f]} field in the inspector`),
      ),
      T("fill-add", "button", "Add fill", "Add another fill in the inspector"),
      T("fill-swatch", "button", "Fill color", "Open the color picker by clicking the fill color swatch"),
      T("fill-eye", "button", "Toggle fill visibility", "Toggle the fill's visibility (eye icon in the Fill section)"),
      T("stroke-add", "button", "Add stroke", "Add a stroke to the selected layer"),
      T("export-add", "button", "Add export setting", "Add an export setting"),
      T("export", "button", `Export ${sel}`, `Export the "${sel}" layer`),
      T("status-bell", "button", "Notifications", "Open notifications from the status bar"),
      T("status-help", "button", "Help", "Open help from the info icon in the status bar"),
      ...popTargets,
      ...shellTargets(desktop),
    ];
    // Keep a balanced pool: cap per-layer targets.
    const layerish = pool.filter((t) => /^(eye|lock|layer):/.test(t.id));
    const rest = pool.filter((t) => !/^(eye|lock|layer):/.test(t.id));
    return { appName: APP, html: renderDesktop(desktop, KIT_CSS + CSS), windowCount: 1, targets: [...rest, ...P.sample(layerish, 14)] };
  },
};
