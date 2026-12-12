"""Spatial forensics metrics (SPEC §5.3).

All distances are in logical points (pt), measured on the captured screen, so they mean
the same physical size on a 2x Retina panel and a 1x external display.

Conventions
  * Every sample counts in the denominator of hit rates; a missing or unparsable
    prediction is a miss (and also counts towards parse_failure_pct).
  * Distance metrics use only predictions that produced a point (including
    out-of-bounds points, which are misses with real distances).
  * dx/dy = predicted point minus target box centre; the 3x3 drift grid buckets
    samples by where the *target* is on screen.
"""

from __future__ import annotations

import math
import statistics
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

from eval.coords import ScreenMeta

TOLERANCES_PT = (4.0, 8.0)
FAILURE_STATUSES = frozenset({"parse_error", "refused", "timeout"})


@dataclass(frozen=True, slots=True)
class Scored:
    sample_id: str
    predicted_norm: tuple[float, float] | None
    parse_status: str
    hit_box: bool
    hit_tol_4pt: bool
    hit_tol_8pt: bool
    miss_edge_pt: float | None
    miss_center_pt: float | None
    miss_diag_pct: float | None
    dx_pt: float | None
    dy_pt: float | None
    latency_ms: float
    raw_output: str
    target_center_norm: tuple[float, float]

    def to_atlas(self) -> dict[str, Any]:
        return {
            "predicted_norm": list(self.predicted_norm) if self.predicted_norm else None,
            "hit_box": self.hit_box,
            "hit_tol_4pt": self.hit_tol_4pt,
            "hit_tol_8pt": self.hit_tol_8pt,
            "miss_edge_pt": self.miss_edge_pt,
            "miss_center_pt": self.miss_center_pt,
            "miss_diag_pct": self.miss_diag_pct,
            "dx_pt": self.dx_pt,
            "dy_pt": self.dy_pt,
            "latency_ms": self.latency_ms,
            "parse_status": self.parse_status,
            "raw_output": self.raw_output,
        }


def edge_distance(px: float, py: float, box: tuple[float, float, float, float]) -> float:
    """Euclidean distance from a point to the nearest point of a box (0 when inside)."""
    x1, y1, x2, y2 = box
    dx = max(x1 - px, 0.0, px - x2)
    dy = max(y1 - py, 0.0, py - y2)
    return math.hypot(dx, dy)


def score_one(sample: dict[str, Any], pred: dict[str, Any] | None) -> Scored:
    screen = ScreenMeta.from_dict(sample["screen"])
    box = tuple(float(v) for v in sample["target"]["bbox_logical"])
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    center_norm = (cx / screen.logical_w, cy / screen.logical_h)
    if pred is None:
        pred = {"predicted_norm": None, "parse_status": "timeout", "latency_ms": 0.0}
    point = pred.get("predicted_norm")
    status = pred["parse_status"]
    if point is None:
        return Scored(
            sample["id"], None, status, False, False, False, None, None, None, None, None,
            float(pred.get("latency_ms") or 0.0), pred.get("raw_output", ""), center_norm,
        )  # fmt: skip
    px, py = point[0] * screen.logical_w, point[1] * screen.logical_h
    edge = edge_distance(px, py, box)  # type: ignore[arg-type]
    center = math.hypot(px - cx, py - cy)
    inside = edge == 0.0 and status == "ok"
    return Scored(
        sample_id=sample["id"],
        predicted_norm=(float(point[0]), float(point[1])),
        parse_status=status,
        hit_box=inside,
        hit_tol_4pt=status == "ok" and edge <= TOLERANCES_PT[0],
        hit_tol_8pt=status == "ok" and edge <= TOLERANCES_PT[1],
        miss_edge_pt=round(edge, 3),
        miss_center_pt=round(center, 3),
        miss_diag_pct=round(edge / screen.logical_diag * 100, 4),
        dx_pt=round(px - cx, 3),
        dy_pt=round(py - cy, 3),
        latency_ms=float(pred.get("latency_ms") or 0.0),
        raw_output=pred.get("raw_output", ""),
        target_center_norm=center_norm,
    )


def _pct(n: int, d: int) -> float:
    return round(100.0 * n / d, 2) if d else 0.0


def _quantile(values: list[float], q: float) -> float | None:
    """Linear-interpolated quantile (numpy's default), None for an empty list."""
    if not values:
        return None
    s = sorted(values)
    pos = (len(s) - 1) * q
    lo, hi = math.floor(pos), math.ceil(pos)
    return round(s[lo] + (s[hi] - s[lo]) * (pos - lo), 3)


def _mean(values: list[float]) -> float | None:
    return round(statistics.fmean(values), 3) if values else None


def slice_metrics(scored: list[Scored]) -> dict[str, Any]:
    n = len(scored)
    with_pt = [s for s in scored if s.miss_edge_pt is not None]
    edges = [s.miss_edge_pt for s in with_pt]
    return {
        "count": n,
        "hit_box_pct": _pct(sum(s.hit_box for s in scored), n),
        "hit_tol_4pt_pct": _pct(sum(s.hit_tol_4pt for s in scored), n),
        "hit_tol_8pt_pct": _pct(sum(s.hit_tol_8pt for s in scored), n),
        "median_miss_edge_pt": _quantile(edges, 0.5),  # type: ignore[arg-type]
        "p90_miss_edge_pt": _quantile(edges, 0.9),  # type: ignore[arg-type]
        "median_miss_center_pt": _quantile([s.miss_center_pt for s in with_pt], 0.5),  # type: ignore[misc]
        "median_miss_diag_pct": _quantile([s.miss_diag_pct for s in with_pt], 0.5),  # type: ignore[misc]
        "mean_dx_pt": _mean([s.dx_pt for s in with_pt]),  # type: ignore[misc]
        "mean_dy_pt": _mean([s.dy_pt for s in with_pt]),  # type: ignore[misc]
        "parse_failure_pct": _pct(sum(s.parse_status in FAILURE_STATUSES for s in scored), n),
    }


def drift_grid(scored: list[Scored]) -> list[dict[str, Any]]:
    cells: dict[tuple[int, int], list[Scored]] = {(r, c): [] for r in range(3) for c in range(3)}
    for s in scored:
        col = min(2, int(s.target_center_norm[0] * 3))
        row = min(2, int(s.target_center_norm[1] * 3))
        cells[(row, col)].append(s)
    out = []
    for (row, col), items in sorted(cells.items()):
        pts = [s for s in items if s.dx_pt is not None]
        out.append(
            {
                "row": row,
                "col": col,
                "count": len(items),
                "mean_dx_pt": _mean([s.dx_pt for s in pts]),  # type: ignore[misc]
                "mean_dy_pt": _mean([s.dy_pt for s in pts]),  # type: ignore[misc]
            }
        )
    return out


def summarize(
    samples: list[dict[str, Any]], predictions: Iterable[dict[str, Any]]
) -> tuple[dict[str, Any], list[Scored]]:
    """Score every sample (missing predictions count as timeouts) and aggregate."""
    by_id = {p["sample_id"]: p for p in predictions}
    unknown = set(by_id) - {s["id"] for s in samples}
    if unknown:
        raise ValueError(f"predictions for unknown samples: {sorted(unknown)[:5]}")
    scored = [score_one(s, by_id.get(s["id"])) for s in samples]
    preds = [by_id[s["id"]] for s in samples if s["id"] in by_id]

    tags = sorted({t for s in samples for t in s["tags"]})
    slices = {}
    for tag in tags:
        idx = [i for i, s in enumerate(samples) if tag in s["tags"]]
        slices[tag] = slice_metrics([scored[i] for i in idx])

    lat = [float(p["latency_ms"]) for p in preds if p["parse_status"] != "timeout"]
    costs = [p["estimated_cost_usd"] for p in preds if p.get("estimated_cost_usd") is not None]
    rams = [p["peak_ram_mb"] for p in preds if p.get("peak_ram_mb") is not None]
    summary = {
        "n_samples": len(samples),
        "n_predictions": len(preds),
        "latency_p50_ms": _quantile(lat, 0.5) or 0.0,
        "latency_p95_ms": _quantile(lat, 0.95) or 0.0,
        "latency_mean_ms": _mean(lat) or 0.0,
        "cost_per_1k_clicks_usd": round(statistics.fmean(costs) * 1000, 4) if costs else None,
        "total_cost_usd": round(sum(costs), 6) if costs else None,
        "peak_ram_mb": max(rams) if rams else None,
        "overall": slice_metrics(scored),
        "slices": slices,
        "drift_grid_3x3": drift_grid(scored),
    }
    return summary, scored
