# RetinaSpot — Progress & Handoff Log

Any session (local or cloud) should read this file first, then SPEC.md, AGENTS.md and CLAUDE.md, and update it before ending.

## Ownership (decided 2026-12-10)
* Claude owns **every** lane, including `atlas/` and `dataset/schema.json`. Antigravity is **not** working on this repo (it is used for Mantis, the user's model, which must never train on `v1-eval`).
* Schema changes are fine as long as `dataset/example-sample.json` stays valid and Python/TS types stay in sync.

## Done
* **M0** (`ea7fdde`): sample / prediction / atlas-bundle JSON schemas, `eval/coords.py` (triple-box Retina math), `eval/schema.py` validator, `retinaspot validate`, `tests/test_contracts.py`.
* **Tooling** (`6d95b09`): `uv.lock`, ruff clean, pytest. Check with `uv sync --extra dev && uv run pytest && uv run ruff check .`.
* **Fixtures engine** (`fixtures/`, 2026-12-12): strict TS + Playwright 1.63 (pinned to match the preinstalled Chromium). `npm test` (node:test) + `npm run typecheck`.
  * `src/shell.ts`: fake macOS desktop (wallpaper, 37 pt notched menu bar, traffic-light windows; background windows can expose targets via `targetPrefix`).
  * `src/capture.ts`: verifies every proposed task (unique id, on screen, visible, topmost at centre via `elementFromPoint`, >= 90% of a 5x5 probe grid over the central 60%), records rejection reasons, measures icon-only + WCAG contrast, asserts 2940x1912 PNG.
  * Six scenes: `spreadsheet`, `editor`, `chat`, `form` (overlay states: dropdown / date picker / modal / toast+cookie), `distractors` (repeated row actions, background window, context menu), `dashboard` (SVG bars/points, legend, pagination).
  * Renders verified byte-identical across reruns on the same machine.
* **Packaging** (`harvester/python/`): `tagger.py` (measured tags), `seeds.py` (split seed firewall: v1-eval 1-9999, dev 10000-99999, train-disjoint >= 1,000,000), `package_fixtures.py` (`retinaspot package-fixtures`), `overlay.py` (`retinaspot overlay`, debug boxes at physical scale).
* **Eval pipeline** (`eval/`): `prompt.py` (`rs-prompt-v1`), `parse.py` (JSON / click() / `<point>` / pairs / boxes; norm, norm1000, pixels, auto), `cache.py`, `runner.py` (`--max-usd` checked before every live call; paid adapters refuse to run uncapped; timeouts not cached), `metrics.py`, `atlas.py`, mock models `mock:oracle|jitter|retina-bug|messy`. CLI: `retinaspot eval / score / build-atlas-data`.
* **Claude adapter** (`eval/adapters/claude.py`, `images.py`): `anthropic:claude-opus-5-5|sonnet-5-5|haiku-5-5`. Resizes locally to Claude's high-res tier (2940x1912 -> 2380x1548, 4760 visual tokens) and sets `oversized_image: error` so the API never rescales; parses both fractions and Claude-native pixels (`norm_or_pixels`); `stop_reason: refusal` -> `refused` (no server-side fallbacks, so every answer is attributable); cost from `usage`; `max_cost_usd` = image tokens + prompt + `max_tokens` worst case. SDK errors stop the run (exit 4) with finished answers cached. Tested offline with a fake client. `api.anthropic.com` is reachable from cloud sessions (verified with a dummy key -> 401); a live run only needs `ANTHROPIC_API_KEY`.
* **Atlas** (`atlas/`, see its README): Vite + strict TS + Tailwind static app, all 4 SPEC views (Explore crosshair canvas with 4x loupe + zoom/pan + quick filters; Leaderboard with slice chips + model x tag delta heatmap; Frontier with Pareto + 3x3 drift maps; seeded speed-click Arena with share card). Types generated from the schemas (`npm test` fails if stale); Arena scorer cross-checked against `eval/metrics.py` on a real bundle. Model colors are fixed slots of a CVD-validated palette (`eval/models.py`). Verified in Chromium at 1440x900 and 390x844, light + dark, zero console errors.
* Schema changes: optional `sent_image_w/h` on predictions; atlas bundle `$ref` fixed to `sample.schema.json`.
* Smoke run (Linux, dev seeds 10001-10010, both themes): 1172 samples on 120 screens, all 8 taxonomy tags covered; full `eval -> score -> build-atlas-data` with all mocks works; second eval run is 100% cache hits.

## Quick reference
```bash
cd fixtures && npm ci && npm run render -- --scene all --seeds 10001-10010 --themes light,dark --out out && cd ..
uv run retinaspot package-fixtures fixtures/out --out dataset/dev --split dev
uv run retinaspot overlay dataset/dev/samples.jsonl          # visual box check
uv run retinaspot eval --model mock:jitter --split dev --max-usd 5
uv run retinaspot build-atlas-data --split dev --results results --out atlas/public/data
cd atlas && npm ci && npm run dev                            # Atlas on :5173
```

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
- [x] `uv` project setup, pytest + ruff green.
- [x] `fixtures/` TS project, seeded RNG, macOS desktop shell.
- [x] Dense spreadsheet scene.
- [x] `fixtures/src/capture.ts` hit-test + occlusion verification.
- [x] Python packager + debug overlay script.
- [x] Remaining scenes (editor, chat, form/modals, distractors, dashboard).
- [x] Mock adapter + `eval/score/build-atlas-data` end to end with caching.
- [x] Claude cloud adapter (offline-tested; live run needs a key).
- [ ] Google + OpenAI adapters (their API hosts are not in the cloud allowlist; docs for current image limits/coord formats must be checked first).
- [ ] Open question for v2: Claude is documented to be weaker with normalized coordinates than with pixels; v1 keeps the neutral fraction prompt (decision 3) but the parser accepts pixels.
- [ ] MLX adapter (needs the Mac): mlx-vlm Qwen2.5-VL 3B/7B 4-bit, UI-TARS 7B 4-bit, peak RAM via psutil.
- [ ] Swift harvester (needs the Mac): AX tree walk + CGWindowList z-order + ScreenCaptureKit, `AXUIElementCopyElementAtPosition` centre check, emits the same capture JSON as fixtures so `package-fixtures`-style packaging is reused.
- [ ] Render frozen v1-eval fixture images on macOS; v1 manifest with checksums; curated instruction review.
- [x] Atlas web app (`atlas/`), dev data only. Remaining for M4: re-verify with real model results, Share Card PNG export, deploy target (GitHub Pages?).
