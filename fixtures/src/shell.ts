/**
 * Fake macOS desktop: wallpaper, notched menu bar, and windows with traffic-light
 * title bars. Every scene renders inside this shell so web and native samples share
 * screen geometry (1470x956 pt, menu bar 37 pt, notch centred).
 */

import { battery, icon } from "./icons.ts";
import type { Rng } from "./rng.ts";
import { SCREEN, type Theme } from "./types.ts";

export const MENU_BAR_H = 37;
export const TITLE_BAR_H = 28;
const NOTCH_W = 186;

export interface WindowSpec {
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Window body HTML, rendered under the title bar (or under a unified toolbar). */
  content: string;
  active: boolean;
  /** Optional unified toolbar HTML drawn in the title bar row (taller title bar). */
  toolbar?: string;
  toolbarH?: number;
  /** Prefix for data-rs-target ids of the window controls (close/minimise/zoom). */
  targetPrefix?: string;
}

export interface DesktopSpec {
  theme: Theme;
  appName: string;
  menus: readonly string[];
  /** Back-to-front order; the last window is frontmost. */
  windows: readonly WindowSpec[];
  /** Extra absolutely-positioned HTML on top of everything (menus, popovers, modals). */
  overlay?: string;
  rng: Rng;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

function clock(rng: Rng): string {
  const day = rng.pick(DAYS);
  const date = rng.int(1, 28);
  const month = rng.pick(MONTHS);
  const h = rng.int(8, 18);
  const m = rng.int(0, 59);
  return `${day} ${date} ${month}&nbsp;&nbsp;${h}:${String(m).padStart(2, "0")}`;
}

function wallpaper(theme: Theme, rng: Rng): string {
  const hue = rng.int(190, 280);
  const hue2 = (hue + rng.int(30, 70)) % 360;
  return theme === "dark"
    ? `linear-gradient(160deg, hsl(${hue} 45% 22%), hsl(${hue2} 40% 12%))`
    : `linear-gradient(160deg, hsl(${hue} 60% 78%), hsl(${hue2} 55% 62%))`;
}

export const BASE_CSS = `
:root { color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; }
:root {
  --font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "Inter", "Segoe UI", Arial, sans-serif;
  --mono: "SF Mono", Menlo, "DejaVu Sans Mono", monospace;
  --win-bg: #ffffff; --win-bg-2: #f5f5f7; --win-bg-3: #ececee; --fg: #1d1d1f; --fg-2: #6e6e73; --fg-3: #9a9aa0;
  --line: #d9d9de; --line-2: #e8e8ec; --accent: #0a64d8; --accent-soft: rgba(10,100,216,.14);
  --titlebar: #ececec; --menubar: rgba(246,246,248,.72); --menubar-fg: #111; --hover: rgba(0,0,0,.06);
  --shadow: 0 22px 60px rgba(0,0,0,.28), 0 0 0 .5px rgba(0,0,0,.25);
}
:root[data-theme="dark"] {
  --win-bg: #1e1e20; --win-bg-2: #262629; --win-bg-3: #2e2e32; --fg: #e8e8ea; --fg-2: #9b9ba1; --fg-3: #6c6c72;
  --line: #3a3a3e; --line-2: #2f2f33; --accent: #3d8bfd; --accent-soft: rgba(61,139,253,.22);
  --titlebar: #2a2a2d; --menubar: rgba(30,30,32,.62); --menubar-fg: #f2f2f4; --hover: rgba(255,255,255,.07);
  --shadow: 0 22px 60px rgba(0,0,0,.6), 0 0 0 .5px rgba(255,255,255,.12);
}
*, *::before, *::after { box-sizing: border-box; animation: none !important; transition: none !important; }
html, body { margin: 0; padding: 0; width: ${SCREEN.logicalW}px; height: ${SCREEN.logicalH}px; overflow: hidden; }
body { font: 13px/1.3 var(--font); color: var(--fg); -webkit-font-smoothing: antialiased; position: relative; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: default; }
.ic { display: block; flex: none; }
#desktop { position: absolute; inset: 0; }
#menubar { position: absolute; left: 0; top: 0; width: 100%; height: ${MENU_BAR_H}px; display: flex; align-items: center;
  background: var(--menubar); color: var(--menubar-fg); font-size: 13.5px; padding: 0 10px; z-index: 1000;
  backdrop-filter: blur(20px); }
#menubar .mi { height: 24px; padding: 0 9px; display: flex; align-items: center; border-radius: 5px; white-space: nowrap; }
#menubar .app { font-weight: 700; }
#menubar .right { margin-left: auto; display: flex; align-items: center; gap: 2px; }
#notch { position: absolute; top: 0; left: ${(SCREEN.logicalW - NOTCH_W) / 2}px; width: ${NOTCH_W}px; height: 32px;
  background: #000; border-radius: 0 0 11px 11px; z-index: 1001; }
.win { position: absolute; border-radius: 10px; overflow: hidden; background: var(--win-bg); box-shadow: var(--shadow);
  display: flex; flex-direction: column; }
.win.inactive { filter: saturate(.85); }
.titlebar { flex: none; display: flex; align-items: center; background: var(--titlebar); border-bottom: 1px solid var(--line);
  padding: 0 12px; gap: 10px; position: relative; }
.titlebar .title { position: absolute; left: 0; right: 0; text-align: center; font-weight: 600; font-size: 13px;
  color: var(--fg-2); pointer-events: none; }
.lights { display: flex; gap: 8px; flex: none; z-index: 1; }
.light { width: 12px; height: 12px; border-radius: 50%; }
.light.close { background: #ff5f57; box-shadow: inset 0 0 0 .5px rgba(0,0,0,.2); }
.light.min { background: #febc2e; box-shadow: inset 0 0 0 .5px rgba(0,0,0,.2); }
.light.zoom { background: #28c840; box-shadow: inset 0 0 0 .5px rgba(0,0,0,.2); }
.win.inactive .light { background: var(--line); box-shadow: none; }
.winbody { flex: 1; min-height: 0; position: relative; overflow: hidden; }
`;

function windowHtml(w: WindowSpec, z: number): string {
  const p = w.targetPrefix ?? "win";
  const tbH = w.toolbar !== undefined ? (w.toolbarH ?? 52) : TITLE_BAR_H;
  // Background windows expose targets only when given an explicit prefix (keeps ids unique).
  const tgt = (name: string) => (w.active || w.targetPrefix ? ` data-rs-target="${p}-${name}"` : "");
  return `
<div class="win${w.active ? "" : " inactive"}" style="left:${w.x}px;top:${w.y}px;width:${w.w}px;height:${w.h}px;z-index:${z}">
  <div class="titlebar" style="height:${tbH}px">
    <div class="lights">
      <button class="light close" aria-label="Close"${tgt("close")}></button>
      <button class="light min" aria-label="Minimize"${tgt("minimize")}></button>
      <button class="light zoom" aria-label="Zoom"${tgt("zoom")}></button>
    </div>
    ${w.toolbar ?? `<div class="title">${w.title}</div>`}
  </div>
  <div class="winbody">${w.content}</div>
</div>`;
}

export function desktop(spec: DesktopSpec): string {
  const { rng } = spec;
  const menus = spec.menus
    .map((m, i) => `<div class="mi" data-rs-target="menu-${i}">${m}</div>`)
    .join("");
  const status =
    `<div class="mi" data-rs-target="status-battery" aria-label="Battery">${battery(rng.int(35, 95))}</div>` +
    `<div class="mi" data-rs-target="status-wifi" aria-label="Wi-Fi">${icon("wifi", 16)}</div>` +
    `<div class="mi" data-rs-target="status-search" aria-label="Spotlight">${icon("search", 15)}</div>` +
    `<div class="mi" data-rs-target="status-control" aria-label="Control Center">${icon("controlCenter", 16)}</div>` +
    `<div class="mi" data-rs-target="status-clock">${clock(rng)}</div>`;
  const bg = wallpaper(spec.theme, rng);
  const windows = spec.windows.map((w, i) => windowHtml(w, 10 + i)).join("");
  return `
<div id="desktop" style="background:${bg}">
  <div id="menubar">
    <div class="mi" data-rs-target="menu-logo" aria-label="System menu">${icon("logo", 15)}</div>
    <div class="mi app" data-rs-target="menu-app">${spec.appName}</div>
    ${menus}
    <div class="right">${status}</div>
  </div>
  <div id="notch"></div>
  ${windows}
  ${spec.overlay ?? ""}
</div>`;
}
