# RetinaSpot — North Star Specification (`v1.0`)

> **RetinaSpot:** The open, reproducible **macOS Retina GUI Grounding Benchmark** & interactive **Failure-Mode Atlas**—exposing not just *whether* frontier Vision-Language Models hit a UI element, but *where, how fast, how cheaply, and why* they miss on real macOS displays.

---

## 1. Thesis & Why RetinaSpot Exists

Current GUI grounding benchmarks leave three major blind spots:
1. **Static single-number tables:** Datasets like ScreenSpot / ScreenSpot-v2 / ScreenSpot-Pro reduce complex visual failures to one static accuracy number in a paper table. Developers cannot inspect *where* or *why* models miss.
2. **Linux/VM bias, not real macOS:** Heavy benchmarks like OSWorld run inside Ubuntu Docker containers (LibreOffice, GIMP) and miss real-world macOS failure modes: **2× Retina HiDPI coordinate scaling**, Menu Bar & Notch geometry, native AppKit/SwiftUI controls, Electron apps (Slack/VS Code/Linear-style layouts), floating popovers, Dark Mode low-contrast icons, and cluttered multi-window stacks.
3. **Missing Pareto frontier:** Everyday computer use is governed by **Accuracy vs. Latency (ms) vs. Cost vs. Local RAM/Privacy**—not accuracy alone. A model that scores 92% at 4,500ms and \$0.01/click is unusable for instant local UI interaction compared to a `<300ms`, `<1.5GB` local model.

**RetinaSpot solves all three** by combining:
* A native macOS ground-truth capture & deterministic fixture pipeline (`harvester/` + `fixtures/`)
* A reproducible spatial-forensics evaluation CLI (`eval/`)
* A high-craft, static-deployable interactive **Failure-Mode Atlas & "Human vs. VLM" Speed-Click Arena** (`atlas/`)

---

## 2. Architecture & Repository Layout

```text
retinaspot/
├── AGENTS.md                 # Shared engineering & multi-agent contract
├── CLAUDE.md                 # Claude Code workflow & ownership instructions
├── SPEC.md                   # This specification
├── .gitignore
├── harvester/                # Pillar 1: Native macOS AXUIElement + ScreenCaptureKit capture & verifier
│   ├── swift/                # Native macOS Accessibility + Window Z-order + ScreenCaptureKit helper CLI
│   └── python/               # Quality gate, occlusion/PII verifier, taxonomy auto-tagger, dataset packager
├── fixtures/                 # Pillar 2: Deterministic local Playwright/Chromium UI scenes (Light/Dark, 1x/2x)
│   ├── scenes/               # Dense spreadsheet, SaaS dashboard, icon toolbar, chat UI, multi-step form, modals
│   └── capture.ts            # Pixel-accurate DOM hitbox extractor with visibility & occlusion verification
├── dataset/                  # Versioned benchmark manifest & schema (images stored via HF Hub / Git LFS)
│   ├── schema.json           # JSON Schema for RetinaSpot sample records
│   └── v1/                   # Frozen v1-eval manifest (checksums, splits, taxonomy stats)
├── eval/                     # Pillar 3: Reproducible CLI (`retinaspot eval`) & spatial forensics engine
│   ├── adapters/             # Cloud VLMs (Claude, Gemini, GPT) + Local Apple Silicon MLX (Qwen-VL, UI-TARS, etc.)
│   ├── metrics.py            # Hit@Box, miss distance (pt/px), quadrant drift vectors, latency, cost, peak RAM
│   └── cache/                # Gitignored disk cache for raw API/local predictions (zero duplicate spend)
├── results/                  # Public, PR-submittable verified model outputs (`results/<model-id>/`)
└── atlas/                    # Pillar 4: Interactive Failure-Mode Atlas + Human vs. VLM Speed-Click Arena (Web App)
    └── ...                   # Next.js / TypeScript / Canvas static-exportable app
```

---

## 3. Pillar 1 — Native macOS Ground-Truth Harvester (`harvester/`)

Manual bounding-box annotation is slow, noisy, and drifts across HiDPI displays. RetinaSpot harvests **pixel-exact ground truth directly from macOS**.

### 3.1 Capture Engine (Native Swift CLI + Python Orchestrator)
* **Screenshot capture:** Uses macOS `ScreenCaptureKit` (fallback `CGWindowListCreateImage`) at true native Retina backing resolution while recording display metadata:
  * Logical screen size (`logical_w`, `logical_h` in macOS points)
  * Physical backing resolution (`physical_w`, `physical_h` in pixels)
  * Exact `scale_factor` (e.g., `2.0` on M4 Air Retina, `1.0` on external 1080p)
  * Display origin offset (supports primary + secondary monitors cleanly)
* **Accessibility Tree (`AXUIElement`) & Window Z-Order:**
  * Queries the frontmost and visible windows via `CGWindowListCopyWindowInfo` (front-to-back z-order).
  * Walks `AXUIElement` nodes to collect `AXRole`, `AXSubrole`, `AXTitle`, `AXDescription`, `AXHelp`, `AXFrame`, `AXEnabled`, and interactive actionability (`AXPress`, `AXPick`, `AXConfirm`, `AXIncrement`, etc.).
* **Coordinate Contract (Single Source of Truth):**
  * All bounding boxes are stored in **three canonical coordinate spaces** to eliminate silent Retina conversion bugs:
    1. `bbox_logical`: `[x1, y1, x2, y2]` in macOS logical points (origin top-left of captured screen)
    2. `bbox_physical`: `[x1, y1, x2, y2]` in image pixels (`logical * scale_factor`)
    3. `bbox_norm`: `[x1, y1, x2, y2]` normalized floats in `[0.0, 1.0]`
  * Every harvested sample runs an automated **Hit-Test & Occlusion Check**:
    * Reject zero-area, off-screen, or full-window wrapper boxes.
    * Reject elements occluded by higher z-order windows, sheets, or popovers.
    * Reject elements failing `AXUIElementCopyElementAtPosition` center-point verification (eliminates stale/phantom AX rects).
* **PII & Hygiene Gate:**
  * Native macOS captures run strictly against clean, synthetic/guest accounts or curated dummy data (clean Finder folder trees, System Settings, fresh Calendar/Notes/Calculator/Preview states).
  * Automated regex/OCR safety pass flags any accidental personal emails, usernames, tokens, or notifications before a sample can enter `dataset/v1/`.

---

## 4. Pillar 2 — Deterministic Fixtures & `RetinaSpot-v1` Dataset (`fixtures/`, `dataset/`)

To cover dense modern desktop apps (Electron/Chromium/SaaS workflows) with **100% reproducibility and zero copyright/PII risk**, RetinaSpot pairs native macOS captures with deterministic local Playwright/Chromium desktop scenes rendered at real macOS 2× Retina DPR.

### 4.1 Target `RetinaSpot-v1` Composition (300–500 Curated Tasks)
* **~40% Native macOS Apps (AppKit / SwiftUI):**
  * Finder (sidebar, toolbar icons, column/list views, Quick Actions, inspector)
  * System Settings (deep toggles, search, segmented controls, popups)
  * Menu Bar, Notification/Control Center-style popovers, Calculator, Notes, Calendar, Preview
  * Both **Light Mode** and **Dark Mode**, single-window and **multi-window cluttered** states
* **~60% Deterministic Local Web / Electron-Style Scenes (Playwright at `deviceScaleFactor: 2`):**
  * **Dense Spreadsheet / Data Grid:** 20+ columns, tiny sort/filter chevrons, cell selection, toolbar icons
  * **Icon-Heavy Workspace / Editor Toolbar:** Compact icon-only controls (`16×16`–`24×24 pt`) without text labels
  * **Chat / Collaboration App (Slack/Linear-style):** Channel list, message hover actions, mute/thread/reaction micro-buttons
  * **Complex Multi-Step Form / Dashboard:** Dropdowns, radio groups, checkboxes, date pickers, nested modals, overlapping cookie/toast banners
  * **Ambiguous Distractor Layouts:** Multiple identical buttons (`Edit`, `Delete`, `Copy`, `Toggle`) requiring spatial/row disambiguation

### 4.2 Difficulty Taxonomy (Auto-Tagged per Sample)
Every task carries one or more machine-verified tags for slice-by-slice leaderboard filtering:
* `icon-only` — Target has no visible text label inside its bounding box
* `micro-target` — Logical hit area `< 24×24 pt` (or shortest side `< 20 pt`)
* `dense-grid` — Located inside a table, spreadsheet, or calendar cell/header grid
* `relative-spatial` — Instruction requires spatial/relational grounding (e.g., *"the 3rd toggle under Notifications"*, *"Edit button in the row for 'Invoice #402'"*, *"close button on the background window"*)
* `overlapping-modal` — Active modal, dropdown, context menu, or popover overlaps underlying UI
* `dark-low-contrast` — Dark mode UI with subtle border/icon contrast
* `native-appkit` vs `electron-web` — App framework family
* `multi-window` — 2+ visible windows on screen

### 4.3 Canonical Sample Schema (`dataset/schema.json`)
```json
{
  "id": "rs-v1-0042",
  "split": "v1-eval",
  "source": "native-macos | playwright-fixture",
  "app_family": "native-appkit | electron-web",
  "app_name": "System Settings",
  "theme": "dark | light",
  "image_path": "images/rs-v1-0042.png",
  "image_sha256": "...",
  "screen": {
    "logical_w": 1470,
    "logical_h": 956,
    "physical_w": 2940,
    "physical_h": 1912,
    "scale_factor": 2.0
  },
  "instruction": "Turn off the 'Allow Handoff' toggle",
  "target": {
    "role": "AXCheckBox",
    "label": "Allow Handoff",
    "bbox_logical": [982, 412, 1020, 434],
    "bbox_physical": [1964, 824, 2040, 868],
    "bbox_norm": [0.6680, 0.4310, 0.6939, 0.4540],
    "area_pt2": 836
  },
  "tags": ["native-appkit", "dark-low-contrast", "relative-spatial"],
  "metadata": {
    "window_count": 2,
    "fixture_seed": null,
    "captured_at": "2026-12-08T00:00:00Z"
  }
}
```

### 4.4 Strict Train / Eval Firewall
* `dataset/v1` (`v1-eval`) is **permanently frozen** upon release (versioned & checksummed).
* Neither RetinaSpot nor any downstream project (including Mantis) may train on `v1-eval` screenshots, instructions, or fixture seeds.
* The `harvester/` and `fixtures/` engines are built as clean, reusable packages so downstream projects can harvest/generate training data on **strictly disjoint apps and seed ranges**.

---

## 5. Pillar 3 — Reproducible Eval CLI & Spatial Forensics (`eval/`)

### 5.1 CLI Interface
```bash
# Run a cloud or local model against RetinaSpot v1
retinaspot eval --model gemini-2.5-pro --split v1-eval --max-usd 10.00
retinaspot eval --model claude-sonnet-4 --split v1-eval --max-usd 15.00
retinaspot eval --model mlx:qwen2.5-vl-7b-4bit --split v1-eval

# Re-score cached predictions without making API calls
retinaspot score --predictions results/claude-sonnet-4/predictions.jsonl

# Export compiled Atlas bundle for the web app
retinaspot build-atlas-data --results results/ --out atlas/public/data/
```

### 5.2 Model Adapter Contract
Every adapter implements a minimal, uniform interface:
* Input: `(image_path, screen_meta, instruction)`
* Output:
  * Predicted click point normalized `(x_norm, y_norm)` + raw model text/coordinates (for auditability & parsing debugging)
  * `latency_ms` (wall-clock end-to-end; for local MLX models, optional breakdown of preprocess vs. inference)
  * `input_tokens`, `output_tokens`, `estimated_cost_usd`
  * `peak_ram_mb` (for local Apple Silicon models; `null` for cloud)
  * `parse_status` (`ok | out_of_bounds | parse_error | refused | timeout`)

**Initial v1 Model Roster (Target 5–7 Models):**
* **Cloud Frontier:** Claude (Anthropic), Gemini (Google), GPT (OpenAI)
* **Local Apple Silicon (MLX on 16GB M4 Air — \$0 API cost):** Qwen2.5-VL / Qwen-VL 3B & 7B (4-bit), UI-TARS (7B 4-bit), plus an optional OmniParser-style baseline.

### 5.3 Spatial Forensics Metrics (Beyond Binary Pass/Fail)
For every model and every slice (`overall` + each taxonomy tag):
1. **Hit@Box (`%`):** Predicted `(x, y)` falls strictly inside `target.bbox_norm`.
2. **Hit@Box+Tolerance (`%`):** Within `+4pt` / `+8pt` margin (separates "near-miss jitter" from "wrong element completely").
3. **Miss Distance (`pt` & `% diag`):** Median & p90 Euclidean distance from the predicted point to the **nearest edge** of the ground-truth box (0 for hits) and to the **box center**.
4. **Systematic Drift Vector `(mean_dx_pt, mean_dy_pt)`:** Computed overall and per **3×3 screen grid cell** to expose systematic Retina/HiDPI scaling bugs (e.g., models consistently drifting down-right near screen edges or miscomputing Menu Bar offsets).
5. **Latency Distribution:** `p50_ms`, `p95_ms`, `mean_ms`.
6. **Economics & Footprint:** `cost_per_1k_clicks_usd`, `peak_ram_mb`, `local_private` boolean.
7. **Parse Failure Rate (`%`):** Separates formatting failures from genuine visual misses.

### 5.4 Caching & Cost Discipline
* Every raw model response is cached on disk keyed by `(model_id, prompt_version, sample_id, image_sha256)`.
* Re-running scoring, fixing coordinate parsers, or regenerating Atlas JSON costs **\$0**.
* `--max-usd` hard-stops any cloud run before exceeding budget.

---

## 6. Pillar 4 — Interactive Failure-Mode Atlas & Speed-Click Arena (`atlas/`)

A fast, zero-backend **static web application** (Next.js / Vite + TypeScript + Tailwind + HTML5 Canvas) that loads pre-compiled JSON + optimized WebP/AVIF screenshots from `atlas/public/data/`.

### 6.1 Four Core Views
1. **Multi-Model Crosshair Overlay (The Flagship View):**
   * Browse or search any task in `RetinaSpot-v1`.
   * Toggle any combination of models on/off: each model drops a color-coded crosshair + leader line to the green ground-truth bounding box.
   * Hover/click any crosshair to see exact miss distance (`14.2 pt`), latency (`2,340 ms`), raw model output, and zoom loupe (`4×` pixel magnifier around the target).
   * Quick filters: **"All Models Missed"**, **"Local Beat Cloud"**, **"Near-Misses (<15pt)"**, **"Retina Edge Drift"**.
2. **Slice-by-Slice Collapse Leaderboard:**
   * Clean sortable table + interactive tag chips (`icon-only`, `micro-target`, `dense-grid`, `relative-spatial`, `overlapping-modal`, `dark-low-contrast`, `native-appkit`, `electron-web`).
   * Shows delta vs. overall score (e.g., `88.2% overall → 43.0% on micro-target (-45.2%)`) so failure modes jump off the screen immediately.
3. **Interactive Pareto Frontier & Drift Heatmap:**
   * **Pareto Chart:** Accuracy (%) vs. End-to-End Latency (log-scale ms), bubble size/color encoding Cost & Local vs. Cloud. Clicking any model dot filters directly into its top misses.
   * **3×3 Screen Drift Vector Map:** Displays systematic `(dx, dy)` arrows over a macOS Retina screen frame per model.
4. **"Human vs. VLM" 30-Second Speed-Click Challenge:**
   * Visitors get 10 rapid-fire tasks sampled from `RetinaSpot-v1` right in the browser.
   * Tracks their click accuracy, median reaction time (ms), and miss distance—no login, 100% client-side.
   * Ends with a sleek, screenshot-ready **Share Card** comparing the visitor directly against Claude, Gemini, GPT, and local MLX models (built for X/LinkedIn organic sharing).

### 6.2 Design Direction
* Precision optical-instrument aesthetic (crisp dark mode default with toggleable light mode, monospace numeric telemetry, zero generic AI-gradient clutter, buttery 60fps canvas zoom/pan).

---

## 7. Phased Roadmap & Definition of Done

| Phase | Milestone | Definition of Done |
| :--- | :--- | :--- |
| **M0** | **Repo & Contracts** | `SPEC.md`, `AGENTS.md`, `CLAUDE.md`, `dataset/schema.json`, and workspace tooling initialized. |
| **M1** | **Harvester + Fixtures Engine** | Native macOS Swift/Python harvester passes Retina 2× coordinate & occlusion tests; Playwright fixture suite renders 6+ realistic app families with verified DOM hitboxes. |
| **M2** | **`RetinaSpot-v1` Dataset Freeze** | 300–500 curated, PII-clean, auto-tagged tasks locked with SHA-256 checksums + quick visual QA audit script verifying box alignment on 100% of samples. |
| **M3** | **Eval CLI & Baseline Runs** | `retinaspot eval` runs cleanly on 3+ local MLX models (M4 Air) and 2–3 cloud frontier VLMs with disk caching, spatial forensics, and committed `results/` summaries. |
| **M4** | **Interactive Failure-Mode Atlas** | All 4 views (Crosshair Overlay, Slice Leaderboard, Pareto + Drift Map, Human vs. VLM Speed-Click Arena) built, visually verified at desktop & mobile viewports, and statically exported. |
| **M5** | **Launch & Open PR Pipeline** | Public deployment, Hugging Face dataset card, reproducible submission guide (`CONTRIBUTING.md`), and demo video clips ready for X/LinkedIn. |

---

## 8. Parallel Agent Split (Claude + Antigravity)

To burn weekly tokens efficiently with minimal merge conflicts:
* **Claude owns (`harvester/`, `fixtures/`, `eval/`):**
  * Native Swift `AXUIElement` / `ScreenCaptureKit` helper, Python occlusion/PII verifier, Playwright fixture generator, `retinaspot` CLI, model adapters (Cloud + MLX), spatial metrics engine, and unit/integration tests.
* **Antigravity owns (`atlas/`, `dataset/schema.json`, Visual QA & Polish):**
  * Interactive Failure-Mode Atlas frontend (Crosshair Canvas + 4× Loupe, Slice Collapse Leaderboard, Pareto & Drift Vector charts, Human vs. VLM Speed-Click Arena), synthetic mock data for parallel UI development before M3 finishes, live browser visual QA, and launch docs.
* **Contract Boundary:** Both sides communicate strictly through `dataset/schema.json` and `atlas/public/data/` JSON exports—meaning `atlas/` can be built and visually polished in parallel with `harvester/` and `eval/` using realistic fixture data from day one.

---

## 9. Explicit Non-Goals (v1 Guardrails)
* **No multi-step autonomous OS execution or VM orchestration** (v1 focuses on single-step precision grounding & failure forensics; multi-step execution & safety belong in future companion repos).
* **No model training or fine-tuning code** inside RetinaSpot (RetinaSpot is an independent, neutral evaluation benchmark).
* **No live backend server or paid database** required to host the Atlas (100% static JSON + image assets).
* **No unverified or PII-containing user screenshots** in the dataset.
