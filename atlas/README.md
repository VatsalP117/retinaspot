# RetinaSpot Atlas

Static web app (Vite + strict TypeScript + Tailwind, no UI framework, no backend) that reads
`public/data/bundle.json` and `public/data/images/*.webp`. Both are generated, never committed.

```bash
# 1. Build the data bundle from cached eval results (no model calls, $0):
uv run retinaspot build-atlas-data --split dev --results results --out atlas/public/data

# 2. Run / build the site:
cd atlas
npm ci
npm run dev        # http://localhost:5173
npm run build      # -> dist/ (relative base: deploy to any static host or subpath)
npm test           # schema/type sync check + unit tests
```

## Views

| Route | What it shows |
|---|---|
| `#/explore` | Crosshair overlay: screenshot, ground-truth box, one crosshair per model with a leader line to the box edge, 4× loupe, wheel/drag zoom (double-click toggles), hover telemetry, raw outputs. Quick filters: all models missed, local beat cloud, near-misses (<15 pt), Retina scale drift. Keys: `j`/`k` next/previous, `z` zoom to target, `f` fit. |
| `#/leaderboard` | Sortable metrics table with tag chips (overall → slice and Δ), plus a model × tag heatmap of Hit@Box change vs overall (diverging, grey midpoint). |
| `#/frontier` | Accuracy vs median latency (log x), circles = cloud sized by cost/1k, diamonds = local, dashed Pareto frontier; 3×3 drift-vector maps at true screen scale. |
| `#/arena` | 10-task speed-click challenge scored with the same rules as the models (seeded and replayable via `?seed=`), ending in a share card. |

All state is in the URL hash (`#/explore?id=rs-v1-0042&f=near-miss&tag=micro-target`), so
any view can be linked.

## Contracts

* `src/generated/bundle.ts` is generated from `dataset/atlas-bundle.schema.json` +
  `dataset/schema.json` by `npm run gen:types`; `npm test` fails if it is stale.
* Arena clicks are scored by `src/lib/geom.ts`, which mirrors `eval/metrics.py`; a test
  re-scores every prediction in a local bundle and checks it agrees with the Python scorer.
* Model colors come from the bundle (`eval/models.py` assigns each model a fixed slot of the
  validated categorical palette); `src/lib/colors.ts` maps each slot to its dark-mode step.
