import type { BBox, Bundle, Sample } from "./types";

export const ARENA_ROUNDS = 10;
export const ARENA_SECONDS = 30;

export interface ArenaClick {
  sampleId: string;
  /** Click in logical points, or null if the round timed out. */
  point: [number, number] | null;
  reactionMs: number | null;
}

export interface ArenaRound extends ArenaClick {
  hit: boolean;
  missEdgePt: number | null;
}

/** Deterministic (seeded) choice of distinct samples, one image never used twice. */
export function pickArenaSamples(samples: Sample[], seed: number, n = ARENA_ROUNDS): Sample[] {
  let state = seed >>> 0 || 1;
  const rand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = samples.slice();
  const out: Sample[] = [];
  const usedImages = new Set<string>();
  while (out.length < n && pool.length) {
    const s = pool.splice(Math.floor(rand() * pool.length), 1)[0]!;
    if (usedImages.has(s.image_path)) continue;
    usedImages.add(s.image_path);
    out.push(s);
  }
  return out;
}

export function edgeDistance([px, py]: [number, number], [x1, y1, x2, y2]: BBox): number {
  const dx = Math.max(x1 - px, 0, px - x2);
  const dy = Math.max(y1 - py, 0, py - y2);
  return Math.hypot(dx, dy);
}

export function scoreClick(sample: Sample, click: ArenaClick): ArenaRound {
  if (!click.point) return { ...click, hit: false, missEdgePt: null };
  const d = edgeDistance(click.point, sample.target.bbox_logical);
  return { ...click, hit: d === 0, missEdgePt: Math.round(d * 10) / 10 };
}

export function median(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export interface Competitor {
  id: string;
  name: string;
  color: string;
  local: boolean;
  hits: number;
  medianMs: number | null;
}

export function summarize(bundle: Bundle, samples: Sample[], rounds: ArenaRound[]) {
  const you = {
    hits: rounds.filter((r) => r.hit).length,
    medianMs: median(rounds.flatMap((r) => (r.reactionMs == null ? [] : [r.reactionMs]))),
    medianMissPt: median(rounds.flatMap((r) => (r.missEdgePt == null ? [] : [r.missEdgePt]))),
  };
  const models: Competitor[] = bundle.models.map((m) => {
    const ps = samples.map((s) => bundle.predictions_by_sample[s.id]?.[m.model_id]).filter((p) => p !== undefined);
    return {
      id: m.model_id,
      name: m.display_name,
      color: m.color,
      local: m.local_private,
      hits: ps.filter((p) => p.hit_box).length,
      medianMs: median(ps.map((p) => p.latency_ms)),
    };
  });
  return { you, models, total: samples.length };
}
