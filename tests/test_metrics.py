"""Spatial forensics metrics on hand-computed cases (2x Retina and 1x screens)."""

from __future__ import annotations

import pytest

from eval.metrics import drift_grid, edge_distance, score_one, summarize


def _sample(sid: str, box: list[float], tags: list[str], scale: float = 2.0) -> dict:
    lw, lh = 1000, 500
    return {
        "id": sid,
        "screen": {
            "logical_w": lw,
            "logical_h": lh,
            "physical_w": int(lw * scale),
            "physical_h": int(lh * scale),
            "scale_factor": scale,
        },
        "target": {"bbox_logical": box},
        "tags": tags,
    }


def _pred(sid: str, pt: list[float] | None, status: str = "ok", lat: float = 100.0) -> dict:
    return {
        "sample_id": sid,
        "model_id": "m",
        "predicted_norm": pt,
        "parse_status": status,
        "latency_ms": lat,
        "raw_output": "",
        "estimated_cost_usd": 0.002,
        "peak_ram_mb": None,
    }


def test_edge_distance() -> None:
    box = (10.0, 10.0, 20.0, 20.0)
    assert edge_distance(15, 15, box) == 0.0
    assert edge_distance(10, 20, box) == 0.0  # on the border counts as inside
    assert edge_distance(23, 14, box) == 3.0
    assert edge_distance(23, 24, box) == 5.0  # corner: 3-4-5


def test_score_one_in_logical_points_regardless_of_scale() -> None:
    for scale in (1.0, 2.0):
        s = _sample("rs-v1-0001", [100, 100, 120, 110], ["icon-only"], scale)
        # Predicted 3pt right of the box edge and on its vertical centre.
        sc = score_one(s, _pred("rs-v1-0001", [123 / 1000, 105 / 500]))
        assert sc.hit_box is False
        assert sc.hit_tol_4pt is True and sc.hit_tol_8pt is True
        assert sc.miss_edge_pt == pytest.approx(3.0)
        assert sc.miss_center_pt == pytest.approx(13.0)
        assert (sc.dx_pt, sc.dy_pt) == pytest.approx((13.0, 0.0))


def test_out_of_bounds_is_a_miss_with_distance() -> None:
    s = _sample("rs-v1-0001", [0, 0, 10, 10], [])
    sc = score_one(s, _pred("rs-v1-0001", [-0.01, 0.0], "out_of_bounds"))
    assert not sc.hit_box and not sc.hit_tol_4pt
    assert sc.miss_edge_pt == pytest.approx(10.0)


def test_summary_counts_failures_and_missing_as_misses() -> None:
    samples = [
        _sample("rs-v1-0001", [0, 0, 100, 100], ["micro-target"]),
        _sample("rs-v1-0002", [900, 400, 1000, 500], ["micro-target", "dense-grid"]),
        _sample("rs-v1-0003", [450, 200, 550, 300], ["dense-grid"]),
        _sample("rs-v1-0004", [450, 200, 550, 300], []),
    ]
    preds = [
        _pred("rs-v1-0001", [0.05, 0.1], lat=100),  # hit
        _pred("rs-v1-0002", [0.85, 0.8], lat=300),  # miss: 50pt left, 0 vertical
        _pred("rs-v1-0003", None, "refused", lat=200),
        # rs-v1-0004 missing entirely -> timeout
    ]
    summary, _ = summarize(samples, preds)
    o = summary["overall"]
    assert o["count"] == 4
    assert o["hit_box_pct"] == 25.0
    assert o["parse_failure_pct"] == 50.0
    assert o["median_miss_edge_pt"] == pytest.approx(25.0)  # median of [0, 50]
    assert summary["slices"]["micro-target"]["hit_box_pct"] == 50.0
    assert summary["slices"]["dense-grid"]["hit_box_pct"] == 0.0
    assert summary["latency_p50_ms"] == 200.0
    assert summary["cost_per_1k_clicks_usd"] == 2.0


def test_drift_grid_buckets_by_target_position() -> None:
    samples = [
        _sample("rs-v1-0001", [0, 0, 10, 10], []),  # top-left cell
        _sample("rs-v1-0002", [990, 490, 1000, 500], []),  # bottom-right cell
    ]
    _, scored = summarize(
        samples,
        [_pred("rs-v1-0001", [0.015, 0.02]), _pred("rs-v1-0002", [0.985, 0.98])],
    )
    grid = {(c["row"], c["col"]): c for c in drift_grid(scored)}
    assert len(grid) == 9
    assert grid[(0, 0)]["count"] == 1 and grid[(0, 0)]["mean_dx_pt"] == pytest.approx(10.0)
    assert grid[(2, 2)]["mean_dx_pt"] == pytest.approx(-10.0)
    assert grid[(1, 1)]["count"] == 0 and grid[(1, 1)]["mean_dx_pt"] is None


def test_unknown_prediction_ids_rejected() -> None:
    with pytest.raises(ValueError):
        summarize([_sample("rs-v1-0001", [0, 0, 10, 10], [])], [_pred("rs-v1-9999", [0, 0])])
