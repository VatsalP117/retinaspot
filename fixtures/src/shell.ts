/**
 * Fake macOS desktop shell: notched menu bar, wallpaper, optional Dock, and window
 * chrome with traffic lights. Every scene renders inside this shell so web
 * fixtures share screen geometry (menu bar offset, notch, Dock) with native captures.
 */
import { icon, type IconName } from "./icons.ts";
import type { Rng } from "./rng.ts";
import { SCREEN, type TargetSpec, type Theme } from "./types.ts";

export const MENU_BAR_H = 37; // notched MacBook menu bar height in points
export const NOTCH_W = 186;
export const TITLE_BAR_H = 28;
export const DOCK_H = 66;

export interface WindowSpec {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Frontmost (key) window: colored traffic lights. */
  active: boolean;
  body: string;
}

export interface DesktopSpec {
  theme: Theme;
  appName: string;
  menus: string[];
  clock: string;
  /** Back-to-front order; the last window is on top. */
  windows: WindowSpec[];
  dock: boolean;
  wallpaperHue: number;
}

export const DOCK_APPS: { id: string; name: string; icon: IconName; color: string }[] = [
  { id: "files", name: "Files", icon: "folder", color: "#3b82f6" },
  { id: "browser", name: "Browser", icon: "globe", color: "#0ea5e9" },
  { id: "mail", name: "Mail", icon: "mail", color: "#2563eb" },
  { id: "calendar", name: "Calendar", icon: "calendar", color: "#ef4444" },
  { id: "notes", name: "Notes", icon: "note", color: "#eab308" },
  { id: "music", name: "Music", icon: "music", color: "#ec4899" },
  { id: "photos", name: "Photos", icon: "photo", color: "#f97316" },
  { id: "terminal", name: "Terminal", icon: "terminal", color: "#334155" },
  { id: "settings", name: "Settings", icon: "gear", color: "#64748b" },
];

export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** `data-rs-target` attribute for a candidate target id. */
export function tgt(id: string): string {
  return `data-rs-target="${esc(id)}"`;
}

const BASE_CSS = `
:root {
  --font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "Inter",
    "Liberation Sans", Arial, sans-serif;
  --mono: "SF Mono", Menlo, "DejaVu Sans Mono", monospace;
}
:root[data-theme="light"] {
  --menubar-bg: rgba(236, 236, 240, 0.82); --menubar-fg: #1d1d1f;
  --win-bg: #ffffff; --win-border: rgba(0, 0, 0, 0.22); --titlebar: #ececec;
  --titlebar-inactive: #f6f6f6; --text: #1d1d1f; --text-dim: #6e6e73; --text-faint: #a1a1a6;
  --line: #e1e1e3; --line-strong: #c9c9cc; --header-bg: #f5f5f7; --hover: rgba(0, 0, 0, 0.06);
  --accent: #0a74e6; --accent-soft: rgba(10, 116, 230, 0.14); --control-bg: #ffffff;
  --popover-bg: #fafafc; --shadow: 0 12px 40px rgba(0, 0, 0, 0.28);
  --dock-bg: rgba(246, 246, 248, 0.55); --traffic-inactive: #d0d0d3;
}
:root[data-theme="dark"] {
  --menubar-bg: rgba(28, 28, 30, 0.78); --menubar-fg: #e8e8ed;
  --win-bg: #1e1e1f; --win-border: rgba(255, 255, 255, 0.14); --titlebar: #2a2a2c;
  --titlebar-inactive: #232325; --text: #e5e5ea; --text-dim: #98989f; --text-faint: #5f5f66;
  --line: #2f2f32; --line-strong: #3d3d41; --header-bg: #262628; --hover: rgba(255, 255, 255, 0.07);
  --accent: #3b93ff; --accent-soft: rgba(59, 147, 255, 0.22); --control-bg: #2c2c2e;
  --popover-bg: #2c2c2e; --shadow: 0 12px 40px rgba(0, 0, 0, 0.6);
  --dock-bg: rgba(40, 40, 44, 0.5); --traffic-inactive: #4a4a4e;
}
*, *::before, *::after {
  box-sizing: border-box; margin: 0; padding: 0;
  animation: none !important; transition: none !important; caret-color: transparent;
}
html, body {
  width: ${SCREEN.w}px; height: ${SCREEN.h}px; overflow: hidden;
  font-family: var(--font); font-size: 13px; color: var(--text);
  -webkit-font-smoothing: antialiased; user-select: none;
}
button { font: inherit; color: inherit; background: none; border: none; cursor: default; }
input { font: inherit; color: inherit; }
.desktop { position: absolute; inset: 0; }
.menubar {
  position: absolute; left: 0; top: 0; right: 0; height: ${MENU_BAR_H}px; z-index: 1000;
  display: flex; align-items: center; padding: 0 10px; background: var(--menubar-bg);
  color: var(--menubar-fg); font-size: 13px; backdrop-filter: blur(20px);
}
.menubar .mb-item { height: 24px; padding: 0 9px; display: flex; align-items: center; border-radius: 5px; }
.menubar .mb-app { font-weight: 700; }
.menubar .mb-right { margin-left: auto; display: flex; align-items: center; gap: 2px; }
.menubar .mb-icon { width: 30px; justify-content: center; padding: 0; }
.notch {
  position: absolute; top: 0; left: ${(SCREEN.w - NOTCH_W) / 2}px; width: ${NOTCH_W}px; height: 32px;
  background: #000; border-radius: 0 0 12px 12px; z-index: 1001;
}
.window {
  position: absolute; display: flex; flex-direction: column; overflow: hidden;
  background: var(--win-bg); border-radius: 10px; border: 0.5px solid var(--win-border);
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.35), 0 0 0 0.5px rgba(0, 0, 0, 0.3);
}
.window.inactive { box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22); }
.titlebar {
  height: ${TITLE_BAR_H}px; flex: none; display: flex; align-items: center; position: relative;
  background: var(--titlebar); border-bottom: 1px solid var(--line);
}
.window.inactive .titlebar { background: var(--titlebar-inactive); }
.traffic { display: flex; gap: 8px; padding-left: 10px; z-index: 1; }
.traffic button { width: 12px; height: 12px; border-radius: 50%; border: 0.5px solid rgba(0,0,0,0.18); }
.traffic .tl-close { background: #ff5f57; } .traffic .tl-min { background: #febc2e; }
.traffic .tl-zoom { background: #28c840; }
.window.inactive .traffic button { background: var(--traffic-inactive); }
.title {
  position: absolute; left: 0; right: 0; text-align: center; font-size: 13px; font-weight: 600;
  color: var(--text); pointer-events: none;
}
.window.inactive .title { color: var(--text-dim); }
.wbody { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
.dock {
  position: absolute; bottom: 4px; left: 50%; transform: translateX(-50%); height: ${DOCK_H - 8}px;
  display: flex; align-items: center; gap: 6px; padding: 0 8px; border-radius: 18px; z-index: 900;
  background: var(--dock-bg); border: 0.5px solid rgba(255,255,255,0.25); backdrop-filter: blur(24px);
}
.dock .dock-app {
  width: 46px; height: 46px; border-radius: 11px; display: flex; align-items: center;
  justify-content: center; color: #fff; box-shadow: inset 0 0 0 0.5px rgba(0,0,0,0.2);
}
.dock .dock-sep { width: 1px; height: 40px; background: rgba(127,127,127,0.45); margin: 0 3px; }
.dock .dock-trash { background: rgba(200, 200, 210, 0.55); color: #333; }
`;

function wallpaper(theme: Theme, hue: number): string {
  return theme === "dark"
    ? `linear-gradient(160deg, hsl(${hue} 45% 22%), hsl(${(hue + 50) % 360} 40% 12%))`
    : `linear-gradient(160deg, hsl(${hue} 60% 78%), hsl(${(hue + 50) % 360} 55% 62%))`;
}

function renderMenuBar(spec: DesktopSpec): string {
  const left = [
    `<div class="mb-item mb-icon" role="menuitem" aria-label="System menu" ${tgt("menubar:system")}>${icon("system", 15)}</div>`,
    `<div class="mb-item mb-app" role="menuitem" ${tgt(`menubar:${spec.appName}`)}>${esc(spec.appName)}</div>`,
    ...spec.menus.map(
      (m) => `<div class="mb-item" role="menuitem" ${tgt(`menubar:${m}`)}>${esc(m)}</div>`,
    ),
  ].join("");
  const status: [string, string, IconName][] = [
    ["menubar:wifi", "Wi-Fi", "wifi"],
    ["menubar:battery", "Battery", "battery"],
    ["menubar:search", "Search", "search"],
    ["menubar:control-center", "Control Center", "toggles"],
  ];
  const right = status
    .map(
      ([id, label, ic]) =>
        `<div class="mb-item mb-icon" role="menuitem" aria-label="${label}" ${tgt(id)}>${icon(ic, 16)}</div>`,
    )
    .join("");
  return (
    `<div class="menubar" data-rs-layer="menubar">${left}` +
    `<div class="mb-right">${right}<div class="mb-item" role="menuitem" ${tgt("menubar:clock")}>${esc(spec.clock)}</div></div></div>` +
    `<div class="notch" data-rs-layer="notch"></div>`
  );
}

function renderWindow(w: WindowSpec, z: number): string {
  const lights = (["close", "min", "zoom"] as const)
    .map((k) => {
      const label = { close: "Close", min: "Minimize", zoom: "Zoom" }[k];
      return `<button class="tl-${k}" aria-label="${label}" ${tgt(`win:${w.id}:${k}`)}></button>`;
    })
    .join("");
  return (
    `<div class="window${w.active ? "" : " inactive"}" data-rs-layer="window:${esc(w.id)}" ` +
    `style="left:${w.x}px;top:${w.y}px;width:${w.w}px;height:${w.h}px;z-index:${10 + z}">` +
    `<div class="titlebar"><div class="traffic">${lights}</div>` +
    `<div class="title">${esc(w.title)}</div></div>` +
    `<div class="wbody">${w.body}</div></div>`
  );
}

function renderDock(): string {
  const apps = DOCK_APPS.map(
    (a) =>
      `<div class="dock-app" role="button" aria-label="${a.name}" ${tgt(`dock:${a.id}`)} ` +
      `style="background:${a.color}">${icon(a.icon, 26, 1.5)}</div>`,
  ).join("");
  return (
    `<div class="dock" data-rs-layer="dock">${apps}<div class="dock-sep"></div>` +
    `<div class="dock-app dock-trash" role="button" aria-label="Trash" ${tgt("dock:trash")}>${icon("trash", 26, 1.5)}</div></div>`
  );
}

export function renderDesktop(spec: DesktopSpec, sceneCss: string): string {
  const windows = spec.windows.map((w, i) => renderWindow(w, i)).join("");
  return (
    `<!DOCTYPE html><html data-theme="${spec.theme}"><head><meta charset="utf-8">` +
    `<style>${BASE_CSS}${sceneCss}</style></head><body>` +
    `<div class="desktop" style="background:${wallpaper(spec.theme, spec.wallpaperHue)}">` +
    `${renderMenuBar(spec)}${windows}${spec.dock ? renderDock() : ""}</div></body></html>`
  );
}

/** Seeded clock string like "Tue 9:41 AM". */
export function seededClock(rng: Rng): string {
  const day = rng.pick(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  const h = rng.int(1, 12);
  const m = rng.int(0, 59).toString().padStart(2, "0");
  return `${day} ${h}:${m} ${rng.pick(["AM", "PM"])}`;
}

/** Candidate targets contributed by the shell itself (menu bar, Dock, window chrome). */
export function shellTargets(spec: DesktopSpec): TargetSpec[] {
  const out: TargetSpec[] = [
    {
      id: `menubar:${spec.appName}`,
      role: "menuitem",
      label: spec.appName,
      instruction: `Open the ${spec.appName} application menu in the menu bar`,
      hints: [],
    },
    ...spec.menus.map<TargetSpec>((m) => ({
      id: `menubar:${m}`,
      role: "menuitem",
      label: m,
      instruction: `Open the ${m} menu in the menu bar`,
      hints: [],
    })),
    { id: "menubar:wifi", role: "menuitem", label: "Wi-Fi", instruction: "Open the Wi-Fi menu in the menu bar", hints: [] },
    { id: "menubar:battery", role: "menuitem", label: "Battery", instruction: "Click the battery status icon in the menu bar", hints: [] },
    { id: "menubar:search", role: "menuitem", label: "Search", instruction: "Click the search icon in the menu bar", hints: [] },
    { id: "menubar:control-center", role: "menuitem", label: "Control Center", instruction: "Open Control Center from the menu bar", hints: [] },
    { id: "menubar:clock", role: "menuitem", label: spec.clock, instruction: "Click the date and time in the menu bar", hints: [] },
  ];
  if (spec.dock) {
    out.push(
      { id: "dock:trash", role: "button", label: "Trash", instruction: "Open the Trash in the Dock", hints: [] },
      { id: "dock:settings", role: "button", label: "Settings", instruction: "Click the gear-shaped Settings icon in the Dock", hints: [] },
      { id: "dock:mail", role: "button", label: "Mail", instruction: "Click the envelope-shaped Mail icon in the Dock", hints: [] },
    );
  }
  const front = spec.windows[spec.windows.length - 1];
  for (const w of spec.windows) {
    const isFront = w === front;
    const which = isFront ? `the ${w.title} window` : `the background ${w.title} window`;
    const hints: TargetSpec["hints"] = isFront ? [] : ["relative-spatial"];
    out.push(
      { id: `win:${w.id}:close`, role: "button", label: "Close", instruction: `Close ${which}`, hints },
      { id: `win:${w.id}:min`, role: "button", label: "Minimize", instruction: `Minimize ${which}`, hints },
      { id: `win:${w.id}:zoom`, role: "button", label: "Zoom", instruction: `Click the green full-screen button of ${which}`, hints },
    );
  }
  return out;
}
