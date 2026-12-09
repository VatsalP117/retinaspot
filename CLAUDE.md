# CLAUDE.md — Claude Code Guide for RetinaSpot

Start by reading [SPEC.md](SPEC.md) and [AGENTS.md](AGENTS.md).

## Your Primary Ownership Lanes
You are the primary systems, data-pipeline, and evaluation engineer on **RetinaSpot**:
1. **`harvester/`** — Native macOS Swift CLI (`AXUIElement`, `CGWindowListCopyWindowInfo`, `ScreenCaptureKit`) + Python quality gate (hit-test & z-order occlusion verification, Retina coordinate normalization, PII scrubber, taxonomy auto-tagger).
2. **`fixtures/`** — Deterministic Playwright/Chromium local desktop & SaaS scenes rendered at `deviceScaleFactor: 2` (dense spreadsheet, icon-heavy toolbar, chat workspace, multi-step form, modals, distractor layouts) with exact DOM hitbox & occlusion verification.
3. **`eval/`** — Reproducible Python CLI (`retinaspot eval`, `retinaspot score`, `retinaspot build-atlas-data`), pluggable Cloud + Apple Silicon MLX adapters, disk response caching, `--max-usd` cost guardrails, and spatial forensics metrics (Hit@Box, edge/center miss distance, 3×3 screen drift vectors, latency p50/p95, cost/1k clicks, peak local RAM).

*(Update 2026-12-10: Antigravity is not working on this repo. Claude also owns `atlas/` and `dataset/schema.json`. See [PROGRESS.md](PROGRESS.md) for current state, decisions, and next steps; read it first and update it before ending a session.)*

## Critical Technical Invariants
* **HiDPI / Retina Math:** macOS `AXFrame` and `CGWindowBounds` use **logical points**; `ScreenCaptureKit` PNGs use **physical pixels** (`logical * scale_factor`). Always test on both `scale_factor = 2.0` (built-in M4 Retina) and `1.0` (external monitor) and write unit tests covering coordinate transforms and edge clamping.
* **No Stale / Occluded Boxes:** Every captured element must pass center-point hit-testing and z-order occlusion filtering so ground-truth boxes are trustworthy. Include a debug script that draws boxes onto captured screenshots for rapid visual spot-checks.
* **Deterministic Fixtures:** Every Playwright fixture must take an explicit `--seed` and `--theme` (`light | dark`) so `v1-eval` is 100% reproducible, and future training data can use strictly disjoint seeds.
* **Zero Duplicate Cloud Spend:** Cache every raw model response in `eval/cache/` keyed by `(model_id, prompt_version, sample_id, image_sha256)`. Never require live API calls to re-run metrics or regenerate Atlas JSON.
* **Local MLX First for Smoke Tests:** Validate the full `eval → score → build-atlas-data` pipeline end-to-end with a mock adapter and a local MLX model on the M4 Air before running paid cloud API passes.

## Working Style
* Prefer clean, modular Python (`uv` + `pytest` + `ruff`), strict TypeScript for Playwright fixtures, and minimal zero-dependency Swift for macOS system hooks.
* Write tests alongside coordinate math, occlusion filtering, parser edge cases, and spatial metrics.
* Keep `dataset/schema.json` strictly in sync with Python/TypeScript types.
