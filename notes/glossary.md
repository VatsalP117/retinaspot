# RetinaSpot ML & Systems Glossary

A living cheat sheet mapping AI/ML and macOS GUI terms to plain English and software-engineering analogies. Updated as we build new modules.

---

### Core AI / ML Concepts

* **VLM (Vision-Language Model):** An AI model that takes both an image (e.g., a screenshot) and text (e.g., *"Click the Export button"*) as input and generates text (e.g., coordinates) as output. Examples: Claude, Gemini, GPT-4o/5, Qwen2.5-VL, UI-TARS.
* **GUI Grounding:** The specific task of translating a natural-language description of a UI element into an exact `(x, y)` click location on a screenshot.
* **Eval (Evaluation) / Benchmark:** An automated test suite for AI models. Consists of a fixed dataset of inputs + expected answers (**ground truth**) and a scoring script (**harness**) that grades models consistently.
* **Ground Truth:** The verified "right answer" in an eval dataset. In RetinaSpot, it's the exact bounding box of the target UI element, extracted directly from macOS Accessibility APIs or browser DOM geometry (not hand-drawn guesses).
* **Train / Eval Firewall (Preventing Data Contamination / Leakage):** The strict rule that models must never train on the examples used to evaluate them. *SWE analogy:* never let your code read the unit test file's expected outputs at runtime.
* **Zero-Shot:** Testing a model out of the box using only a prompt, without training/fine-tuning it on your specific task first.
* **Fine-Tuning:** Taking a pre-trained base model and training it further on your own curated dataset (e.g., thousands of macOS click examples) so it specializes in your task.
* **Quantization (e.g., 4-bit MLX):** Compressing a model's numeric weights from 16-bit floats down to 4-bit integers. Shrinks RAM usage by ~3–4× and speeds up inference on Apple Silicon (MLX) with usually a small accuracy trade-off.
* **Inference:** Running a trained model on new input to get a prediction (the "runtime" of ML, as opposed to "training" which is the "build/compile" phase).

---

### Spatial & Evaluation Metrics

* **Bounding Box (`bbox`):** A rectangle `[x1, y1, x2, y2]` defining the top-left `(x1, y1)` and bottom-right `(x2, y2)` corners of a clickable UI element.
* **Coordinate Spaces (Retina 2×):**
  * **Logical Points (`bbox_logical`):** macOS's UI layout grid (e.g., `1470 × 956` on an M4 MacBook Air). Mouse events and Accessibility APIs (`AXFrame`) use logical points.
  * **Physical Pixels (`bbox_physical`):** Actual pixels in the captured Retina screenshot PNG (`2940 × 1912`, i.e., `logical × scale_factor`).
  * **Normalized Coordinates (`bbox_norm`):** Scale-independent floats in `[0.0, 1.0]` (`x / width`, `y / height`). Makes scoring and cross-model comparison immune to image resizing.
* **Hit@Box:** Strict binary accuracy—did the model's predicted `(x, y)` point land inside the ground-truth bounding box?
* **Hit@Box+Tolerance (`+4pt`, `+8pt`):** Relaxed accuracy—did the click land within a small margin outside the box? Separates *near-miss jitter* (model saw the right button, slightly off) from *semantic misses* (clicked a totally different element).
* **Miss Distance:** Euclidean distance (in logical points and `%` of screen diagonal) from the predicted click to the nearest edge of the target box (`0` if it's a hit).
* **Systematic Drift Vector (`mean_dx`, `mean_dy`):** Average `(x, y)` error across many samples (and across a 3×3 screen grid). Exposes systematic bugs like HiDPI scaling mistakes or menu-bar offset errors.
* **Slice-Based Evaluation (Taxonomy):** Breaking down overall accuracy by sub-categories (`icon-only`, `micro-target`, `dark-low-contrast`, `dense-grid`, `overlapping-modal`) so hidden failure modes don't get averaged away.
* **Parse Failure vs. Grounding Failure:** Tracking when a model outputs malformed text/JSON (`parse_error`) or coordinates outside `[0, 1]` (`out_of_bounds`) separately from when it outputs valid coordinates that simply miss the button.
* **Pareto Frontier:** The boundary of "optimal trade-off" models on a chart (e.g., Accuracy vs. Latency). A model is on the Pareto frontier if no other model is *both* more accurate *and* faster.
