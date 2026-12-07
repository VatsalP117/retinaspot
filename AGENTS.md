# RetinaSpot — Agent Instructions & Engineering Contract

> Read [SPEC.md](SPEC.md) first for the full architecture, data schemas, metrics, and milestone plan.

## What This Project Is
**RetinaSpot** is an open, reproducible **macOS Retina GUI Grounding Benchmark** and interactive **Failure-Mode Atlas** (including a "Human vs. VLM" Speed-Click Arena). It measures **Accuracy vs. Latency vs. Cost vs. Local RAM** and visualizes *where and why* frontier Cloud and local Apple Silicon (MLX) Vision-Language Models miss clicks on real macOS displays.

## Operating Mode
* **Full-autonomy engineering mode:** Unlike the separate `mantis` ML-tutoring repo, this repo is built for fast, clean, high-craft SWE execution. Build, test, verify, and ship decisively.
* **Independent benchmark neutrality:** RetinaSpot is a standalone, neutral open-source benchmark. Never introduce model-specific hacks, biased prompts, or training code into this repository.

## Hardware & Environment
* Primary dev machine: **16GB Apple M4 MacBook Air (macOS, 2× Retina primary display)**.
* Supported stacks: Swift (macOS native capture), Python (`uv`/venv for harvester, verifier, MLX & cloud eval CLI), TypeScript/Node (Playwright fixtures + Atlas web app).

## Multi-Agent Ownership & Interface Boundary
To allow Claude and Antigravity to work in parallel without stepping on each other:
* **Systems / Data / Eval lane (`harvester/`, `fixtures/`, `eval/`):** Typically owned by Claude.
* **Atlas UI / Visualization / Visual QA lane (`atlas/`):** Typically owned by Antigravity.
* **Shared Contracts (`dataset/schema.json`, `SPEC.md`, `atlas/public/data/` format):** Any schema change must update `dataset/schema.json` and keep sample mock payloads valid so both lanes stay unblocked.

## Non-Negotiable Engineering Guardrails
1. **Retina Coordinate Precision:** Always track `logical_w/h`, `physical_w/h`, `scale_factor`, and all three box formats (`bbox_logical`, `bbox_physical`, `bbox_norm`). Never silently mix logical points and physical pixels. Verify bounding boxes visually by rendering debug overlays before freezing any dataset split.
2. **Zero PII & Clean Fixtures:** Never commit real personal screenshots, notifications, emails, usernames, or API keys. Run automated PII/hygiene checks on every harvested batch.
3. **Train / Eval Firewall:** Once `dataset/v1` (`v1-eval`) is frozen, treat it as immutable and checksummed. Never modify ground-truth boxes retroactively without bumping the dataset version.
4. **Disk Caching & Budget Caps:** Cloud model eval adapters MUST cache raw responses to `eval/cache/` (gitignored) and enforce `--max-usd` hard caps so re-scoring and parser fixes cost \$0.
5. **Static-First Atlas:** `atlas/` must build cleanly as a static site (no live server/DB required) reading pre-compiled JSON and optimized images.
6. **Verify Before Declaring Done:**
   * Backend/CLI changes: run unit tests + smoke test on sample fixtures.
   * Harvester/Fixture changes: render bounding-box overlay sanity images and confirm pixel alignment.
   * Atlas UI changes: verify in a real browser across desktop and mobile viewports with zero console errors.

## Git Hygiene
* Keep commits small, focused, and descriptive.
* Never commit secrets (`.env`, API keys), raw caches (`eval/cache/`), or unverified/large scratch captures.
