import type { Rng } from "./rng.ts";

export type Theme = "light" | "dark";

/** Tag hints a scene can assert; geometry/text-derived tags are computed later. */
export type TagHint = "dense-grid" | "relative-spatial" | "overlapping-modal";

export interface TargetSpec {
  /** Value of the element's `data-rs-target` attribute; unique per scene render. */
  id: string;
  /** DOM/ARIA role of the clickable element (button, gridcell, tab, menuitem...). */
  role: string;
  /** Accessible name; null for controls that have none. */
  label: string | null;
  /** Natural-language grounding instruction. Must identify exactly one element. */
  instruction: string;
  hints: TagHint[];
}

export interface SceneContext {
  seed: number;
  theme: Theme;
  rng: Rng;
  screen: { w: number; h: number };
}

export interface SceneRender {
  appName: string;
  html: string;
  windowCount: number;
  /** Candidate pool; capture.ts verifies every one and samples from the survivors. */
  targets: TargetSpec[];
}

export interface Scene {
  name: string;
  build(ctx: SceneContext): SceneRender;
}

/** Fixed logical screen: 13" M-series MacBook Air default (notched), SPEC §4.3. */
export const SCREEN = { w: 1470, h: 956 } as const;
