const nf = (d: number) => new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export const fmtPct = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${nf(d).format(v)}%`);
export const fmtPt = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${nf(d).format(v)} pt`);
export const fmtUsd = (v: number | null | undefined) =>
  v == null ? "—" : v === 0 ? "$0" : v < 10 ? `$${nf(2).format(v)}` : `$${nf(0).format(v)}`;
export const fmtMb = (v: number | null | undefined) =>
  v == null ? "—" : v >= 1024 ? `${nf(1).format(v / 1024)} GB` : `${nf(0).format(v)} MB`;
export function fmtMs(v: number | null | undefined): string {
  if (v == null) return "—";
  return v >= 1000 ? `${nf(2).format(v / 1000)} s` : `${nf(0).format(v)} ms`;
}
export const fmtSigned = (v: number, d = 1) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${nf(d).format(Math.abs(v))}`;
