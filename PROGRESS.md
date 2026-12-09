# RetinaSpot — Progress & Handoff Log

Any session (local or cloud) should read this file first, then SPEC.md, AGENTS.md and CLAUDE.md, and update it before ending.

## Ownership (decided 2026-12-10)
* Claude owns **every** lane, including `atlas/` and `dataset/schema.json`. Antigravity is **not** working on this repo (it is used for Mantis, the user's model, which must never train on `v1-eval`).
* Schema changes are fine as long as `dataset/example-sample.json` stays valid and Python/TS types stay in sync.

## Done
* **M0** (`ea7fdde`): sample / prediction / atlas-bundle JSON schemas, `eval/coords.py` (triple-box Retina math), `eval/schema.py` validator, `retinaspot validate`, `tests/test_contracts.py`.
* **Tooling** (`bf185cc`): `uv.lock`; `uv run pytest` and `uv run ruff check .` / `ruff format --check .` green.
* **Fixtures engine + spreadsheet scene** (`11b14ac`, `fixtures/`):
  * strict TS, Playwright pinned to **1.63.0** (matches the preinstalled Chromium in cloud containers), run via `tsx`; tests via `npm test` (node:test).
  * `src/rng.ts` seeded mulberry32 with `fork(label)` streams; scenes must draw all randomness from it. Theme never consumes RNG, so light/dark renders of a seed are twins (same layout + targets).
  * `src/shell.ts` fake macOS desktop: 37pt notched menu bar (notch 186pt centered), optional Dock, window chrome (28pt title bar, traffic lights, inactive windows grey). Shell contributes menu bar / Dock / traffic-light targets via `shellTargets()`.
  * `scenes/spreadsheet.ts` ("Gridline"): 24 cols, letter + field headers with 14pt filter chevrons, icon toolbar, formula bar, sheet tabs; seeded variants: Dock (60%), background "Standup Notes" window (45%, multi-window), open filter popover (40%, overlapping-modal, occludes cells).
  * `capture.ts`: `--scene <name|all> --seed 1..10 --theme light|dark|both --scale 1|2 --per-scene 12 --out out/ [--html]`. Verifies each candidate: unique, visible, box clipped by overflow ancestors (reject if <98% survives), not >25% of screen, **3×3 `elementFromPoint` hit-test** (all 9 points must hit the element). Asserts unique ids + instructions per render. Samples K verified targets per seed. Writes `<scene>-<theme>-s<seed>.{png,json}` manifests (format `retinaspot-fixture-render/1`).
  * Tests: byte-identical PNG across repeat renders; logical boxes identical at scale 1 and 2; PNG size == logical × scale.
* **Packager / tagger / overlay** (`a770141`, `harvester/python/`):
  * `retinaspot package-fixtures --in fixtures/out --out build/dataset-dev --split dev --start-index 1` → `samples.jsonl`, `images/`, `summary.json` (tag counts, renderer). Checks sha256 + PNG size; every record passes `validate_sample_record` (and jsonschema in tests).
  * Tagger: `icon-only` = no DOM text; `micro-target` = geometry; `multi-window` = window_count ≥ 2; `dark-low-contrast` = dark theme and WCAG ratio < 4.5 measured on the physical crop (0.1/99.9 luminance percentiles); `dense-grid` / `relative-spatial` / `overlapping-modal` are scene-asserted hints.
  * `retinaspot overlay build/dataset-dev/samples.jsonl --out build/overlays` draws `bbox_physical` boxes + crosshair + id, plus a `.overlay.txt` legend. Visually checked at 2×: aligned.
  * Schema: added optional `metadata.scene` and `metadata.target_ref`.

## Decisions for M1+
1. **Order:** fixtures code → mock-adapter `eval → score → build-atlas-data` pipeline → native Swift harvester (last; needs macOS).
2. **Fixture framing:** render at **1470×956 logical, `deviceScaleFactor: 2`** (physical 2940×1912) inside a fake macOS desktop (menu bar + window title bars), so web and native samples share screen geometry.
3. **Prompting:** one neutral, versioned prompt asking for a normalized point; the parser also accepts each model's documented native coordinate format (0–1000, absolute px on resized image, etc.). No other per-model prompt tuning.
4. **Image size:** send the full physical PNG; each adapter applies its provider's mandatory downscale and records the scale in the prediction.
5. **Native captures:** done later on a separate clean macOS user with dummy data; user grants Accessibility + Screen Recording.
6. **Tooling:** `uv` + `pytest` + `ruff` for Python (existing tests are `unittest` classes, which pytest runs fine); strict TypeScript + Playwright for fixtures.

## Environment constraints
* **Cloud (Linux) is fine for:** eval code, metrics, caching, CLI, cloud adapters, atlas, and writing/iterating fixture code.
* **Must be done on the user's Mac (M4 Air, 2× Retina + 1080p external):** Swift harvester (AXUIElement, ScreenCaptureKit), MLX local models, and **rendering the final frozen v1 fixture images** (Linux Chromium font rendering differs from macOS; dev renders on Linux are OK but not for the frozen split).

* **Scenes 2–6** (`0b33a06`, `1c8c950`, `fixtures/scenes/`), all inside the macOS shell, all registered in `scenes/index.ts`:
  * `editor` (Inkwell): 22pt tool rail, doc tabs with 12pt close ×, faint per-layer eye/lock icons, align grid, X/Y/W/H, optional color-picker popover.
  * `chat` (Relay): channels with unread badges / mute bells, DMs with presence dots, reactions, reply counts, hover action bar on one message, composer micro-buttons, optional thread pane.
  * `form` (Formwell): stepper, selects, radios, plan cards, segmented control, date field, checkboxes, toggles; seeded cookie banner / toast / open date picker / blocking modal (backdrop → everything underneath rejected by the hit-test).
  * `admin` (Roster): distractor layout: identical Edit/Remove per table row, identical toggles under sections, identical Configure buttons in a card grid; phrasing by label, ordinal or neighbor.
  * `kanban` (Tracklet): per-column +/… buttons, faint priority icons, assignee avatars, optional context menu and inactive background window.
  * `src/kit.ts` shared helpers (names, window layout, control CSS); `stratifiedSample` round-robins over hint groups per render.
  * 10 seeds × 6 scenes × 2 themes → 1,440 dev samples: relative-spatial 586, icon-only 618, micro-target 538, dense-grid 298, overlapping-modal 180, multi-window 144, dark-low-contrast 109.
* **Eval pipeline** (`a7c7fd0`, `eval/`):
  * `prompt.py` `rs-prompt-v1`; `parse.py` per-adapter native format (`norm`, `norm1000`, `pixels` of the sent image) + JSON / `x=,y=` / `<point>` / `(x, y)`; far-out-of-range → `parse_error` (format mismatch), slightly outside → `out_of_bounds`.
  * `adapters/base.py` contract (`PredictRequest` → `AdapterResult` with raw output + telemetry + `sent_image_size`); registry in `adapters/__init__.py`. Mocks: `mock:oracle` (100% sanity), `mock:jitter` (paid $0.0021/call, σ=7pt, 0–1000, ~5% prose/refusal), `mock:retina-bug` (logical pts emitted as 2× pixels → drift grows from origin).
  * `cache.py` raw results keyed by `(model_id, prompt_version, sample_id, image_sha256)`; parsing always re-runs on cached raw output.
  * `runner.py`: cache-first; checks adapter's worst-case cost before every live call; paid adapters refuse to run without `--max-usd`; `--max-usd` caps *live spend of this run* (cached results are free). Writes `results/<slug>/predictions.jsonl` + `run.json`.
  * `metrics.py` + `retinaspot score` (writes `summary.json`, prints slice deltas); `atlas.py` + `retinaspot build-atlas-data` (WebP images, bundle validated against `atlas-bundle.schema.json`).
  * Schema: optional `prediction.sent_image_size`.
  * More mocks: `mock:precise` (paid $0.012/click, σ=2.5pt, ~4.5 s, aims at a neighbor 25% of the time on relative-spatial) and `mock:menubar-offset` (local, 0–1000, every click ~37pt too high → uniform upward drift). `build-atlas-data` assigns the 8 categorical palette slots in fixed order (9th+ model → grey; fold into "Other" before that happens).
* **Atlas static app** (`atlas/`, M4 first pass): Vite + React 19 + strict TS + Tailwind 4, hash routing, `base: "./"` so `dist/` deploys anywhere; reads `data/bundle.json` (copy `build-atlas-data` output to `atlas/public/data/`, gitignored).
  * **Crosshair** (`#/explore`): search, quick filters (all missed / local beat cloud / near-miss < 15pt / Retina edge drift), tag chips, `?missedBy=<model>` and `?tag=`; canvas viewer with wheel/pinch zoom, drag pan, double-click fit, `z` zoom-to-target, `j/k` next/prev; crosshairs with leader lines to the GT box (white over black halo); hover card (miss, latency, raw output); 4× no-smoothing loupe; per-model toggles.
  * **Slices** (`#/leaderboard`): stat tiles, slice chips with counts, sortable table, Δ vs overall (▲▼ + sign, never colour alone).
  * **Frontier** (`#/frontier`): Hit@Box vs p50 latency (log), mark area ∝ $/1k, circle = local / diamond = cloud, direct labels with de-overlap, dashed Pareto step line, hover card, click → that model's misses, table view (default on phones); 3×3 drift vector small multiples (own scale by default, shared-scale toggle).
  * **Arena** (`#/arena?seed=N`): 10 seeded tasks in 30 s, timing from image load, 600 ms hit/miss feedback, results vs every model on the same tasks, canvas share card PNG + challenge link.
  * Model identity = palette colour + shape (`ModelKey`); light theme uses each slot's light step (`src/lib/colors.ts`).
  * Checks: `npm run typecheck`, `npm test` (vitest: filters, arena scoring), `npm run build`, `npm run smoke` (Playwright over `dist/`: every view × desktop 1440×900 / mobile 390×844 × dark / light, plays the arena, fails on console errors, failed requests or horizontal overflow; screenshots in `atlas/smoke-out/`, gitignored).

## Quick commands
```bash
uv sync --extra dev && uv run pytest && uv run ruff check .
cd fixtures && npm ci && npm run typecheck && npm test
npx tsx capture.ts --scene spreadsheet --seed 1..6 --theme both --out out   # in fixtures/
uv run retinaspot package-fixtures && uv run retinaspot validate build/dataset-dev/samples.jsonl
uv run retinaspot overlay build/dataset-dev/samples.jsonl
# eval -> score -> atlas on dev data (mock models, $0)
uv run retinaspot eval --model mock:oracle --samples build/dataset-dev/samples.jsonl --out build/results --cache-dir build/cache
uv run retinaspot eval --model mock:jitter --max-usd 5 --samples build/dataset-dev/samples.jsonl --out build/results --cache-dir build/cache
uv run retinaspot score --predictions build/results/mock_jitter/predictions.jsonl --samples build/dataset-dev/samples.jsonl
uv run retinaspot build-atlas-data --results build/results --samples build/dataset-dev/samples.jsonl --out atlas/public/data --dataset-version dev
cd atlas && npm ci && npm run typecheck && npm test && npm run build && npm run smoke   # npm run dev for local browsing
```

## Open notes / known gaps
* `dark-low-contrast` is now ~8% of samples (faint layer icons, muted rows, priority glyphs, inactive windows).
* Scenes deliberately let content run off the window edge (last kanban column, spreadsheet columns); the clip check rejects those targets.
* `build-atlas-data` WebP export takes ~40 s for 120 full-res screenshots.
* Instruction uniqueness is enforced on strings only; scene authors still own semantic unambiguity (e.g. no two elements that both match "sort descending" without qualifying where).
* Light/dark twins of a seed share targets — decide at M2 freeze whether v1-eval keeps both or one theme per seed.
* `captured_at` defaults to now; pass `--captured-at` for fully reproducible manifests.

## Next steps
- [ ] Cloud adapters (Claude, Gemini, GPT): need API keys in the environment; each must declare its coord format, provider downscale (`sent_image_size`), pricing for `estimate_max_cost_usd`, and map refusals/timeouts to `status_override`.
- [ ] On the Mac: MLX adapter (Qwen2.5-VL / UI-TARS, peak RAM via psutil), local smoke test of eval → score → atlas, Swift harvester (AXUIElement + ScreenCaptureKit) + Python quality gate for native captures.
- [x] `atlas/` static app first pass (all four views) on the mock bundle.
- [ ] Atlas follow-ups: bundle is ~1.3 MB JSON + WebP for 576 samples; split per-sample predictions into lazy chunks before v1 scale. Add a "copy permalink" for the selected task (`?id=`) and an OG image. Arena on phones is hard for micro targets (by design, but consider pinch-zoom).
- [ ] M2 curation: decide twins policy, pick seed ranges for `v1-eval` vs `train-disjoint`, render frozen images on the Mac, checksum manifest.
