// Crosshair canvas: screenshot + ground-truth box + one crosshair per model, with
// wheel/drag zoom-pan, a 4x loupe, and hover telemetry. All geometry is in logical
// points; the image is drawn at physical resolution (pt * scale_factor).
import type { ModelSummary, Sample, ScoredPrediction } from "../generated/bundle.ts";
import { type Box, nearestOnBox } from "../lib/geom.ts";
import { fmtMs, fmtPt, h, hideTip, showTip } from "../ui.ts";

export interface StageMark {
  model: ModelSummary;
  color: string;
  pred: ScoredPrediction;
}

interface Transform {
  k: number; // css px per logical pt
  tx: number;
  ty: number;
}

const LOUPE = 4;
const LOUPE_SIZE = 200;
const HOVER_PX = 16;
const LABEL_FONT = "600 11px system-ui, -apple-system, sans-serif";

export class Stage {
  readonly el: HTMLDivElement;
  private canvas = h("canvas", { class: "block h-full w-full touch-none" });
  private loupe = h("canvas", {
    class: "pointer-events-none absolute hidden rounded-full border border-line shadow-2xl",
    "aria-hidden": "true",
  });
  private status = h("div", {
    class: "num pointer-events-none absolute bottom-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white",
  });
  private img: HTMLImageElement | null = null;
  private sample: Sample | null = null;
  private marks: StageMark[] = [];
  private t: Transform = { k: 1, tx: 0, ty: 0 };
  private fitted = true;
  private pointer: { x: number; y: number } | null = null;
  private drag: { x: number; y: number; tx: number; ty: number; moved: boolean } | null = null;
  private raf = 0;
  private ro: ResizeObserver;
  loupeOn = true;
  labelsOn = true;

  constructor() {
    this.el = h("div", {
      class: "relative w-full overflow-hidden rounded-lg border border-line bg-black select-none",
    });
    this.el.style.aspectRatio = "1470 / 956";
    this.el.append(this.canvas, this.loupe, this.status);
    this.loupe.width = LOUPE_SIZE * devicePixelRatio;
    this.loupe.height = LOUPE_SIZE * devicePixelRatio;
    this.loupe.style.width = `${LOUPE_SIZE}px`;
    this.loupe.style.height = `${LOUPE_SIZE}px`;
    this.ro = new ResizeObserver(() => {
      if (this.fitted) this.fit();
      this.schedule();
    });
    this.ro.observe(this.el);
    this.bind();
  }

  dispose(): void {
    this.ro.disconnect();
    cancelAnimationFrame(this.raf);
    hideTip();
  }

  setSample(sample: Sample, url: string, marks: StageMark[]): void {
    const sameImage = this.sample?.image_path === sample.image_path && this.img;
    this.sample = sample;
    this.marks = marks;
    this.el.style.aspectRatio = `${sample.screen.logical_w} / ${sample.screen.logical_h}`;
    if (!sameImage) {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      img.alt = "";
      this.img = img;
      img.decode().then(
        () => this.img === img && this.schedule(),
        () => this.img === img && this.schedule(),
      );
    }
    this.fit();
    this.schedule();
  }

  setMarks(marks: StageMark[]): void {
    this.marks = marks;
    this.schedule();
  }

  // ---------- view transform ----------
  private size(): { w: number; h: number } {
    return { w: this.el.clientWidth, h: this.el.clientHeight };
  }

  fit(): void {
    if (!this.sample) return;
    const { w } = this.size();
    const k = w / this.sample.screen.logical_w;
    this.t = { k, tx: 0, ty: 0 };
    this.fitted = true;
    this.schedule();
  }

  zoomToTarget(): void {
    if (!this.sample) return;
    const [x1, y1, x2, y2] = this.sample.target.bbox_logical;
    const { w, h: hh } = this.size();
    const pad = 140;
    const k = Math.min(w / (x2 - x1 + pad), hh / (y2 - y1 + pad), (w / this.sample.screen.logical_w) * 8);
    this.t = { k, tx: w / 2 - ((x1 + x2) / 2) * k, ty: hh / 2 - ((y1 + y2) / 2) * k };
    this.fitted = false;
    this.clamp();
    this.schedule();
  }

  private zoomAt(factor: number, cx: number, cy: number): void {
    if (!this.sample) return;
    const min = this.size().w / this.sample.screen.logical_w;
    const k = Math.min(Math.max(this.t.k * factor, min), min * 24);
    const f = k / this.t.k;
    this.t = { k, tx: cx - (cx - this.t.tx) * f, ty: cy - (cy - this.t.ty) * f };
    this.fitted = Math.abs(k - min) < 1e-6;
    this.clamp();
    this.schedule();
  }

  private clamp(): void {
    if (!this.sample) return;
    const { w, h: hh } = this.size();
    const sw = this.sample.screen.logical_w * this.t.k;
    const sh = this.sample.screen.logical_h * this.t.k;
    this.t.tx = Math.min(0, Math.max(w - sw, this.t.tx));
    this.t.ty = Math.min(0, Math.max(hh - sh, this.t.ty));
  }

  private toScreen(px: number, py: number): [number, number] {
    return [px * this.t.k + this.t.tx, py * this.t.k + this.t.ty];
  }

  private toPt(x: number, y: number): [number, number] {
    return [(x - this.t.tx) / this.t.k, (y - this.t.ty) / this.t.k];
  }

  private markPt(m: StageMark): [number, number] | null {
    if (!this.sample || !m.pred.predicted_norm) return null;
    const [nx, ny] = m.pred.predicted_norm;
    return [nx * this.sample.screen.logical_w, ny * this.sample.screen.logical_h];
  }

  // ---------- input ----------
  private bind(): void {
    const c = this.canvas;
    c.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const r = c.getBoundingClientRect();
        this.zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
      },
      { passive: false },
    );
    c.addEventListener("pointerdown", (e) => {
      c.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, tx: this.t.tx, ty: this.t.ty, moved: false };
    });
    c.addEventListener("pointermove", (e) => {
      const r = c.getBoundingClientRect();
      this.pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (this.drag) {
        const dx = e.clientX - this.drag.x;
        const dy = e.clientY - this.drag.y;
        if (Math.hypot(dx, dy) > 3) this.drag.moved = true;
        if (this.drag.moved && !this.fitted) {
          this.t.tx = this.drag.tx + dx;
          this.t.ty = this.drag.ty + dy;
          this.clamp();
        }
      }
      this.hover(e.clientX, e.clientY);
      this.schedule();
    });
    const end = () => {
      this.drag = null;
    };
    c.addEventListener("pointerup", end);
    c.addEventListener("pointercancel", end);
    c.addEventListener("pointerleave", () => {
      this.pointer = null;
      hideTip();
      this.schedule();
    });
    c.addEventListener("dblclick", (e) => {
      const r = c.getBoundingClientRect();
      if (this.fitted) this.zoomAt(4, e.clientX - r.left, e.clientY - r.top);
      else this.fit();
    });
  }

  private nearestMark(x: number, y: number): StageMark | null {
    let best: StageMark | null = null;
    let bestD = HOVER_PX;
    for (const m of this.marks) {
      const p = this.markPt(m);
      if (!p) continue;
      const [sx, sy] = this.toScreen(p[0], p[1]);
      const d = Math.hypot(sx - x, sy - y);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  private hover(clientX: number, clientY: number): void {
    if (!this.pointer || this.drag?.moved) return hideTip();
    const m = this.nearestMark(this.pointer.x, this.pointer.y);
    if (!m) return hideTip();
    const p = m.pred;
    const verdict = p.hit_box ? "Hit" : p.miss_edge_pt !== null ? `Miss by ${fmtPt(p.miss_edge_pt)}` : "No point";
    showTip(
      h(
        "div",
        {},
        h("div", { class: "mb-1 font-semibold" }, m.model.display_name),
        h("div", { class: p.hit_box ? "status-ok" : "status-bad" }, `${p.hit_box ? "✓" : "✕"} ${verdict}`),
        h(
          "div",
          { class: "num mt-1 text-ink-2" },
          `centre ${fmtPt(p.miss_center_pt)} · ${fmtMs(p.latency_ms)}`,
        ),
        h("div", { class: "num mt-1 break-all text-[11px] text-ink-3" }, truncate(p.raw_output, 140)),
      ),
      clientX,
      clientY,
    );
  }

  // ---------- drawing ----------
  private schedule(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private draw(): void {
    const { w, h: hh } = this.size();
    const dpr = devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(hh * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(hh * dpr);
    }
    const g = this.canvas.getContext("2d");
    if (!g || !this.sample) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, hh);
    this.paint(g, this.t, 1);

    const zoom = this.t.k / (w / this.sample.screen.logical_w);
    this.status.textContent = `${zoom.toFixed(1)}×${this.pointer ? ` · ${this.toPt(this.pointer.x, this.pointer.y).map((v) => Math.round(v)).join(", ")} pt` : ""}`;
    this.drawLoupe();
  }

  /** Paint image + marks with a given transform; `markScale` shrinks marks in the loupe. */
  private paint(g: CanvasRenderingContext2D, t: Transform, markScale: number): void {
    const s = this.sample;
    if (!s) return;
    const sf = s.screen.scale_factor;
    if (this.img?.complete && this.img.naturalWidth > 0) {
      g.save();
      // Pixel-true when zoomed past 1 image px per device px: no smoothing blur.
      g.imageSmoothingEnabled = (t.k / sf) * devicePixelRatio < 1.5;
      g.imageSmoothingQuality = "high";
      g.drawImage(this.img, t.tx, t.ty, (this.img.naturalWidth / sf) * t.k, (this.img.naturalHeight / sf) * t.k);
      g.restore();
    }
    const S = (x: number, y: number): [number, number] => [x * t.k + t.tx, y * t.k + t.ty];
    const box = s.target.bbox_logical as Box;
    const [bx1, by1] = S(box[0], box[1]);
    const [bx2, by2] = S(box[2], box[3]);

    // Target box: halo + ink stroke so it reads on light and dark screenshots.
    const css = getComputedStyle(document.documentElement);
    const target = css.getPropertyValue("--target").trim() || "#efefef";
    const surface = css.getPropertyValue("--surface").trim() || "#191919";
    g.save();
    g.fillStyle = withAlpha(target, 0.1);
    g.fillRect(bx1, by1, bx2 - bx1, by2 - by1);
    g.lineWidth = 4;
    g.strokeStyle = withAlpha(surface, 0.85);
    g.strokeRect(bx1, by1, bx2 - bx1, by2 - by1);
    g.lineWidth = 1.5;
    g.strokeStyle = target;
    g.strokeRect(bx1, by1, bx2 - bx1, by2 - by1);
    g.restore();

    // Leader lines first (under every crosshair).
    for (const m of this.marks) {
      const p = this.markPt(m);
      if (!p || m.pred.hit_box) continue;
      const [nx, ny] = nearestOnBox(p[0], p[1], box);
      const [ax, ay] = S(p[0], p[1]);
      const [cx, cy] = S(nx, ny);
      g.save();
      g.setLineDash([4, 3]);
      g.lineWidth = 3;
      g.strokeStyle = withAlpha(surface, 0.7);
      line(g, ax, ay, cx, cy);
      g.lineWidth = 1.25;
      g.strokeStyle = m.color;
      line(g, ax, ay, cx, cy);
      g.restore();
    }

    const hovered = this.pointer ? this.nearestMark(this.pointer.x, this.pointer.y) : null;
    const placed: Array<[number, number]> = [];
    for (const m of this.marks) {
      const p = this.markPt(m);
      if (!p) continue;
      const [x, y] = S(p[0], p[1]);
      const r = 7 * markScale * (m === hovered ? 1.25 : 1);
      crosshair(g, x, y, r, m.color, surface);
      if (this.labelsOn && markScale === 1 && this.marks.length <= 6 && this.size().w >= 560) {
        g.font = LABEL_FONT;
        const tw = g.measureText(m.model.display_name).width;
        const lx = x + r + 4 + tw + 8 > this.size().w ? x - r - 8 - tw : x + r + 4;
        let ly = y - r - 6;
        while (placed.some(([px, py]) => Math.abs(px - lx) < tw + 8 && Math.abs(py - ly) < 16)) ly -= 16;
        if (ly < 14) ly = y + r + 18;
        placed.push([lx, ly]);
        label(g, m.model.display_name, lx, ly, css);
      }
    }
  }

  private drawLoupe(): void {
    const p = this.pointer;
    const s = this.sample;
    if (!this.loupeOn || !p || !s || this.drag?.moved) {
      this.loupe.classList.add("hidden");
      return;
    }
    const { w, h: hh } = this.size();
    const g = this.loupe.getContext("2d");
    if (!g) return;
    const dpr = devicePixelRatio || 1;
    const k = this.t.k * LOUPE;
    const [ptx, pty] = this.toPt(p.x, p.y);
    const t = { k, tx: LOUPE_SIZE / 2 - ptx * k, ty: LOUPE_SIZE / 2 - pty * k };
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#000";
    g.fillRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
    g.save();
    g.beginPath();
    g.arc(LOUPE_SIZE / 2, LOUPE_SIZE / 2, LOUPE_SIZE / 2, 0, Math.PI * 2);
    g.clip();
    this.paint(g, t, 1.4);
    // centre reticle
    g.strokeStyle = "rgba(255,255,255,0.55)";
    g.lineWidth = 1;
    line(g, LOUPE_SIZE / 2 - 6, LOUPE_SIZE / 2, LOUPE_SIZE / 2 + 6, LOUPE_SIZE / 2);
    line(g, LOUPE_SIZE / 2, LOUPE_SIZE / 2 - 6, LOUPE_SIZE / 2, LOUPE_SIZE / 2 + 6);
    g.restore();
    // Place the loupe away from the pointer, flipping at edges.
    const off = 24;
    let lx = p.x + off;
    let ly = p.y - LOUPE_SIZE - off;
    if (lx + LOUPE_SIZE > w) lx = p.x - LOUPE_SIZE - off;
    if (ly < 0) ly = Math.min(p.y + off, hh - LOUPE_SIZE);
    this.loupe.style.left = `${lx}px`;
    this.loupe.style.top = `${ly}px`;
    this.loupe.classList.remove("hidden");
  }
}

function line(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function crosshair(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, ring: string): void {
  g.save();
  g.lineCap = "round";
  // surface ring so overlapping marks and busy screenshots stay separable
  for (const [width, stroke] of [
    [5, withAlpha(ring, 0.9)],
    [2, color],
  ] as const) {
    g.lineWidth = width;
    g.strokeStyle = stroke;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
    line(g, x - r - 6, y, x - r + 2, y);
    line(g, x + r - 2, y, x + r + 6, y);
    line(g, x, y - r - 6, x, y - r + 2);
    line(g, x, y + r - 2, x, y + r + 6);
  }
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, 1.75, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, css: CSSStyleDeclaration): void {
  g.save();
  g.font = LABEL_FONT;
  const w = g.measureText(text).width;
  g.fillStyle = withAlpha(css.getPropertyValue("--surface").trim() || "#191919", 0.88);
  roundRect(g, x - 4, y - 11, w + 8, 16, 4);
  g.fill();
  g.fillStyle = css.getPropertyValue("--ink").trim() || "#efefef";
  g.fillText(text, x, y + 1);
  g.restore();
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, hh, r);
}

function withAlpha(hex: string, a: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) return hex;
  const n = Number.parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
