# fixtures/

Deterministic macOS-style desktop scenes rendered in Chromium at **1470×956 pt, `deviceScaleFactor: 2`**
(2940×1912 px), with ground-truth boxes verified by hit-testing.

```bash
npm ci
npx playwright install chromium   # only on a machine without a matching Chromium
npm run render -- --scene spreadsheet --seeds 10001-10010 --themes light,dark --out out
npm test && npm run typecheck
```

Each render writes `out/<scene>/<theme>-s<seed>/screenshot.png` and `scene.json`. Package them with
`uv run retinaspot package-fixtures fixtures/out --out dataset/dev --split dev`, and inspect boxes with
`uv run retinaspot overlay dataset/dev/samples.jsonl`.

## Rules
* **Seeds are explicit** and determine every pixel. Seed ranges per split live in
  `harvester/python/seeds.py` (v1-eval 1–9999, dev 10000–99999, train-disjoint ≥ 1,000,000).
* **No network, no `Math.random`, no clock**: use `ctx.rng`; all icons are inline SVG.
* **Every proposed task is verified** in `src/capture.ts`: unique target, inside the screen, topmost at its
  centre (`elementFromPoint`) and at ≥ 90 % of a 5×5 probe grid. Failures land in `scene.json` → `rejected`.
* Visual tags (`icon-only`, `micro-target`, `dark-low-contrast`, …) are measured, not hand-assigned.
* Frozen `v1-eval` images must be rendered on macOS (font rendering differs on Linux); set
  `RETINASPOT_CHROMIUM` to pin a Chromium binary if needed.

## Layout
* `src/shell.ts` — wallpaper, notched menu bar (37 pt), windows with traffic lights.
* `src/capture.ts` — render, screenshot, hit-test/occlusion verification.
* `scenes/*.ts` — one file per scene; register in `scenes/index.ts`.
