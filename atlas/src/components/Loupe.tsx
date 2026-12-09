import { useEffect, useRef } from "react";
import { imageUrl } from "../lib/data";
import type { Sample } from "../lib/types";
import { drawCrosshair, drawGroundTruth, predPoint, type ViewerModel } from "./Viewer";

const ZOOM = 4; // css px per logical pt

/** 4× pixel magnifier centered on the ground-truth box (no smoothing: real pixels). */
export function Loupe({ sample, models, focused }: { sample: Sample; models: ViewerModel[]; focused: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = 232;

  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = size * dpr;
    c.height = size * dpr;
    const img = new Image();
    let alive = true;
    img.onload = () => {
      if (!alive) return;
      const [x1, y1, x2, y2] = sample.target.bbox_logical;
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const half = size / ZOOM / 2;
      const k = sample.screen.scale_factor; // logical -> physical image pixels
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#050505";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(dpr * ZOOM, 0, 0, dpr * ZOOM, dpr * (size / 2 - cx * ZOOM), dpr * (size / 2 - cy * ZOOM));
      const sx = Math.max(0, (cx - half) * k);
      const sy = Math.max(0, (cy - half) * k);
      const sw = Math.min(img.naturalWidth - sx, 2 * half * k);
      const sh = Math.min(img.naturalHeight - sy, 2 * half * k);
      ctx.drawImage(img, sx, sy, sw, sh, sx / k, sy / k, sw / k, sh / k);
      drawGroundTruth(ctx, sample.target.bbox_logical, ZOOM);
      for (const m of models) {
        const p = predPoint(sample, m.pred);
        if (p) drawCrosshair(ctx, p, [cx, cy], m.color, ZOOM, focused == null || focused === m.id ? "normal" : "dim");
      }
    };
    img.src = imageUrl(sample.image_path);
    return () => {
      alive = false;
    };
  }, [sample, models, focused]);

  return (
    <figure className="flex flex-col gap-1.5">
      <canvas
        ref={ref}
        style={{ width: size, height: size }}
        className="rounded-md border border-ring"
        role="img"
        aria-label="4× magnified view around the target"
      />
      <figcaption className="num text-[11px] text-ink-2">
        4× loupe · {size / ZOOM} × {size / ZOOM} pt around target
      </figcaption>
    </figure>
  );
}
