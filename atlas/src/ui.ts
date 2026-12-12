// Tiny DOM helpers: no framework, just typed element construction.

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined | EventListener>;

function apply(el: Element, attrs: Attrs | undefined): void {
  if (!attrs) return;
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") {
      el.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (k === "class") {
      el.setAttribute("class", String(v));
    } else {
      el.setAttribute(k, v === true ? "" : String(v));
    }
  }
}

function append(el: Element, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === "object" ? c : String(c));
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Attrs,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  apply(el, attrs);
  append(el, children);
  return el;
}

const SVG_NS = "http://www.w3.org/2000/svg";

export function s<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Attrs,
  ...children: Child[]
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  apply(el, attrs);
  append(el, children);
  return el;
}

// ---------- tooltip (one shared element) ----------
let tip: HTMLDivElement | null = null;

export function showTip(content: Node | string, x: number, y: number): void {
  if (!tip) {
    tip = h("div", { class: "tooltip", role: "tooltip" });
    document.body.append(tip);
  }
  tip.replaceChildren(content);
  tip.style.display = "block";
  const pad = 14;
  const { width, height } = tip.getBoundingClientRect();
  const left = x + pad + width > innerWidth ? x - pad - width : x + pad;
  const top = y + pad + height > innerHeight ? y - pad - height : y + pad;
  tip.style.left = `${Math.max(4, left)}px`;
  tip.style.top = `${Math.max(4, top)}px`;
}

export function hideTip(): void {
  if (tip) tip.style.display = "none";
}

// ---------- formatting ----------
export const fmtPct = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? "–" : `${v.toFixed(digits)}%`;

export const fmtPt = (v: number | null | undefined) =>
  v === null || v === undefined ? "–" : `${v < 10 ? v.toFixed(1) : Math.round(v)} pt`;

export function fmtMs(v: number | null | undefined): string {
  if (v === null || v === undefined) return "–";
  if (v >= 10_000) return `${(v / 1000).toFixed(1)} s`;
  return `${Math.round(v).toLocaleString("en-US")} ms`;
}

export function fmtUsd(v: number | null | undefined): string {
  if (v === null || v === undefined) return "–";
  if (v === 0) return "$0";
  return v < 1 ? `$${v.toFixed(3)}` : `$${v.toFixed(2)}`;
}

export const fmtMb = (v: number | null | undefined) =>
  v === null || v === undefined ? "–" : v >= 1024 ? `${(v / 1024).toFixed(1)} GB` : `${Math.round(v)} MB`;

export function signed(v: number, digits = 1): string {
  const r = v.toFixed(digits);
  return v > 0 ? `+${r}` : v < 0 ? `−${r.slice(1)}` : r;
}

export function swatch(color: string): HTMLSpanElement {
  const el = h("span", { class: "sw", "aria-hidden": "true" });
  el.style.background = color;
  return el;
}
