/**
 * Minimal hand-drawn 16×16 stroke icons. Paths only (no <text>), so icon-only
 * controls have no DOM text and the `icon-only` tag stays machine-verifiable.
 */
const PATHS = {
  undo: "M4 6h6a3 3 0 0 1 0 6H7M6 3.5 3.5 6 6 8.5",
  redo: "M12 6H6a3 3 0 0 0 0 6h3M10 3.5 12.5 6 10 8.5",
  bold: "M5 3h3.5a2.5 2.5 0 0 1 0 5H5zM5 8h4a2.5 2.5 0 0 1 0 5H5z",
  italic: "M10.5 3h-4M9.5 13h-4M8.8 3l-1.6 10",
  underline: "M5 3v5a3 3 0 0 0 6 0V3M4 13.5h8",
  strike:
    "M3 8h10M11 4.5C10.5 3.5 9.4 3 8 3 6.3 3 5 3.9 5 5.2M11 10.4c0 1.3-1.3 2.6-3 2.6-1.5 0-2.7-.6-3.2-1.6",
  textColor: "M4.5 11 8 2.5l3.5 8.5M5.7 8h4.6M3 14h10",
  fillColor: "M3.5 8 8 3.5 12.5 8 8 12.5zM3.5 8h9M13.5 10.5s1 1.2 1 1.8a1 1 0 0 1-2 0c0-.6 1-1.8 1-1.8",
  alignLeft: "M3 4h10M3 7h6M3 10h10M3 13h6",
  alignCenter: "M3 4h10M5 7h6M3 10h10M5 13h6",
  alignRight: "M3 4h10M7 7h6M3 10h10M7 13h6",
  borders: "M3 3h10v10H3zM8 3v10M3 8h10",
  merge: "M3 4v8M13 4v8M5.5 8h5M9 6l2 2-2 2M7 6 5 8l2 2",
  sortAsc: "M5 3v10M3 5l2-2 2 2M9 4h4M9 8h3M9 12h2",
  sortDesc: "M5 3v10M3 11l2 2 2-2M9 4h2M9 8h3M9 12h4",
  filter: "M2.5 3.5h11l-4.2 5v4.5l-2.6-1.3V8.5z",
  chart: "M3 13h10M5 11V8M8 11V4.5M11 11V6.5",
  comment: "M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z",
  sigma: "M12 3.5H4.5L8.5 8l-4 4.5H12",
  chevronDown: "M4.5 6.5 8 10l3.5-3.5",
  plus: "M8 3v10M3 8h10",
  list: "M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.5M2.5 8h.5M2.5 12h.5",
  fx: "M5 13.5c1 0 1.5-.6 1.8-2L8.2 4.4C8.5 3 9 2.5 10 2.5M4.8 6.5h4.4M10 8l3.5 5M13.5 8 10 13",
  wifi: "M2 6.2a8.5 8.5 0 0 1 12 0M4.2 8.6a5.3 5.3 0 0 1 7.6 0M6.4 11a2.2 2.2 0 0 1 3.2 0M8 13.2h.01",
  battery: "M1.5 5h11.5v6H1.5zM14.5 7v2M3 6.5h7v3H3z",
  search: "M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM10.6 10.6 14 14",
  toggles: "M2 5h8M12 5h2M10 3.5v3M2 11h2M6 11h8M6 9.5v3",
  system: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM8 5.5v5M5.5 8h5",
  close: "M5 5l6 6M11 5l-6 6",
  checkbox: "M3.5 8.2 6.5 11l6-6.5",
  trash: "M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9",
  gear:
    "M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4",
  mail: "M2 4h12v8H2zM2 4l6 4.5L14 4",
  folder: "M2 4.5h4.5l1.5 1.5h6v6.5H2z",
  calendar: "M2.5 3.5h11v10h-11zM2.5 6.5h11M5.5 2v3M10.5 2v3",
  note: "M3.5 2.5h9v11h-9zM5.5 5.5h5M5.5 8h5M5.5 10.5h3",
  terminal: "M2.5 3h11v10h-11zM5 6.5l2 1.5-2 1.5M8.5 10h3",
  globe: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM2 8h12M8 2c2 2.2 2 9.8 0 12M8 2c-2 2.2-2 9.8 0 12",
  music: "M6 12V4l7-1.5v8M6 12a1.8 1.8 0 1 1-1.8-1.8A1.8 1.8 0 0 1 6 12zM13 10.5a1.8 1.8 0 1 1-1.8-1.8 1.8 1.8 0 0 1 1.8 1.8",
  photo: "M2 3.5h12v9H2zM2 10.5l3.5-3.5 3 3 2-2 3.5 3.5M10.5 6.5h.01",
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, size = 16, strokeWidth = 1.4): string {
  return (
    `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" ` +
    `stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" ` +
    `stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`
  );
}
