import type { ModelSummary, RetinaSpotAtlasDataBundle, Sample } from "../generated/bundle.ts";
import { type Box, scoreClick } from "./geom.ts";
import { median, mulberry32, sampleWithoutReplacement } from "./stats.ts";

export const ROUND_SIZE = 10;

export interface Attempt {
  sampleId: string;
  /** Click in logical points, or null when skipped. */
  point: [number, number] | null;
  ms: number | null;
  hit: boolean;
  edgePt: number | null;
}

export interface Line {
  id: string;
  name: string;
  hits: number;
  total: number;
  medianMs: number | null;
  medianMissPt: number | null;
}

/** Pick a round: deterministic for a seed, spread across apps before repeating one. */
export function pickRound(samples: readonly Sample[], seed: number, n = ROUND_SIZE): Sample[] {
  const rand = mulberry32(seed);
  const byApp = new Map<string, Sample[]>();
  for (const s of sampleWithoutReplacement(samples, samples.length, rand)) {
    const list = byApp.get(s.app_name) ?? [];
    list.push(s);
    byApp.set(s.app_name, list);
  }
  const queues = [...byApp.keys()].sort().map((k) => byApp.get(k) ?? []);
  const out: Sample[] = [];
  while (out.length < Math.min(n, samples.length)) {
    for (const q of sampleWithoutReplacement(queues, queues.length, rand)) {
      const next = q.shift();
      if (next && out.length < n) out.push(next);
    }
  }
  return out;
}

export function scoreAttempt(sample: Sample, point: [number, number] | null, ms: number | null): Attempt {
  if (!point) return { sampleId: sample.id, point: null, ms, hit: false, edgePt: null };
  const r = scoreClick(point[0], point[1], sample.target.bbox_logical as Box);
  return { sampleId: sample.id, point, ms, hit: r.hit, edgePt: r.edgePt };
}

export function humanLine(attempts: readonly Attempt[]): Line {
  const ms = attempts.flatMap((a) => (a.ms === null ? [] : [a.ms]));
  const misses = attempts.flatMap((a) => (!a.hit && a.edgePt !== null ? [a.edgePt] : []));
  return {
    id: "you",
    name: "You",
    hits: attempts.filter((a) => a.hit).length,
    total: attempts.length,
    medianMs: median(ms),
    medianMissPt: median(misses),
  };
}

/** The same tasks, scored from each model's cached predictions. */
export function modelLine(bundle: RetinaSpotAtlasDataBundle, m: ModelSummary, ids: readonly string[]): Line {
  const preds = ids.map((id) => bundle.predictions_by_sample[id]?.[m.model_id]);
  const ms = preds.flatMap((p) => (p ? [p.latency_ms] : []));
  const misses = preds.flatMap((p) => (p && !p.hit_box && p.miss_edge_pt !== null ? [p.miss_edge_pt] : []));
  return {
    id: m.model_id,
    name: m.display_name,
    hits: preds.filter((p) => p?.hit_box).length,
    total: ids.length,
    medianMs: median(ms),
    medianMissPt: median(misses),
  };
}

/** Rank by hits, then speed. */
export function rank(lines: readonly Line[]): Line[] {
  return [...lines].sort(
    (a, b) => b.hits - a.hits || (a.medianMs ?? Number.POSITIVE_INFINITY) - (b.medianMs ?? Number.POSITIVE_INFINITY),
  );
}
