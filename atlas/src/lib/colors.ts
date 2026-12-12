// Categorical palette (validated light + dark steps of the same eight hues, fixed order).
// Models carry their light-mode slot hex in the bundle; the dark step is looked up here.
export const PALETTE: ReadonlyArray<{ light: string; dark: string }> = [
  { light: "#257de0", dark: "#338ced" },
  { light: "#f47230", dark: "#e76624" },
  { light: "#00b894", dark: "#00a888" },
  { light: "#f2a600", dark: "#d28e05" },
  { light: "#ee7fac", dark: "#e24d8b" },
  { light: "#008a17", dark: "#0aac23" },
  { light: "#6a4ce2", dark: "#9887ef" },
  { light: "#ec4647", dark: "#eb6263" },
];

export type Theme = "light" | "dark";

export function seriesColor(hex: string, theme: Theme): string {
  const slot = PALETTE.find((p) => p.light.toLowerCase() === hex.toLowerCase());
  return slot ? slot[theme] : hex;
}
