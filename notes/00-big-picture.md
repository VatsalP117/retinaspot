# 00 — The Big Picture: What RetinaSpot Is & Why We're Building It First

> **Audience:** Software engineers building applied AI/ML systems who want the real mental model without academic fluff.

---

## 1. The Core Problem: "GUI Grounding"

Your main goal is an ML model that can operate a Mac reliably—clicking buttons, toggling settings, navigating apps.

Operating a computer breaks down into two distinct skills:
1. **Planning ("What should I do next?"):** *"To turn off Handoff, I need to open System Settings → General → AirDrop & Handoff → toggle Allow Handoff."*
2. **Grounding ("Where on this screen is that exact thing?"):** Given a screenshot and the instruction *"Turn off the 'Allow Handoff' toggle"*, output the exact `(x, y)` coordinate to click.

Even if a model is a brilliant planner, **if its mouse clicks miss by 15 pixels, the whole agent fails**. In ML terminology, mapping a natural-language target to exact screen coordinates is called **GUI Grounding**.

---

## 2. The SWE Mental Model

If you were building a search engine or database, you wouldn't tweak code blindly and hope it got faster. You'd build an **automated test suite** and a **profiler** first.

RetinaSpot is the exact same thing for a Mac-clicking Vision-Language Model (VLM):

| RetinaSpot Pillar | Folder | SWE Equivalent | What It Actually Does |
| :--- | :--- | :--- | :--- |
| **Native Harvester** | `harvester/` | Fixture recorder / snapshot test generator | Captures real macOS Retina screenshots + asks macOS Accessibility APIs (`AXUIElement`) for the exact ground-truth pixel box of every visible button. |
| **Deterministic Fixtures** | `fixtures/` | Seeded integration test environment | Renders realistic local desktop/SaaS UIs (spreadsheets, Slack-like chats, modals, tiny icon toolbars) in Chromium at 2× Retina DPR with exact DOM hitboxes. |
| **Frozen Dataset** | `dataset/v1/` | Versioned golden test suite | 300–500 checksummed `(screenshot, instruction, target_box, difficulty_tags)` records. Never modified once frozen. |
| **Eval CLI & Metrics** | `eval/` | `pytest` + benchmark runner + profiler | Sends every test screenshot to a model (Cloud API or local Apple Silicon MLX), caches the raw response, and computes accuracy, miss distance, systematic drift, latency, cost, and RAM. |
| **Failure-Mode Atlas** | `atlas/` | Visual diff tool / flamegraph UI | Static web app where you overlay multiple models' click crosshairs onto screenshots and filter by failure category. |

---

## 3. Why Build This *Before* Training Your Own Mac Model?

1. **Know the baseline before writing training code:**
   Before spending time or compute fine-tuning a model, you'll know *exactly* how well frontier cloud models (Claude, Gemini, GPT) and small local models running on your 16GB M4 MacBook Air (Qwen-VL 3B/7B, UI-TARS 7B) already perform—and how fast they run.
2. **Debug models with evidence, not vibes:**
   A single accuracy number like `76%` is like CI printing `FAILED` with no stack trace. RetinaSpot slices performance by failure mode (`micro-target`, `icon-only`, `dark-low-contrast`, `dense-grid`, `overlapping-modal`) and measures **drift vectors** (e.g., *"this model consistently clicks 12 points too low near the bottom-right of Retina screens"*). That tells you *exactly* what training data your main model needs.
3. **Build the data machinery once, reuse it safely:**
   The hardest engineering part of training a Mac-use model is getting clean, pixel-accurate `(screenshot → element box)` data from macOS without manual labeling. We're building that engine cleanly in `harvester/` and `fixtures/`.
4. **The Train / Eval Firewall (Critical ML Rule):**
   In SWE, hardcoding test assertions into your implementation is cheating. In ML, it's called **data contamination (or leakage)**—if a model ever sees your evaluation screenshots or fixture seeds during training, it memorizes them and your benchmark scores become meaningless.
   - `dataset/v1` (`v1-eval`) is **permanently frozen** and checksummed.
   - Later, when generating training data for your Mac model, you reuse the *code* in `harvester/` and `fixtures/`, but strictly on **disjoint apps and disjoint random seeds**.

---

## 4. Why Accuracy Alone Is a Trap (The Pareto Frontier)

Imagine two models:
* **Model A (Cloud Frontier):** 90% click accuracy, 3,200ms latency, \$10 per 1,000 clicks, sends every screenshot to a remote server.
* **Model B (Local 4-bit MLX on M4 Air):** 82% click accuracy, 280ms latency, \$0 cost, 4.5GB RAM, 100% private on-device.

For real-time Mac usage, **latency, cost, and local RAM matter just as much as accuracy**. Plotting Accuracy vs. Latency (with Cost and RAM) reveals the **Pareto frontier**—the set of models where no other model is simultaneously faster *and* more accurate. That gives your main project a concrete engineering target (e.g., *"beat 85% Hit@Box at <400ms and <5GB RAM on an M4 Air"*).

---

## 5. Roadmap & What You'll Learn at Each Milestone

| Phase | Milestone | Engineering Focus | Key ML / Systems Concept You'll Learn |
| :--- | :--- | :--- | :--- |
| **M0** | Repo & Contracts | `dataset/schema.json`, package scaffolding, sample validation | Schema-first contracts, normalized coordinates (`[0, 1]`), why data contracts prevent silent ML bugs |
| **M1** | Harvester + Fixtures | macOS `AXUIElement` + `ScreenCaptureKit` (Swift/Python) & Playwright 2× fixtures | Ground-truth generation, HiDPI logical vs. physical pixels, occlusion & stale-box filtering |
| **M2** | Dataset Freeze (`v1`) | 300–500 curated tasks, PII hygiene, visual box overlays | Dataset curation, difficulty taxonomy, data QA ("looking at your data"), SHA-256 dataset versioning |
| **M3** | Eval CLI & Baselines | Pluggable Cloud + local MLX adapters, response caching, spatial forensics | How LLM/VLM eval harnesses work, deterministic caching, parsing failures vs. visual misses, spatial metrics |
| **M4** | Failure-Mode Atlas | Interactive static web app (Crosshair Canvas, Slice Leaderboard, Pareto, Speed-Click Arena) | Error analysis, slice-based evaluation, human baseline comparison |
| **M5** | Launch & Open PRs | Static deploy, dataset card, contributor guide | Reproducible ML benchmarks & open submission pipelines |
