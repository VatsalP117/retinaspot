import type { ModelSummary } from "./types";

/**
 * Categorical slots from the dataviz reference palette. The bundle stores the dark
 * step (fixed slot order, assigned by build-atlas-data); the light step is looked up
 * here. Color follows the model, never its rank: filtering never repaints.
 */
const DARK_TO_LIGHT: Record<string, string> = {
  "#338ced": "#257de0",
  "#e76624": "#f47230",
  "#00a888": "#00b894",
  "#d28e05": "#f2a600",
  "#e24d8b": "#ee7fac",
  "#0aac23": "#008a17",
  "#9887ef": "#6a4ce2",
  "#eb6263": "#ec4647",
};

export type ThemeName = "dark" | "light";

export function modelColor(m: Pick<ModelSummary, "color">, theme: ThemeName): string {
  const dark = m.color.toLowerCase();
  return theme === "dark" ? dark : (DARK_TO_LIGHT[dark] ?? dark);
}
