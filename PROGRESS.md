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

## Quick commands
```bash
uv sync --extra dev && uv run pytest && uv run ruff check .
cd fixtures && npm ci && npm run typecheck && npm test
npx tsx capture.ts --scene spreadsheet --seed 1..6 --theme both --out out   # in fixtures/
uv run retinaspot package-fixtures && uv run retinaspot validate build/dataset-dev/samples.jsonl
uv run retinaspot overlay build/dataset-dev/samples.jsonl
```

## Open notes / known gaps
* `dark-low-contrast` is rare in the spreadsheet scene (dark palette is fairly high-contrast); later scenes should include deliberately subtle dark icons/borders.
* `micro-target` mostly comes from chevrons and traffic lights; toolbar buttons are 26×24pt (just above the 24×24 threshold). Icon toolbar scene should go to 16–22pt controls.
* Instruction uniqueness is enforced on strings only; scene authors still own semantic unambiguity (e.g. no two elements that both match "sort descending" without qualifying where).
* Light/dark twins of a seed share targets — decide at M2 freeze whether v1-eval keeps both or one theme per seed.
* `captured_at` defaults to now; pass `--captured-at` for fully reproducible manifests.

## Next steps
- [ ] Remaining scenes: icon toolbar, chat workspace, multi-step form, modals/overlaps, distractor layouts.
- [ ] Mock adapter + `retinaspot eval/score/build-atlas-data` end to end with caching keyed by `(model_id, prompt_version, sample_id, image_sha256)`.
