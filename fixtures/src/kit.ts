/** Shared helpers for scene authors: names, window layout, common control CSS. */
import type { Rng } from "./rng.ts";
import { DOCK_H, MENU_BAR_H } from "./shell.ts";
import type { TagHint, TargetSpec } from "./types.ts";

export const FIRST = ["Ava", "Ben", "Chloe", "Dev", "Elena", "Femi", "Gus", "Hana", "Ivan", "Jade", "Kai", "Lena", "Milo", "Nora", "Omar", "Priya", "Quinn", "Rosa", "Sam", "Tara", "Uma", "Victor", "Wren", "Yusuf", "Zoe"];
export const LAST = ["Abara", "Brandt", "Castillo", "Dorsey", "Eklund", "Fischer", "Gallo", "Haddad", "Ito", "Jensen", "Kowal", "Lindqvist", "Moreau", "Nakamura", "Okafor", "Park", "Quint", "Rinaldi", "Sato", "Torres", "Ueda", "Varga", "Whitlow", "Yilmaz", "Zeller"];

/** `k` distinct "First Last" names. */
export function people(rng: Rng, k: number): string[] {
  const firsts = rng.sample(FIRST, k);
  const lasts = rng.sample(LAST, k);
  return firsts.map((f, i) => `${f} ${lasts[i]}`);
}

export function T(id: string, role: string, label: string | null, instruction: string, hints: TagHint[] = []): TargetSpec {
  return { id, role, label, instruction, hints };
}

export const ORDINAL = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];

/** Main window geometry below the menu bar and above the Dock (if shown). */
export function mainWindow(
  rng: Rng,
  screen: { w: number; h: number },
  opts: { dock: boolean; minW: number; minH: number; leftReserve?: number },
): { x: number; y: number; w: number; h: number } {
  const bottom = screen.h - (opts.dock ? DOCK_H + 6 : 6);
  const x = (opts.leftReserve ?? 0) + rng.int(6, 80);
  const y = MENU_BAR_H + rng.int(6, 36);
  const w = Math.max(opts.minW, screen.w - x - rng.int(6, 90));
  const h = Math.max(opts.minH, bottom - y - rng.int(0, 50));
  return { x, y, w: Math.min(w, screen.w - x - 4), h: Math.min(h, bottom - y) };
}

/** Common control styles (buttons, inputs, toggles, checkboxes, radios). Prefix: k- */
export const KIT_CSS = `
.k-btn { height: 28px; padding: 0 14px; border-radius: 6px; border: 1px solid var(--line-strong);
  background: var(--control-bg); display: inline-flex; align-items: center; justify-content: center;
  gap: 6px; font-size: 13px; font-weight: 500; color: var(--text); white-space: nowrap; }
.k-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.k-btn.danger { color: #e5484d; }
.k-btn.sm { height: 24px; padding: 0 10px; font-size: 12px; }
.k-icon { width: 24px; height: 24px; border-radius: 5px; display: inline-flex; align-items: center;
  justify-content: center; color: var(--text-dim); flex: none; }
.k-input { height: 30px; border: 1px solid var(--line-strong); border-radius: 6px; padding: 0 10px;
  background: var(--control-bg); display: flex; align-items: center; font-size: 13px; color: var(--text); }
.k-input.placeholder { color: var(--text-faint); }
.k-toggle { width: 32px; height: 18px; border-radius: 9px; background: var(--line-strong); position: relative; flex: none; }
.k-toggle::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px;
  border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
.k-toggle.on { background: var(--accent); }
.k-toggle.on::after { left: 16px; }
.k-check { width: 16px; height: 16px; border-radius: 4px; border: 1px solid var(--line-strong);
  background: var(--control-bg); display: inline-flex; align-items: center; justify-content: center; flex: none; color: #fff; }
.k-check.on { background: var(--accent); border-color: var(--accent); }
.k-radio { width: 16px; height: 16px; border-radius: 50%; border: 1px solid var(--line-strong);
  background: var(--control-bg); flex: none; position: relative; }
.k-radio.on { border: 5px solid var(--accent); }
.k-avatar { border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  color: #fff; font-weight: 600; flex: none; }
.k-badge { min-width: 18px; height: 16px; padding: 0 5px; border-radius: 8px; background: #e5484d; color: #fff;
  font-size: 10px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; }
.k-backdrop { position: absolute; inset: 0; background: rgba(0,0,0,.38); z-index: 80; }
.k-modal { position: absolute; z-index: 90; background: var(--win-bg); border-radius: 12px; box-shadow: var(--shadow);
  border: 0.5px solid var(--line-strong); padding: 20px; display: flex; flex-direction: column; gap: 12px; }
`;

export const AVATAR_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"];

export function initials(name: string): string {
  return name.split(" ").map((p) => p[0]).join("").slice(0, 2);
}
