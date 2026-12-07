# 01 — Data Contracts & Why Retina 2× Math Silently Breaks Models

> **Milestone:** M0 (Repo & Contracts)  
> **Code written:** `dataset/*.schema.json`, `eval/coords.py`, `eval/schema.py`, `tests/test_contracts.py`

---

## 1. What We Just Built

Before writing a single scraper, Playwright scene, or model adapter, we locked down the **data contracts** across the whole repo:
1. **`dataset/schema.json`:** Defines what a single ground-truth test case looks like (screenshot metadata, instruction, target bounding box, difficulty tags).
2. **`dataset/prediction.schema.json`:** Defines what every model adapter must output when evaluated (predicted click point, raw model text, latency, token count, cost, RAM, parse status).
3. **`dataset/atlas-bundle.schema.json`:** Defines the compiled JSON bundle that the static Atlas web app reads.
4. **`eval/coords.py` & `eval/schema.py`:** Executable Python guards that enforce both schema structure and geometric Retina invariants—verified by `tests/test_contracts.py`.

---

## 2. Why This Matters in ML (The #1 Silent Bug in GUI Agents)

In normal backend engineering, if you pass meters into a function expecting feet, something usually crashes loudly or fails a unit test.

In ML / Vision-Language Models, **coordinate bugs fail silently**. The model still outputs numbers, the eval still prints an accuracy score—it's just subtly wrong by 2×, or shifted by the height of the macOS menu bar!

### The macOS Retina Trap
On your M4 MacBook Air:
* **macOS Accessibility API (`AXUIElement`) & mouse clicks** live in **logical points**: `1470 × 956`.
* **Screenshots (`ScreenCaptureKit`)** are captured in **physical Retina pixels**: `2940 × 1912` (`scale_factor = 2.0`).
* **External 1080p monitors** have `scale_factor = 1.0`, *and* a non-zero `(origin_x, origin_y)` offset relative to the primary display.
* **Different VLMs output different coordinate formats:** Some models output `[0..1000]`, some output `[0..1]`, and some output raw pixel coordinates relative to whatever downscaled resolution they resized the image to internally.

### Our Engineering Fix: The "Triple Box" Rule
Every ground-truth target in RetinaSpot is stored in **all three spaces simultaneously**:
1. `bbox_logical` (`[982, 412, 1020, 434]`) — exact macOS points (for clicking & measuring miss distance in physical-size-consistent units like `pt`).
2. `bbox_physical` (`[1964, 824, 2040, 868]`) — exact PNG pixels (for drawing debug overlays on screenshots).
3. `bbox_norm` (`[0.6680, 0.4310, 0.6939, 0.4540]`) — scale-free `[0.0, 1.0]` floats (the canonical scoring space so resizing an image for a model never invalidates the label).

And `eval/schema.py` cross-checks all three mathematically (`bbox_physical == bbox_logical * scale_factor`, `bbox_norm == bbox_logical / screen_size`). If a future harvester script accidentally mixes logical and physical pixels, `retinaspot validate` immediately catches it.

---

## 3. Two Subtle Eval Design Details Baked Into M0

* **Why we store `raw_output` in every prediction (`prediction.schema.json`):**  
  Models are messy. A model might answer `Click at (0.68, 0.44)` or `{"x": 680, "y": 440}` or refuse. By always saving the unmodified `raw_output` string alongside the parsed coordinates, we can fix regex/JSON parser bugs later and re-score all predictions for **\$0** without calling the API again.
* **Why we separate `parse_status` from accuracy:**  
  If a model gets 60% accuracy, you need to know whether it *mis-saw the screen* (visual grounding failure) or *ignored your JSON formatting instructions* (`parse_error`). Those have completely different fixes when you build your own model.

---

## 4. Takeaway for Your Main Mac-Operating Model

When you eventually collect training data and wire up an actual macOS mouse clicker (`CGEventCreateMouseEvent`), **always keep your model's native prediction space normalized (`[0, 1]`)** and convert to logical macOS points (`x * logical_w + origin_x`) only at the final OS execution boundary. That single convention prevents an entire class of HiDPI and multi-monitor bugs.
