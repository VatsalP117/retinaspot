/** Mirrors dataset/atlas-bundle.schema.json and dataset/schema.json. Keep in sync. */

export type BBox = [number, number, number, number];
export type ParseStatus = "ok" | "out_of_bounds" | "parse_error" | "refused" | "timeout";

export const TAGS = [
  "icon-only",
  "micro-target",
  "dense-grid",
  "relative-spatial",
  "overlapping-modal",
  "dark-low-contrast",
  "native-appkit",
  "electron-web",
  "multi-window",
] as const;
export type Tag = (typeof TAGS)[number];

export interface Screen {
  logical_w: number;
  logical_h: number;
  physical_w: number;
  physical_h: number;
  scale_factor: number;
  origin_x?: number;
  origin_y?: number;
}

export interface Sample {
  id: string;
  split: "v1-eval" | "dev" | "train-disjoint";
  source: "native-macos" | "playwright-fixture";
  app_family: "native-appkit" | "electron-web";
  app_name: string;
  theme: "dark" | "light";
  image_path: string;
  image_sha256: string;
  screen: Screen;
  instruction: string;
  target: {
    role: string;
    label: string | null;
    bbox_logical: BBox;
    bbox_physical: BBox;
    bbox_norm: BBox;
    area_pt2: number;
  };
  tags: Tag[];
  metadata: {
    window_count: number;
    fixture_seed: number | string | null;
    captured_at: string;
    scene?: string;
    target_ref?: string;
  };
}

export interface SliceMetrics {
  count: number;
  hit_box_pct: number;
  hit_tol_4pt_pct: number;
  hit_tol_8pt_pct: number;
  median_miss_edge_pt: number | null;
  p90_miss_edge_pt: number | null;
  median_miss_center_pt: number | null;
  median_miss_diag_pct: number | null;
  mean_dx_pt: number | null;
  mean_dy_pt: number | null;
  parse_failure_pct: number;
}

export interface DriftCell {
  row: number;
  col: number;
  count: number;
  mean_dx_pt: number | null;
  mean_dy_pt: number | null;
}

export interface ModelSummary {
  model_id: string;
  display_name: string;
  provider: string;
  local_private: boolean;
  color: string;
  latency_p50_ms: number;
  latency_p95_ms: number;
  latency_mean_ms: number;
  cost_per_1k_clicks_usd: number | null;
  peak_ram_mb: number | null;
  overall: SliceMetrics;
  slices: Record<string, SliceMetrics>;
  drift_grid_3x3: DriftCell[];
}

export interface ScoredPrediction {
  predicted_norm: [number, number] | null;
  hit_box: boolean;
  hit_tol_4pt: boolean;
  hit_tol_8pt: boolean;
  miss_edge_pt: number | null;
  miss_center_pt: number | null;
  miss_diag_pct: number | null;
  dx_pt: number | null;
  dy_pt: number | null;
  latency_ms: number;
  parse_status: ParseStatus;
  raw_output: string;
}

export interface Bundle {
  schema_version: "1.0.0";
  dataset_version: string;
  generated_at: string;
  models: ModelSummary[];
  samples: Sample[];
  predictions_by_sample: Record<string, Record<string, ScoredPrediction>>;
}
