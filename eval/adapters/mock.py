"""Deterministic mock models for exercising eval -> score -> build-atlas-data at $0.

Mocks are the only adapters allowed to see ground truth; each simulates one failure
mode so the metrics and the Atlas have something meaningful to show:
  mock:oracle      always clicks the box centre (sanity: 100% Hit@Box)
  mock:jitter      centre + ~7 pt Gaussian noise, 6% wrong-element clicks
  mock:retina-bug  answers in logical points but divides by the physical size (the
                   classic HiDPI bug): every click lands at half the coordinates
  mock:messy       native 0-1000 answers in varied formats, some refusals/garbage
"""

from __future__ import annotations

import hashlib
import math
import random
from dataclasses import dataclass
from typing import Any

from eval.adapters.base import RawResponse, Request
from eval.parse import CoordSpace


def _rng(model_id: str, sample_id: str) -> random.Random:
    digest = hashlib.sha256(f"{model_id}|{sample_id}".encode()).digest()
    return random.Random(int.from_bytes(digest[:8], "big"))


@dataclass
class MockAdapter:
    model_id: str
    truth: dict[str, dict[str, Any]]
    coord_space: CoordSpace = "norm"
    cost_per_call_usd: float | None = None
    peak_ram_mb: float | None = None
    calls: int = 0

    def max_cost_usd(self, req: Request) -> float:
        return self.cost_per_call_usd or 0.0

    def predict(self, req: Request) -> RawResponse:
        self.calls += 1
        rng = _rng(self.model_id, req.sample_id)
        target = self.truth[req.sample_id]["target"]
        x1, y1, x2, y2 = target["bbox_logical"]
        cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
        sw, sh = req.screen.logical_w, req.screen.logical_h
        kind = self.model_id.split(":", 1)[1]

        if kind == "oracle":
            raw = f'{{"x": {cx / sw:.5f}, "y": {cy / sh:.5f}}}'
            latency = 5.0
        elif kind == "jitter":
            if rng.random() < 0.06:
                px, py = rng.uniform(0, sw), rng.uniform(40, sh)
            else:
                px, py = cx + rng.gauss(0, 7), cy + rng.gauss(0, 7)
            raw = f'{{"x": {px / sw:.4f}, "y": {py / sh:.4f}}}'
            latency = 900 + abs(rng.gauss(0, 350))
        elif kind == "retina-bug":
            pw, ph = req.screen.physical_w, req.screen.physical_h
            raw = f'{{"x": {cx / pw:.4f}, "y": {cy / ph:.4f}}}'
            latency = 240 + abs(rng.gauss(0, 60))
        elif kind == "messy":
            r = rng.random()
            px, py = cx + rng.gauss(0, 4), cy + rng.gauss(0, 4)
            nx, ny = round(px / sw * 1000), round(py / sh * 1000)
            if r < 0.08:
                raw = "I'm sorry, I can't determine which element to click."
            elif r < 0.15:
                raw = "The target is the highlighted control in the toolbar."
            elif r < 0.5:
                raw = f"click(x={nx}, y={ny})"
            elif r < 0.75:
                raw = f"The element is at ({nx}, {ny})."
            else:
                raw = f"<point>{nx} {ny}</point>"
            latency = 1800 + abs(rng.gauss(0, 900))
        else:
            raise ValueError(f"unknown mock model {self.model_id}")

        return RawResponse(
            raw_output=raw,
            latency_ms=round(latency, 1),
            input_tokens=1600 if self.cost_per_call_usd else None,
            output_tokens=max(1, math.ceil(len(raw) / 4)) if self.cost_per_call_usd else None,
            estimated_cost_usd=self.cost_per_call_usd,
            peak_ram_mb=self.peak_ram_mb,
            sent_image_w=req.screen.physical_w,
            sent_image_h=req.screen.physical_h,
        )
