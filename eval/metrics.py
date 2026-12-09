"""Spatial forensics metrics (SPEC §5.3): Hit@Box, tolerance hits, miss distances,
3×3 drift vectors, latency, cost and RAM. All distances are in logical points.
"""

from __future__ import annotations

import math
import statistics
from collections.abc import Iterable, Sequence
from typing import Any

from eval.coords import ScreenMeta

PARSE_FAILURES = frozenset({"parse_error", "refused", "timeout"})


def _r(v: float | None, nd: int = 2) -> float | None:
    return None if v is None else round(v, nd)


def edge_distance(px: float, py: float, box: Sequence[float]) -> float:
    """Euclidean distance from a point to the nearest point of a box (0 if inside)."""
    x1, y1, x2, y2 = box
    dx = max(x1 - px, 0.0, px - x2)
    dy = max(y1 - py, 0.0, py - y2)
    return math.hypot(dx, dy)


def score_prediction(sample: dict[str, Any], pred: dict[str, Any]) -> dict[str, Any]:
    """Per-prediction scores in the atlas `scored_prediction` shape."""
    screen = ScreenMeta.from_dict(sample["screen"])
    box = sample["target"]["bbox_logical"]
    point = pred.get("predicted_norm")
    base = {
        "predicted_norm": point,
        "latency_ms": pred["latency_ms"],
        "parse_status": pred["parse_status"],
        "raw_output": pred["raw_output"],
    }
    if point is None:
        return {
            **base,
            "hit_box": False,
            "hit_tol_4pt": False,
            "hit_tol_8pt": False,
            "miss_edge_pt": None,
            "miss_center_pt": None,
            "miss_diag_pct": None,
            "dx_pt": None,
            "dy_pt": None,
        }
    px, py = point[0] * screen.logical_w, point[1] * screen.logical_h
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    edge = edge_distance(px, py, box)
    return {
        **base,
        "hit_box": edge == 0.0,
        "hit_tol_4pt": edge <= 4.0,
        "hit_tol_8pt": edge <= 8.0,
        "miss_edge_pt": _r(edge),
        "miss_center_pt": _r(math.hypot(px - cx, py - cy)),
        "miss_diag_pct": _r(edge / screen.logical_diag * 100, 4),
        "dx_pt": _r(px - cx),
        "dy_pt": _r(py - cy),
    }


def percentile(values: Sequence[float], q: float) -> float:
    """Linear-interpolated percentile, q in [0, 100]."""
    if not values:
        raise ValueError("empty")
    v = sorted(values)
    k = (len(v) - 1) * q / 100
    lo, hi = math.floor(k), math.ceil(k)
    return v[lo] + (v[hi] - v[lo]) * (k - lo)


def _pct(n: int, d: int) -> float:
    return round(100.0 * n / d, 2) if d else 0.0


def slice_metrics(scored: Sequence[dict[str, Any]]) -> dict[str, Any]:
    n = len(scored)
    valid = [s for s in scored if s["miss_edge_pt"] is not None]
    edges = [s["miss_edge_pt"] for s in valid]
    centers = [s["miss_center_pt"] for s in valid]
    diags = [s["miss_diag_pct"] for s in valid]
    return {
        "count": n,
        "hit_box_pct": _pct(sum(s["hit_box"] for s in scored), n),
        "hit_tol_4pt_pct": _pct(sum(s["hit_tol_4pt"] for s in scored), n),
        "hit_tol_8pt_pct": _pct(sum(s["hit_tol_8pt"] for s in scored), n),
        "median_miss_edge_pt": _r(statistics.median(edges)) if edges else None,
        "p90_miss_edge_pt": _r(percentile(edges, 90)) if edges else None,
        "median_miss_center_pt": _r(statistics.median(centers)) if centers else None,
        "median_miss_diag_pct": _r(statistics.median(diags), 4) if diags else None,
        "mean_dx_pt": _r(statistics.fmean(s["dx_pt"] for s in valid)) if valid else None,
        "mean_dy_pt": _r(statistics.fmean(s["dy_pt"] for s in valid)) if valid else None,
        "parse_failure_pct": _pct(sum(s["parse_status"] in PARSE_FAILURES for s in scored), n),
    }


def drift_grid(samples: Sequence[dict[str, Any]], scored: Sequence[dict[str, Any]]) -> list[dict]:
    """Mean (dx, dy) per 3×3 screen cell, bucketed by the ground-truth box center."""
    cells: dict[tuple[int, int], list[dict]] = {(r, c): [] for r in range(3) for c in range(3)}
    for sample, s in zip(samples, scored, strict=True):
        x1, y1, x2, y2 = sample["target"]["bbox_norm"]
        col = min(2, int((x1 + x2) / 2 * 3))
        row = min(2, int((y1 + y2) / 2 * 3))
        cells[(row, col)].append(s)
    out = []
    for (row, col), items in sorted(cells.items()):
        valid = [s for s in items if s["dx_pt"] is not None]
        out.append(
            {
                "row": row,
                "col": col,
                "count": len(items),
                "mean_dx_pt": _r(statistics.fmean(s["dx_pt"] for s in valid)) if valid else None,
                "mean_dy_pt": _r(statistics.fmean(s["dy_pt"] for s in valid)) if valid else None,
            }
        )
    return out


def model_summary(
    run_meta: dict[str, Any],
    samples: Sequence[dict[str, Any]],
    preds: Sequence[dict[str, Any]],
    *,
    color: str,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Return (atlas model_summary, scored predictions aligned with `samples`)."""
    scored = [score_prediction(s, p) for s, p in zip(samples, preds, strict=True)]
    tags = sorted({t for s in samples for t in s["tags"]})
    slices = {
        tag: slice_metrics([sc for s, sc in zip(samples, scored, strict=True) if tag in s["tags"]])
        for tag in tags
    }
    lat = [p["latency_ms"] for p in preds]
    costs = [p["estimated_cost_usd"] for p in preds if p.get("estimated_cost_usd") is not None]
    rams = [p["peak_ram_mb"] for p in preds if p.get("peak_ram_mb") is not None]
    summary = {
        "model_id": run_meta["model_id"],
        "display_name": run_meta["display_name"],
        "provider": run_meta["provider"],
        "local_private": run_meta["local_private"],
        "color": color,
        "latency_p50_ms": round(percentile(lat, 50), 1) if lat else 0.0,
        "latency_p95_ms": round(percentile(lat, 95), 1) if lat else 0.0,
        "latency_mean_ms": round(statistics.fmean(lat), 1) if lat else 0.0,
        "cost_per_1k_clicks_usd": round(statistics.fmean(costs) * 1000, 4) if costs else None,
        "peak_ram_mb": max(rams) if rams else None,
        "overall": slice_metrics(scored),
        "slices": slices,
        "drift_grid_3x3": drift_grid(samples, scored),
    }
    return summary, scored


def align(
    samples: Iterable[dict[str, Any]], preds: Iterable[dict[str, Any]]
) -> tuple[list[dict], list[dict]]:
    """Pair predictions with samples by id, keeping only samples that have a prediction."""
    by_id = {p["sample_id"]: p for p in preds}
    pairs = [(s, by_id[s["id"]]) for s in samples if s["id"] in by_id]
    return [s for s, _ in pairs], [p for _, p in pairs]
