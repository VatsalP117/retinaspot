import type { ModelSummary, Sample, ScoredPrediction } from "../generated/bundle.ts";
import { type Box, edgeDistance } from "./geom.ts";

export type QuickFilter = "all" | "all-missed" | "local-beat-cloud" | "near-miss" | "retina-drift";

export const QUICK_FILTERS: ReadonlyArray<{ id: QuickFilter; label: string; help: string }> = [
  { id: "all", label: "All tasks", help: "Every task in the split." },
  {
    id: "all-missed",
    label: "All models missed",
    help: "Every shown model answered outside the target box (or gave no usable answer).",
  },
  {
    id: "local-beat-cloud",
    label: "Local beat cloud",
    help: "At least one local model hit the target and every shown cloud model missed it.",
  },
  {
    id: "near-miss",
    label: "Near-misses (<15 pt)",
    help: "At least one shown model landed outside the box but within 15 pt of its edge.",
  },
  {
    id: "retina-drift",
    label: "Retina scale drift",
    help:
      "A shown model missed, but its point would land within 8 pt of the box if scaled ×2 or ×½ " +
      "from the top-left corner: the classic logical-points vs physical-pixels mix-up.",
  },
];

export const NEAR_MISS_PT = 15;
export const DRIFT_TOL_PT = 8;

type Preds = Record<string, ScoredPrediction>;

/** True when the miss is explained by a 2x / 0.5x logical-vs-physical scale error. */
export function isScaleDrift(sample: Sample, p: ScoredPrediction): boolean {
  if (p.hit_box || !p.predicted_norm) return false;
  const { logical_w: w, logical_h: h } = sample.screen;
  const box = sample.target.bbox_logical as Box;
  const [nx, ny] = p.predicted_norm;
  return [2, 0.5].some((k) => edgeDistance(nx * w * k, ny * h * k, box) <= DRIFT_TOL_PT);
}

export function matchesQuickFilter(
  f: QuickFilter,
  sample: Sample,
  preds: Preds,
  models: readonly ModelSummary[],
): boolean {
  const shown = models.filter((m) => preds[m.model_id]);
  const get = (m: ModelSummary) => preds[m.model_id] as ScoredPrediction;
  switch (f) {
    case "all":
      return true;
    case "all-missed":
      return shown.length > 0 && shown.every((m) => !get(m).hit_box);
    case "local-beat-cloud": {
      const local = shown.filter((m) => m.local_private);
      const cloud = shown.filter((m) => !m.local_private);
      return (
        local.length > 0 &&
        cloud.length > 0 &&
        local.some((m) => get(m).hit_box) &&
        cloud.every((m) => !get(m).hit_box)
      );
    }
    case "near-miss":
      return shown.some((m) => {
        const d = get(m).miss_edge_pt;
        return !get(m).hit_box && d !== null && d < NEAR_MISS_PT;
      });
    case "retina-drift":
      return shown.some((m) => isScaleDrift(sample, get(m)));
  }
}

export function matchesSearch(sample: Sample, q: string): boolean {
  if (!q) return true;
  const hay = [
    sample.id,
    sample.instruction,
    sample.app_name,
    sample.target.label ?? "",
    sample.target.role,
    ...sample.tags,
  ]
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}
