# RetinaSpot — Progress & Handoff Log

Any session (local or cloud) should read this file first, then SPEC.md, AGENTS.md and CLAUDE.md, and update it before ending.

## Ownership (decided 2026-12-10)
* Claude owns **every** lane, including `atlas/` and `dataset/schema.json`. Antigravity is **not** working on this repo (it is used for Mantis, the user's model, which must never train on `v1-eval`).
* Schema changes are fine as long as `dataset/example-sample.json` stays valid and Python/TS types stay in sync.

## Done
* **M0** (`ea7fdde`): sample / prediction / atlas-bundle JSON schemas, `eval/coords.py` (triple-box Retina math), `eval/schema.py` validator, `retinaspot validate`, `tests/test_contracts.py`.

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

## Next steps
- [ ] `uv` project setup (`uv sync --extra dev`), pytest + ruff green; README test command → pytest.
- [ ] `fixtures/` TS project: Playwright, `--seed`, `--theme light|dark`, seeded RNG, macOS desktop chrome shell.
- [ ] First scene: dense spreadsheet (20+ columns, sort/filter chevrons, toolbar icons).
- [ ] `fixtures/capture.ts`: DOM hitbox extraction + center-point `elementFromPoint` hit-test + occlusion check, emit logical boxes.
- [ ] Python packager: fixture output → schema-valid sample records (triple boxes, auto-tags) + debug overlay PNG script.
- [ ] Remaining scenes: icon toolbar, chat workspace, multi-step form, modals/overlaps, distractor layouts.
- [ ] Mock adapter + `retinaspot eval/score/build-atlas-data` end to end with caching keyed by `(model_id, prompt_version, sample_id, image_sha256)`.
