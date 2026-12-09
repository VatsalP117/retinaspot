import { describe, expect, it } from "vitest";
import { edgeDistance, median, pickArenaSamples, scoreClick, summarize } from "./arena";
import { filterSamples, isEdgeTarget, matchesQuick } from "./filters";
import type { Bundle, ModelSummary, Sample, ScoredPrediction } from "./types";

function sample(id: string, box: [number, number, number, number], image = `images/${id}.webp`): Sample {
  const W = 1000;
  const H = 500;
  return {
    id, split: "dev", source: "playwright-fixture", app_family: "electron-web", app_name: "Gridline",
    theme: "dark", image_path: image, image_sha256: "a".repeat(64),
    screen: { logical_w: W, logical_h: H, physical_w: 2 * W, physical_h: 2 * H, scale_factor: 2 },
    instruction: `Click ${id}`,
    target: { role: "button", label: id, bbox_logical: box, bbox_physical: box.map((v) => v * 2) as typeof box,
      bbox_norm: [box[0] / W, box[1] / H, box[2] / W, box[3] / H], area_pt2: (box[2] - box[0]) * (box[3] - box[1]) },
    tags: ["icon-only"], metadata: { window_count: 1, fixture_seed: 1, captured_at: "2026-12-09T00:00:00Z" },
  };
}
const pred = (hit: boolean, miss: number | null, ms = 100): ScoredPrediction => ({
  predicted_norm: miss == null ? null : [0.5, 0.5], hit_box: hit, hit_tol_4pt: hit, hit_tol_8pt: hit,
  miss_edge_pt: hit ? 0 : miss, miss_center_pt: miss, miss_diag_pct: null, dx_pt: null, dy_pt: null,
  latency_ms: ms, parse_status: miss == null ? "parse_error" : "ok", raw_output: "",
});
const model = (id: string, local: boolean) => ({ model_id: id, display_name: id, local_private: local, color: "#338ced" }) as ModelSummary;

const bundle: Bundle = {
  schema_version: "1.0.0", dataset_version: "t", generated_at: "", models: [model("local", true), model("cloud", false)],
  samples: [sample("rs-v1-0001", [10, 10, 30, 30]), sample("rs-v1-0002", [480, 240, 520, 260]), sample("rs-v1-0003", [500, 250, 510, 260])],
  predictions_by_sample: {
    "rs-v1-0001": { local: pred(true, 0), cloud: pred(false, 40, 900) },
    "rs-v1-0002": { local: pred(false, 9), cloud: pred(false, 120) },
    "rs-v1-0003": { local: pred(true, 0), cloud: pred(true, 0) },
  },
};
const all = { query: "", tags: [], quick: null, missedBy: null, models: ["local", "cloud"] };

describe("quick filters", () => {
  it("edge targets use the 15% margin", () => {
    expect(isEdgeTarget(bundle.samples[0]!)).toBe(true);
    expect(isEdgeTarget(bundle.samples[1]!)).toBe(false);
  });
  it("classify samples", () => {
    const ids = (q: Parameters<typeof matchesQuick>[2]) =>
      bundle.samples.filter((s) => matchesQuick(bundle, s, q, bundle.models)).map((s) => s.id);
    expect(ids("all-missed")).toEqual(["rs-v1-0002"]);
    expect(ids("local-beat-cloud")).toEqual(["rs-v1-0001"]);
    expect(ids("near-miss")).toEqual(["rs-v1-0002"]);
    expect(ids("edge-drift")).toEqual(["rs-v1-0001"]);
  });
  it("deselected models do not count", () => {
    const f = { ...all, quick: "all-missed" as const, models: ["local"] };
    expect(filterSamples(bundle, f).map((s) => s.id)).toEqual(["rs-v1-0002"]);
  });
  it("missedBy and text query", () => {
    expect(filterSamples(bundle, { ...all, missedBy: "cloud" }).map((s) => s.id)).toEqual(["rs-v1-0001", "rs-v1-0002"]);
    expect(filterSamples(bundle, { ...all, query: "0003" }).map((s) => s.id)).toEqual(["rs-v1-0003"]);
  });
});

describe("arena", () => {
  it("edge distance and click scoring", () => {
    expect(edgeDistance([20, 20], [10, 10, 30, 30])).toBe(0);
    expect(edgeDistance([33, 34], [10, 10, 30, 30])).toBe(5);
    const s = bundle.samples[0]!;
    expect(scoreClick(s, { sampleId: s.id, point: [15, 15], reactionMs: 500 }).hit).toBe(true);
    expect(scoreClick(s, { sampleId: s.id, point: null, reactionMs: null }).missEdgePt).toBeNull();
  });
  it("picks distinct images deterministically", () => {
    const many = Array.from({ length: 30 }, (_, i) => sample(`rs-v1-${1000 + i}`, [0, 0, 5, 5], `images/${i % 12}.webp`));
    const a = pickArenaSamples(many, 42);
    expect(a).toEqual(pickArenaSamples(many, 42));
    expect(a).toHaveLength(10);
    expect(new Set(a.map((s) => s.image_path)).size).toBe(10);
  });
  it("summarizes you vs models on the same tasks", () => {
    const rounds = bundle.samples.map((s, i) => scoreClick(s, { sampleId: s.id, point: i ? [0, 0] : [20, 20], reactionMs: 400 + i * 100 }));
    const sum = summarize(bundle, bundle.samples, rounds);
    expect(sum.you.hits).toBe(1);
    expect(sum.you.medianMs).toBe(500);
    expect(sum.models.find((m) => m.id === "local")!.hits).toBe(2);
    expect(median([3, 1, 2, 4])).toBe(2.5);
  });
});
