/**
 * Inline SVG icon set (no network, no fonts) drawn on a 16x16 grid with currentColor,
 * so icon colour follows the theme and the pixels are identical on every run.
 */

const P: Record<string, string> = {
  undo: '<path d="M5 3 2 6l3 3"/><path d="M2 6h7a4 4 0 0 1 0 8H6"/>',
  redo: '<path d="m11 3 3 3-3 3"/><path d="M14 6H7a4 4 0 0 0 0 8h3"/>',
  print: '<path d="M4 6V2h8v4"/><rect x="2" y="6" width="12" height="6" rx="1"/><path d="M4 10h8v4H4z"/>',
  paintFormat: '<rect x="2" y="2" width="10" height="4" rx="1"/><path d="M12 4h2v4H8v2"/><path d="M7 10h2v4H7z"/>',
  zoom: '<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3.5 3.5"/>',
  bold: '<path d="M4 2.5h4.5a3 3 0 0 1 0 6H4zM4 8.5h5.5a3 3 0 0 1 0 6H4z" stroke-width="1.8"/>',
  italic: '<path d="M7 2.5h6M3 13.5h6M10 2.5l-4 11"/>',
  strike: '<path d="M2 8h12"/><path d="M11 4.5C10.5 3.3 9.4 2.5 8 2.5 6.1 2.5 5 3.5 5 5c0 1 .6 1.9 2 2.4M5 11.3c.5 1.3 1.6 2.2 3.1 2.2 1.9 0 3-1 3-2.5"/>',
  underline: '<path d="M4 2v5a4 4 0 0 0 8 0V2"/><path d="M3 14.5h10"/>',
  textColor: '<path d="m4 11 4-9 4 9M5.5 8h5"/><path d="M2 14h12" stroke-width="2.4"/>',
  fill: '<path d="m3 8 5-5 5 5-5 5z"/><path d="M13.5 10.5c.8 1.2 1.2 2 1.2 2.6a1.2 1.2 0 0 1-2.4 0c0-.6.4-1.4 1.2-2.6z"/>',
  borders: '<rect x="2" y="2" width="12" height="12"/><path d="M8 2v12M2 8h12" stroke-dasharray="1.5 1.5"/>',
  merge: '<rect x="2" y="3" width="12" height="10"/><path d="m5 8 2-2M5 8l2 2M5 8h6M11 8 9 6M11 8l-2 2"/>',
  alignLeft: '<path d="M2 3h12M2 6.5h8M2 10h12M2 13.5h8"/>',
  alignCenter: '<path d="M2 3h12M4 6.5h8M2 10h12M4 13.5h8"/>',
  alignRight: '<path d="M2 3h12M6 6.5h8M2 10h12M6 13.5h8"/>',
  wrap: '<path d="M2 3h12M2 8h10a2 2 0 0 1 0 4H8"/><path d="m9.5 10-2 2 2 2M2 13h3"/>',
  link: '<path d="M7 9a3 3 0 0 0 4.2 0l2-2a3 3 0 0 0-4.2-4.2l-.7.7"/><path d="M9 7a3 3 0 0 0-4.2 0l-2 2a3 3 0 0 0 4.2 4.2l.7-.7"/>',
  comment: '<path d="M2.5 3h11v8H7l-3 3v-3H2.5z"/>',
  chart: '<path d="M2 14h12M4 12V8M7 12V4M10 12V6M13 12V9"/>',
  filter: '<path d="M2 3h12L9.5 8.5V13l-3 1.5v-6z"/>',
  fx: '<path d="M7.5 2.5C6 2.5 5.5 3.5 5.3 5L4 13.5H3M4 7h4"/><path d="m9 7 4 6M13 7l-4 6"/>',
  sortAsc: '<path d="M4 13V3M2 5l2-2 2 2"/><path d="M9 4h5M9 8h4M9 12h3"/>',
  sortDesc: '<path d="M4 3v10M2 11l2 2 2-2"/><path d="M9 4h3M9 8h4M9 12h5"/>',
  chevronDown: '<path d="m4 6 4 4 4-4"/>',
  chevronLeft: '<path d="m10 3-5 5 5 5"/>',
  chevronRight: '<path d="m6 3 5 5-5 5"/>',
  check: '<path d="M3 8.5l3 3 7-7" stroke-width="2"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  search: '<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/>',
  share: '<path d="M8 10V2M5 5l3-3 3 3"/><path d="M4 7H3v7h10V7h-1"/>',
  more: '<circle cx="3.5" cy="8" r="1" fill="currentColor"/><circle cx="8" cy="8" r="1" fill="currentColor"/><circle cx="12.5" cy="8" r="1" fill="currentColor"/>',
  sidebar: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M6 3v10"/>',
  freeze: '<rect x="2" y="2" width="12" height="12"/><path d="M2 6h12M6 2v12" stroke-width="2"/>',
  percent: '<path d="m3 13 10-10"/><circle cx="4.5" cy="4.5" r="1.8"/><circle cx="11.5" cy="11.5" r="1.8"/>',
  currency: '<path d="M8 1.5v13M11 4.5C10.5 3.6 9.4 3 8 3 6.3 3 5 3.9 5 5.3 5 8.5 11 7 11 10.5 11 12 9.7 13 8 13c-1.6 0-2.7-.7-3.2-1.8"/>',
  wifi: '<path d="M1.5 6a9.5 9.5 0 0 1 13 0M3.8 8.5a6.2 6.2 0 0 1 8.4 0M6 11a3 3 0 0 1 4 0"/><circle cx="8" cy="13" r=".8" fill="currentColor"/>',
  controlCenter: '<rect x="2" y="3" width="12" height="4" rx="2"/><circle cx="12" cy="5" r="1.2" fill="currentColor"/><rect x="2" y="9" width="12" height="4" rx="2"/><circle cx="4" cy="11" r="1.2" fill="currentColor"/>',
  logo: '<circle cx="8" cy="8.5" r="5.5" fill="currentColor" stroke="none"/><path d="M8 3c0-1 .8-2 2-2" />',
};

export type IconName = keyof typeof P;

export function icon(name: string, size = 16, extra = ""): string {
  const body = P[name];
  if (body === undefined) throw new Error(`unknown icon: ${name}`);
  return (
    `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" ` +
    `stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" ` +
    `aria-hidden="true"${extra}>${body}</svg>`
  );
}

/** Battery drawn separately because its fill level is data. */
export function battery(levelPct: number): string {
  const w = Math.max(1, Math.round((levelPct / 100) * 17));
  return (
    `<svg class="ic" width="26" height="13" viewBox="0 0 26 13" aria-hidden="true">` +
    `<rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".45"/>` +
    `<rect x="2.5" y="2.5" width="${w}" height="8" rx="1.8" fill="currentColor"/>` +
    `<path d="M24 4.5v4a2 2 0 0 0 0-4z" fill="currentColor" opacity=".45"/></svg>`
  );
}
