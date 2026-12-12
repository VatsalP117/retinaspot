import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import type { RetinaSpotAtlasDataBundle, Sample, ScoredPrediction } from "../src/generated/bundle.ts";
import { humanLine, pickRound, rank, scoreAttempt } from "../src/lib/arena.ts";
import { seriesColor } from "../src/lib/colors.ts";
import { isScaleDrift, matchesQuickFilter, matchesSearch } from "../src/lib/filters.ts";
import { edgeDistance, nearestOnBox } from "../src/lib/geom.ts";
import { paretoFrontier } from "../src/lib/pareto.ts";
import { logDomain, logScale, niceTicks } from "../src/lib/scales.ts";
import { median, quantile } from "../src/lib/stats.ts";

const sample = (over: Partial<Sample> = {}): Sample =>
  ({
    id: "rs-v1-0001",
    split: "dev",
    source: "playwright-fixture",
    app_family: "electron-web",
    app_name: "Tabulate",
    theme: "dark",
    image_path: "images/x.webp",
    image_sha256: "0".repeat(64),
    screen: { logical_w: 1470, logical_h: 956, physical_w: 2940, physical_h: 1912, scale_factor: 2 },
    instruction: "Bold the selection",
    target: {
      role: "button",
      label: "Bold",
      bbox_logical: [100, 200, 120, 220],
      bbox_physical: [200, 400, 240, 440],
      bbox_norm: [100 / 1470, 200 / 956, 120 / 1470, 220 / 956],
      area_pt2: 400,
    },
    tags: ["icon-only", "micro-target"],
    metadata: { window_count: 1 },
    ...over,
  }) as Sample;

const pred = (over: Partial<ScoredPrediction>): ScoredPrediction => ({
  predicted_norm: null,
  hit_box: false,
  hit_tol_4pt: false,
  hit_tol_8pt: false,
  miss_edge_pt: null,
  miss_center_pt: null,
  miss_diag_pct: null,
  dx_pt: null,
  dy_pt: null,
  latency_ms: 100,
  parse_status: "ok",
  raw_output: "",
  ...over,
});

test("edge distance matches eval/metrics.py conventions", () => {
  const box = [10, 10, 20, 20] as const;
  assert.equal(edgeDistance(15, 15, box), 0);
  assert.equal(edgeDistance(10, 20, box), 0); // edges count as inside
  assert.equal(edgeDistance(23, 24, box), 5);
  assert.deepEqual(nearestOnBox(0, 15, box), [10, 15]);
});

test("scale-drift detector catches a logical/physical mix-up, not plain misses", () => {
  const s = sample();
  // Target centre (110, 210) pt; a model that halved its answer clicks ~(55, 105).
  const halved = pred({ predicted_norm: [55 / 1470, 105 / 956], miss_edge_pt: 100 });
  const doubled = pred({ predicted_norm: [220 / 1470, 420 / 956], miss_edge_pt: 200 });
  const random = pred({ predicted_norm: [0.8, 0.8], miss_edge_pt: 900 });
  assert.equal(isScaleDrift(s, halved), true);
  assert.equal(isScaleDrift(s, doubled), true);
  assert.equal(isScaleDrift(s, random), false);
  assert.equal(isScaleDrift(s, pred({ hit_box: true, predicted_norm: [0.07, 0.22] })), false);
});

test("quick filters", () => {
  const s = sample();
  const models = [
    { model_id: "local", local_private: true },
    { model_id: "cloud", local_private: false },
  ] as never[];
  const hit = pred({ hit_box: true, predicted_norm: [0.07, 0.22], miss_edge_pt: 0 });
  const near = pred({ predicted_norm: [0.1, 0.22], miss_edge_pt: 9 });
  assert.equal(matchesQuickFilter("local-beat-cloud", s, { local: hit, cloud: near }, models), true);
  assert.equal(matchesQuickFilter("local-beat-cloud", s, { local: near, cloud: hit }, models), false);
  assert.equal(matchesQuickFilter("all-missed", s, { local: near, cloud: near }, models), true);
  assert.equal(matchesQuickFilter("near-miss", s, { local: hit, cloud: near }, models), true);
  assert.equal(matchesQuickFilter("near-miss", s, { local: hit, cloud: hit }, models), false);
  assert.equal(matchesSearch(s, "bold micro"), true);
  assert.equal(matchesSearch(s, "italic"), false);
});

test("pareto frontier keeps only non-dominated points", () => {
  const f = paretoFrontier([
    { id: "a", latency: 100, accuracy: 50 },
    { id: "b", latency: 200, accuracy: 40 }, // dominated by a
    { id: "c", latency: 300, accuracy: 80 },
    { id: "d", latency: 50, accuracy: 20 },
  ]);
  assert.deepEqual(
    f.map((p) => p.id),
    ["d", "a", "c"],
  );
});

test("scales and stats", () => {
  assert.deepEqual(niceTicks(0, 100, 5), [0, 20, 40, 60, 80, 100]);
  const [lo, hi] = logDomain([120, 2400]);
  assert.ok(lo <= 120 * 0.8 && hi >= 2400 * 1.25);
  const x = logScale(100, 10000, 0, 200);
  assert.equal(x(1000), 100);
  assert.deepEqual(x.ticks, [100, 200, 500, 1000, 2000, 5000, 10000]);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
  assert.equal(median([]), null);
});

test("dark mode picks the validated dark step of the same slot", () => {
  assert.equal(seriesColor("#257DE0", "dark"), "#338ced");
  assert.equal(seriesColor("#257de0", "light"), "#257de0");
  assert.equal(seriesColor("#123456", "dark"), "#123456");
});

test("arena rounds are seed-deterministic, unique, and spread across apps", () => {
  const apps = ["A", "B", "C", "D"];
  const samples = Array.from({ length: 60 }, (_, i) => sample({ id: `rs-v1-${String(i).padStart(4, "0")}`, app_name: apps[i % 4] as string }));
  const r1 = pickRound(samples, 42).map((s) => s.id);
  assert.deepEqual(r1, pickRound(samples, 42).map((s) => s.id));
  assert.notDeepEqual(r1, pickRound(samples, 43).map((s) => s.id));
  assert.equal(new Set(r1).size, 10);
  const perApp = new Map<string, number>();
  for (const s of pickRound(samples, 42)) perApp.set(s.app_name, (perApp.get(s.app_name) ?? 0) + 1);
  assert.ok(Math.max(...perApp.values()) - Math.min(...perApp.values()) <= 1);
});

test("arena scoring and ranking", () => {
  const s = sample();
  const attempts = [
    scoreAttempt(s, [110, 210], 900),
    scoreAttempt(s, [130, 210], 1100), // 10 pt right of the box
    scoreAttempt(s, null, null),
  ];
  assert.deepEqual(
    attempts.map((a) => [a.hit, a.edgePt]),
    [
      [true, 0],
      [false, 10],
      [false, null],
    ],
  );
  const you = humanLine(attempts);
  assert.equal(you.hits, 1);
  assert.equal(you.medianMs, 1000);
  assert.equal(you.medianMissPt, 10);
  const ranked = rank([you, { ...you, id: "m", hits: 1, medianMs: 500 }]);
  assert.equal(ranked[0]?.id, "m");
});

// Cross-check against the Python scorer on a real bundle when one has been built.
const BUNDLE = new URL("../public/data/bundle.json", import.meta.url);
test("arena scorer agrees with eval/metrics.py on real predictions", { skip: !existsSync(BUNDLE) }, () => {
  const b = JSON.parse(readFileSync(BUNDLE, "utf8")) as RetinaSpotAtlasDataBundle;
  let checked = 0;
  for (const s of b.samples) {
    for (const p of Object.values(b.predictions_by_sample[s.id] ?? {})) {
      if (!p.predicted_norm) continue;
      const [nx, ny] = p.predicted_norm;
      const a = scoreAttempt(s, [nx * s.screen.logical_w, ny * s.screen.logical_h], 0);
      assert.equal(a.hit, p.hit_box, s.id);
      assert.ok(Math.abs((a.edgePt ?? 0) - (p.miss_edge_pt ?? 0)) < 0.01, s.id);
      checked++;
    }
  }
  assert.ok(checked > 100);
});
