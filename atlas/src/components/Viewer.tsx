import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { imageUrl } from "../lib/data";
import { fmtMs, fmtPt } from "../lib/format";
import type { BBox, Sample, ScoredPrediction } from "../lib/types";

export interface ViewerModel {
  id: string;
  name: string;
  color: string;
  pred: ScoredPrediction | undefined;
}

export interface ViewerHandle {
  fit(): void;
  zoomToTarget(): void;
  zoomBy(f: number): void;
}

interface Props {
  sample: Sample;
  models: ViewerModel[];
  focused: string | null;
  onHover(modelId: string | null): void;
  handle?: Ref<ViewerHandle>;
}

interface View {
  s: number; // css px per logical pt
  tx: number;
  ty: number;
}

const imageCache = new Map<string, HTMLImageElement>();
function loadImage(path: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(path);
  if (cached?.complete && cached.naturalWidth) return Promise.resolve(cached);
  return new Promise((resolve, reject) => {
    const img = cached ?? new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image ${path}`));
    if (!cached) {
      img.src = imageUrl(path);
      imageCache.set(path, img);
    }
  });
}

/** Logical-point position of a model's predicted click, or null. */
export function predPoint(sample: Sample, p: ScoredPrediction | undefined): [number, number] | null {
  if (!p?.predicted_norm) return null;
  return [p.predicted_norm[0] * sample.screen.logical_w, p.predicted_norm[1] * sample.screen.logical_h];
}

/** Ground-truth box: white stroke on a black halo so it reads on light and dark UIs alike. */
export function drawGroundTruth(ctx: CanvasRenderingContext2D, [x1, y1, x2, y2]: BBox, k: number) {
  ctx.save();
  ctx.lineJoin = "miter";
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.lineWidth = 4 / k;
  ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5 / k;
  ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
  ctx.restore();
}

export function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  [px, py]: [number, number],
  [cx, cy]: [number, number],
  color: string,
  k: number,
  emphasis: "normal" | "focus" | "dim",
) {
  ctx.save();
  ctx.globalAlpha = emphasis === "dim" ? 0.25 : 1;
  // Leader line to the target center.
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25 / k;
  ctx.globalAlpha *= 0.8;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(cx, cy);
  ctx.stroke();
  ctx.globalAlpha = emphasis === "dim" ? 0.25 : 1;
  const r = (emphasis === "focus" ? 7 : 5.5) / k;
  const arm = (emphasis === "focus" ? 14 : 11) / k;
  // 2px dark ring under the colored mark keeps it legible on any screenshot.
  for (const [stroke, width] of [
    ["rgba(0,0,0,0.8)", 4.5],
    [color, 2],
  ] as const) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width / k;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.moveTo(px - arm, py);
    ctx.lineTo(px - r, py);
    ctx.moveTo(px + r, py);
    ctx.lineTo(px + arm, py);
    ctx.moveTo(px, py - arm);
    ctx.lineTo(px, py - r);
    ctx.moveTo(px, py + r);
    ctx.lineTo(px, py + arm);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(px, py, 1.6 / k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function Viewer({ sample, models, focused, onHover, handle }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ s: 1, tx: 0, ty: 0 });
  const img = useRef<HTMLImageElement | null>(null);
  const frame = useRef(0);
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const pinch = useRef<Map<number, { x: number; y: number }>>(new Map());
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const W = sample.screen.logical_w;
  const H = sample.screen.logical_h;

  const draw = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const c = canvas.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const { s, tx, ty } = view.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty);
      if (img.current) {
        ctx.imageSmoothingEnabled = s * dpr < sample.screen.scale_factor * 1.5;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img.current, 0, 0, W, H);
      }
      const box = sample.target.bbox_logical;
      drawGroundTruth(ctx, box, s);
      const center: [number, number] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
      for (const m of models) {
        const pt = predPoint(sample, m.pred);
        if (!pt) continue;
        const emphasis = focused == null ? "normal" : focused === m.id ? "focus" : "dim";
        drawCrosshair(ctx, pt, center, m.color, s, emphasis);
      }
    });
  }, [models, focused, sample, W, H]);

  const fit = useCallback(() => {
    const el = wrap.current;
    if (!el) return;
    const s = Math.min(el.clientWidth / W, el.clientHeight / H);
    view.current = { s, tx: (el.clientWidth - W * s) / 2, ty: (el.clientHeight - H * s) / 2 };
    draw();
  }, [W, H, draw]);

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number) => {
      const el = wrap.current;
      if (!el) return;
      const fitS = Math.min(el.clientWidth / W, el.clientHeight / H);
      const v = view.current;
      const s = Math.min(24, Math.max(fitS * 0.5, v.s * factor));
      const k = s / v.s;
      view.current = { s, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k };
      draw();
    },
    [W, H, draw],
  );

  const zoomToTarget = useCallback(() => {
    const el = wrap.current;
    if (!el) return;
    const [x1, y1, x2, y2] = sample.target.bbox_logical;
    const fitS = Math.min(el.clientWidth / W, el.clientHeight / H);
    // Frame the target plus every crosshair, at least 3× the fit scale.
    const pts = models.flatMap((m) => {
      const p = predPoint(sample, m.pred);
      return p ? [p] : [];
    });
    const xs = [x1, x2, ...pts.map((p) => p[0])];
    const ys = [y1, y2, ...pts.map((p) => p[1])];
    const bx = Math.max(...xs) - Math.min(...xs) + 80;
    const by = Math.max(...ys) - Math.min(...ys) + 80;
    const s = Math.min(16, Math.max(fitS * 1.5, Math.min(el.clientWidth / bx, el.clientHeight / by, fitS * 6)));
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    view.current = { s, tx: el.clientWidth / 2 - cx * s, ty: el.clientHeight / 2 - cy * s };
    draw();
  }, [sample, models, W, H, draw]);

  useImperativeHandle(
    handle,
    () => ({
      fit,
      zoomToTarget,
      zoomBy: (f: number) => {
        const el = wrap.current;
        if (el) zoomAt(f, el.clientWidth / 2, el.clientHeight / 2);
      },
    }),
    [fit, zoomToTarget, zoomAt],
  );

  // Size the backing store to the element × devicePixelRatio.
  useEffect(() => {
    const el = wrap.current;
    const c = canvas.current;
    if (!el || !c) return;
    const ro = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.round(el.clientWidth * dpr);
      c.height = Math.round(el.clientHeight * dpr);
      c.style.width = `${el.clientWidth}px`;
      c.style.height = `${el.clientHeight}px`;
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadImage(sample.image_path)
      .then((i) => {
        if (!alive) return;
        img.current = i;
        setLoading(false);
        draw();
      })
      .catch(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [sample.image_path, draw]);

  useEffect(() => {
    fit();
  }, [sample.id, fit]);

  useEffect(draw, [draw]);

  // Wheel zoom must be non-passive to prevent page scroll.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const hitTest = (x: number, y: number): string | null => {
    const { s, tx, ty } = view.current;
    let best: { id: string; d: number } | null = null;
    for (const m of models) {
      const p = predPoint(sample, m.pred);
      if (!p) continue;
      const d = Math.hypot(p[0] * s + tx - x, p[1] * s + ty - y);
      if (d <= 14 && (!best || d < best.d)) best = { id: m.id, d };
    }
    return best?.id ?? null;
  };

  const local = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const p = local(e);
    pinch.current.set(e.pointerId, p);
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { x: p.x, y: p.y, tx: view.current.tx, ty: view.current.ty, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = local(e);
    const pts = pinch.current;
    if (pts.has(e.pointerId) && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const before = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      pts.set(e.pointerId, p);
      const [c, d] = [...pts.values()];
      const after = Math.hypot(c!.x - d!.x, c!.y - d!.y);
      if (before > 0) zoomAt(after / before, (c!.x + d!.x) / 2, (c!.y + d!.y) / 2);
      return;
    }
    if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
    const dr = drag.current;
    if (dr) {
      if (Math.abs(p.x - dr.x) + Math.abs(p.y - dr.y) > 3) dr.moved = true;
      view.current = { ...view.current, tx: dr.tx + p.x - dr.x, ty: dr.ty + p.y - dr.y };
      draw();
      return;
    }
    const id = hitTest(p.x, p.y);
    setHover(id ? { id, x: p.x, y: p.y } : null);
    onHover(id);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pinch.current.delete(e.pointerId);
    drag.current = null;
  };

  const hovered = hover ? models.find((m) => m.id === hover.id) : undefined;

  return (
    <div
      ref={wrap}
      className="relative h-full w-full touch-none overflow-hidden bg-[#050505] select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => {
        setHover(null);
        onHover(null);
      }}
      onDoubleClick={fit}
      role="img"
      aria-label={`Screenshot for ${sample.id}: ${sample.instruction}`}
    >
      <canvas ref={canvas} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      {loading && <div className="absolute inset-0 grid place-items-center text-sm text-ink-2">Loading screenshot…</div>}
      {hovered?.pred && hover && (
        <div
          className="pointer-events-none absolute z-10 w-60 rounded-lg border border-ring bg-surface p-3 text-xs shadow-xl"
          style={{
            left: Math.min(hover.x + 16, (wrap.current?.clientWidth ?? 0) - 250),
            top: Math.max(8, hover.y - 10),
          }}
        >
          <div className="mb-2 flex items-center gap-2 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: hovered.color }} />
            {hovered.name}
          </div>
          <dl className="num grid grid-cols-2 gap-x-3 gap-y-1 text-ink-2">
            <dt>Result</dt>
            <dd className="text-ink">{hovered.pred.hit_box ? "Hit" : "Miss"}</dd>
            <dt>Edge miss</dt>
            <dd className="text-ink">{fmtPt(hovered.pred.miss_edge_pt)}</dd>
            <dt>Center miss</dt>
            <dd className="text-ink">{fmtPt(hovered.pred.miss_center_pt)}</dd>
            <dt>Latency</dt>
            <dd className="text-ink">{fmtMs(hovered.pred.latency_ms)}</dd>
          </dl>
          <div className="num mt-2 truncate text-ink-3" title={hovered.pred.raw_output}>
            {hovered.pred.raw_output}
          </div>
        </div>
      )}
    </div>
  );
}
