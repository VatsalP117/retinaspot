/**
 * Shared types for RetinaSpot fixture scenes.
 *
 * Coordinates emitted by the capture step are always CSS pixels of the viewport,
 * which equal macOS logical points because the viewport is the whole fake screen.
 * Physical pixels = logical * deviceScaleFactor (handled in the Python packager).
 */

import type { Rng } from "./rng.ts";

export type Theme = "light" | "dark";

/** Fixed macOS screen geometry every fixture renders into (MacBook Air 13" default). */
export const SCREEN = {
  logicalW: 1470,
  logicalH: 956,
  scaleFactor: 2,
} as const;

export interface SceneContext {
  seed: number;
  theme: Theme;
  rng: Rng;
}

/** One grounding task the scene proposes. The capture step verifies it before it is kept. */
export interface TaskSpec {
  /** Value of the `data-rs-target` attribute on the target element. Unique within the scene. */
  target: string;
  instruction: string;
  /** Accessibility-style role, e.g. "button", "columnheader", "gridcell", "tab". */
  role: string;
  /** Accessible label of the target, or null for an unlabeled control. */
  label: string | null;
  /** Hints only the scene author can know; visual tags (icon-only, micro-target...) are measured. */
  relativeSpatial?: boolean;
  denseGrid?: boolean;
}

export interface SceneSpec {
  /** Neutral fictional app name shown in the menu bar and the sample's app_name. */
  appName: string;
  /** Full-screen HTML body content (desktop shell included). */
  bodyHtml: string;
  css: string;
  tasks: TaskSpec[];
  windowCount: number;
  /** True when a modal, popover or menu is open over other UI. */
  overlay: boolean;
}

export interface Scene {
  id: string;
  build(ctx: SceneContext): SceneSpec;
}

/** Logical box [x1, y1, x2, y2] in CSS px == macOS points. */
export type Box = [number, number, number, number];

export interface CapturedTarget {
  target: string;
  instruction: string;
  role: string;
  label: string | null;
  bbox_logical: Box;
  /** Fraction (0..1) of a 5x5 grid of probe points inside the box that hit the target. */
  visible_fraction: number;
  /** True when the target renders no visible text (icon or glyph-free control). */
  icon_only: boolean;
  /** WCAG contrast ratio between the target's foreground and its effective background. */
  contrast_ratio: number;
  relative_spatial: boolean;
  dense_grid: boolean;
}

export interface RejectedTarget {
  target: string;
  reason: string;
}

/** The `scene.json` written next to each screenshot; input to the Python packager. */
export interface SceneCapture {
  format: "retinaspot-fixture-capture/1";
  scene: string;
  app_name: string;
  seed: number;
  theme: Theme;
  screen: {
    logical_w: number;
    logical_h: number;
    physical_w: number;
    physical_h: number;
    scale_factor: number;
  };
  window_count: number;
  overlay: boolean;
  image: string;
  targets: CapturedTarget[];
  rejected: RejectedTarget[];
}
