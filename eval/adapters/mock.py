"""Deterministic mock adapters for exercising the full pipeline with $0 spend.

They read ground truth (via `bind_dataset`) and emit raw text in different native
coordinate formats with characteristic, reproducible error patterns, so every
metric (hits, tolerance, drift grid, parse failures, latency, cost) is exercised.
"""

from __future__ import annotations

import hashlib
import json
import math
import random
from typing import Any

from eval.adapters.base import Adapter, AdapterResult, PredictRequest


def _rng(model_id: str, sample_id: str) -> random.Random:
    seed = int.from_bytes(hashlib.sha256(f"{model_id}|{sample_id}".encode()).digest()[:8], "big")
    return random.Random(seed)


class _MockBase(Adapter):
    provider = "mock"
    local_private = True

    def __init__(self) -> None:
        self._targets: dict[str, dict[str, Any]] = {}
        self._tags: dict[str, list[str]] = {}

    def bind_dataset(self, samples: list[dict[str, Any]]) -> None:
        self._targets = {s["id"]: s["target"] for s in samples}
        self._tags = {s["id"]: s["tags"] for s in samples}

    def _center_pt(self, req: PredictRequest) -> tuple[float, float]:
        x1, y1, x2, y2 = self._targets[req.sample_id]["bbox_logical"]
        return (x1 + x2) / 2, (y1 + y2) / 2

    def _box_pt(self, req: PredictRequest) -> tuple[float, float, float, float]:
        return tuple(self._targets[req.sample_id]["bbox_logical"])  # type: ignore[return-value]


class OracleAdapter(_MockBase):
    """Always clicks the box center. Upper bound / sanity check: Hit@Box must be 100%."""

    model_id = "mock:oracle"
    display_name = "Mock Oracle"
    coord_format = "norm"

    def predict(self, req: PredictRequest) -> AdapterResult:
        cx, cy = self._center_pt(req)
        s = req.screen
        raw = json.dumps({"x": round(cx / s.logical_w, 6), "y": round(cy / s.logical_h, 6)})
        return AdapterResult(raw, latency_ms=5.0, sent_image_size=(s.physical_w, s.physical_h))


class JitterAdapter(_MockBase):
    """Gaussian click noise (σ = 7pt), 0–1000 output format, occasional prose/refusals.

    Simulates a paid cloud model: costs $0.0021 per call, so `--max-usd` is exercised.
    """

    model_id = "mock:jitter"
    display_name = "Mock Jitter (cloud-like)"
    provider = "mock-cloud"
    local_private = False
    coord_format = "norm1000"
    paid = True
    COST = 0.0021

    def estimate_max_cost_usd(self, req: PredictRequest) -> float:
        return self.COST

    def predict(self, req: PredictRequest) -> AdapterResult:
        r = _rng(self.model_id, req.sample_id)
        s = req.screen
        cx, cy = self._center_pt(req)
        px, py = cx + r.gauss(0, 7), cy + r.gauss(0, 7)
        roll = r.random()
        if roll < 0.02:
            raw = "I can't determine which element that refers to."
        elif roll < 0.05:
            raw = "The button is in the toolbar near the top."
        else:
            raw = f"click({round(px / s.logical_w * 1000)}, {round(py / s.logical_h * 1000)})"
        latency = 900 + r.lognormvariate(6.6, 0.45)
        return AdapterResult(
            raw,
            latency_ms=round(latency, 1),
            sent_image_size=(1568, round(1568 * s.physical_h / s.physical_w)),
            input_tokens=1650 + len(req.prompt) // 4,
            output_tokens=12,
            estimated_cost_usd=self.COST,
        )


class RetinaBugAdapter(_MockBase):
    """A classic HiDPI bug: predicts in *logical points* but labels them as pixels of the
    physical (2×) image it was sent, so every click lands at half the true position.
    Shows up as a drift vector toward the top-left that grows with distance from origin.
    """

    model_id = "mock:retina-bug"
    display_name = "Mock Retina-Bug (local-like)"
    coord_format = "pixels"

    def predict(self, req: PredictRequest) -> AdapterResult:
        r = _rng(self.model_id, req.sample_id)
        s = req.screen
        x1, y1, x2, y2 = self._box_pt(req)
        # Lands inside the box (in logical pt), but emitted as physical pixels.
        lx = r.uniform(x1 + (x2 - x1) * 0.25, x2 - (x2 - x1) * 0.25)
        ly = r.uniform(y1 + (y2 - y1) * 0.25, y2 - (y2 - y1) * 0.25)
        raw = f"<point>{round(lx)} {round(ly)}</point>"
        pre = 40 + r.random() * 10
        inf = 220 + abs(r.gauss(0, 35))
        return AdapterResult(
            raw,
            latency_ms=round(pre + inf, 1),
            sent_image_size=(s.physical_w, s.physical_h),
            preprocess_ms=round(pre, 1),
            inference_ms=round(inf, 1),
            peak_ram_mb=round(1380 + math.sin(len(req.sample_id)) * 20, 1),
        )


class PreciseAdapter(_MockBase):
    """Accurate but slow and expensive "frontier" profile: σ = 2.5pt, ~4.5 s, $0.012/click."""

    model_id = "mock:precise"
    display_name = "Mock Precise (frontier-like)"
    provider = "mock-cloud"
    local_private = False
    coord_format = "norm"
    paid = True
    COST = 0.012

    def estimate_max_cost_usd(self, req: PredictRequest) -> float:
        return self.COST

    def predict(self, req: PredictRequest) -> AdapterResult:
        r = _rng(self.model_id, req.sample_id)
        s = req.screen
        x1, y1, x2, y2 = self._box_pt(req)
        cx, cy = self._center_pt(req)
        # Relative-spatial instructions are harder: aim at a neighbor 25% of the time.
        if "relative-spatial" in self._tags.get(req.sample_id, ()) and r.random() < 0.25:
            cx += r.choice([-1, 1]) * max(28.0, (x2 - x1) * 1.2)
        px, py = cx + r.gauss(0, 2.5), cy + r.gauss(0, 2.5)
        raw = json.dumps({"x": round(px / s.logical_w, 5), "y": round(py / s.logical_h, 5)})
        return AdapterResult(
            raw,
            latency_ms=round(3200 + r.lognormvariate(7.0, 0.35), 1),
            sent_image_size=(s.physical_w, s.physical_h),
            input_tokens=4100,
            output_tokens=18,
            estimated_cost_usd=self.COST,
        )


class MenuBarOffsetAdapter(_MockBase):
    """Small local model that grounds relative to the window content area, ignoring the
    37pt menu bar: every click lands ~37pt too high, plus σ = 5pt noise."""

    model_id = "mock:menubar-offset"
    display_name = "Mock Menu-Bar Offset (local-like)"
    coord_format = "norm1000"

    def predict(self, req: PredictRequest) -> AdapterResult:
        r = _rng(self.model_id, req.sample_id)
        s = req.screen
        cx, cy = self._center_pt(req)
        px, py = cx + r.gauss(0, 5), max(0.0, cy - 37 + r.gauss(0, 5))
        raw = f"({round(px / s.logical_w * 1000)}, {round(py / s.logical_h * 1000)})"
        pre, inf = 25 + r.random() * 8, 95 + abs(r.gauss(0, 18))
        return AdapterResult(
            raw,
            latency_ms=round(pre + inf, 1),
            sent_image_size=(s.physical_w, s.physical_h),
            preprocess_ms=round(pre, 1),
            inference_ms=round(inf, 1),
            peak_ram_mb=round(2650 + (len(req.sample_id) % 7) * 11, 1),
        )
