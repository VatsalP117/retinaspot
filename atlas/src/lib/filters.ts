import type { Bundle, ModelSummary, Sample, ScoredPrediction, Tag } from "./types";

export type QuickFilter = "all-missed" | "local-beat-cloud" | "near-miss" | "edge-drift";

export const QUICK_FILTERS: { id: QuickFilter; label: string; hint: string }[] = [
  { id: "all-missed", label: "All models missed", hint: "No selected model clicked inside the box" },
  { id: "local-beat-cloud", label: "Local beat cloud", hint: "A local model hit; every cloud model missed" },
  { id: "near-miss", label: "Near-misses < 15 pt", hint: "A selected model missed by under 15 pt" },
  { id: "edge-drift", label: "Retina edge drift", hint: "Target in the outer 15% of the screen and a model missed" },
];

/** Screen-edge margin (fraction of each dimension) for the edge-drift filter. */
export const EDGE_MARGIN = 0.15;

export interface FilterState {
  query: string;
  tags: Tag[];
  quick: QuickFilter | null;
  /** Restrict to samples a given model missed (Pareto click-through). */
  missedBy: string | null;
  models: string[];
}

function preds(bundle: Bundle, s: Sample, models: ModelSummary[]): ScoredPrediction[] {
  const by = bundle.predictions_by_sample[s.id] ?? {};
  return models.map((m) => by[m.model_id]).filter((p): p is ScoredPrediction => p !== undefined);
}

export function isEdgeTarget(s: Sample): boolean {
  const [x1, y1, x2, y2] = s.target.bbox_norm;
  return x1 < EDGE_MARGIN || y1 < EDGE_MARGIN || x2 > 1 - EDGE_MARGIN || y2 > 1 - EDGE_MARGIN;
}

export function matchesQuick(bundle: Bundle, s: Sample, q: QuickFilter, models: ModelSummary[]): boolean {
  const ps = preds(bundle, s, models);
  if (ps.length === 0) return false;
  switch (q) {
    case "all-missed":
      return ps.every((p) => !p.hit_box);
    case "local-beat-cloud": {
      const by = bundle.predictions_by_sample[s.id] ?? {};
      const local = models.filter((m) => m.local_private).map((m) => by[m.model_id]);
      const cloud = models.filter((m) => !m.local_private).map((m) => by[m.model_id]);
      if (!local.length || !cloud.length) return false;
      return local.some((p) => p?.hit_box) && cloud.every((p) => !p?.hit_box);
    }
    case "near-miss":
      return ps.some((p) => !p.hit_box && p.miss_edge_pt != null && p.miss_edge_pt < 15);
    case "edge-drift":
      return isEdgeTarget(s) && ps.some((p) => !p.hit_box);
  }
}

export function filterSamples(bundle: Bundle, f: FilterState): Sample[] {
  const models = bundle.models.filter((m) => f.models.includes(m.model_id));
  const q = f.query.trim().toLowerCase();
  return bundle.samples.filter((s) => {
    if (f.tags.length && !f.tags.every((t) => s.tags.includes(t))) return false;
    if (q && !`${s.id} ${s.instruction} ${s.app_name} ${s.target.label ?? ""}`.toLowerCase().includes(q)) return false;
    if (f.missedBy && bundle.predictions_by_sample[s.id]?.[f.missedBy]?.hit_box !== false) return false;
    if (f.quick && !matchesQuick(bundle, s, f.quick, models)) return false;
    return true;
  });
}
