"""Tests for the eval pipeline: parser, metrics, cache, budget, score, atlas bundle."""

from __future__ import annotations

import json
from pathlib import Path

import jsonschema
import pytest
from conftest import write_render

from eval.adapters import get_adapter
from eval.adapters.base import AdapterResult
from eval.atlas import build_atlas_data
from eval.cache import DiskCache, cache_key
from eval.cli import main as cli_main
from eval.metrics import edge_distance, percentile, score_prediction, slice_metrics
from eval.parse import parse_point
from eval.prompt import PROMPT_VERSION, build_prompt
from eval.runner import BudgetError, load_samples, run_eval
from eval.schema import load_json_schema
from harvester.python.packager import package_fixture_renders

# ---------------------------------------------------------------- parser


@pytest.mark.parametrize(
    ("raw", "fmt", "size", "expected"),
    [
        ('{"x": 0.25, "y": 0.5}', "norm", None, (0.25, 0.5)),
        ('```json\n{"x": 0.25, "y": 0.5}\n```', "norm", None, (0.25, 0.5)),
        ("x=0.1, y=0.9", "norm", None, (0.1, 0.9)),
        ("click(250, 500)", "norm1000", None, (0.25, 0.5)),
        ("<point>735 478</point>", "pixels", (1470, 956), (0.5, 0.5)),
        ("I'd click [1470, 0] there", "pixels", (2940, 1912), (0.5, 0.0)),
    ],
)
def test_parse_formats(raw, fmt, size, expected):
    w, h = size or (None, None)
    p = parse_point(raw, fmt, image_w=w, image_h=h)
    assert p.status == "ok"
    assert p.point_norm == pytest.approx(expected)


def test_parse_failures_and_bounds():
    assert parse_point("The button near the top.", "norm").status == "parse_error"
    assert parse_point("I can't determine which element.", "norm").status == "refused"
    oob = parse_point('{"x": 1.1, "y": 0.5}', "norm")
    assert oob.status == "out_of_bounds" and oob.point_norm == (1.1, 0.5)
    # 0–1000 output read as 0–1 is a format mismatch, not a visual miss.
    assert parse_point('{"x": 412, "y": 233}', "norm").status == "parse_error"
    assert parse_point("<point>1 2</point>", "pixels").status == "parse_error"  # no size


def test_prompt_contains_instruction_and_is_versioned():
    assert "Close the window" in build_prompt("  Close the window ")
    assert PROMPT_VERSION.startswith("rs-prompt-v")


# ---------------------------------------------------------------- metrics

SAMPLE = {
    "screen": {
        "logical_w": 1000,
        "logical_h": 500,
        "physical_w": 2000,
        "physical_h": 1000,
        "scale_factor": 2.0,
    },
    "target": {"bbox_logical": [100, 100, 120, 110], "bbox_norm": [0.1, 0.2, 0.12, 0.22]},
    "tags": [],
}


def _pred(x_pt, y_pt, status="ok"):
    point = None if x_pt is None else [x_pt / 1000, y_pt / 500]
    return {"predicted_norm": point, "latency_ms": 10, "parse_status": status, "raw_output": ""}


def test_edge_distance():
    assert edge_distance(110, 105, (100, 100, 120, 110)) == 0
    assert edge_distance(123, 114, (100, 100, 120, 110)) == pytest.approx(5.0)


def test_score_hit_near_miss_and_far_miss():
    hit = score_prediction(SAMPLE, _pred(110, 105))
    assert hit["hit_box"] and hit["miss_edge_pt"] == 0 and hit["dx_pt"] == 0
    near = score_prediction(SAMPLE, _pred(123, 114))  # 5pt from the corner
    assert not near["hit_box"] and not near["hit_tol_4pt"] and near["hit_tol_8pt"]
    assert near["miss_edge_pt"] == 5.0 and near["dx_pt"] == 13.0 and near["dy_pt"] == 9.0
    none = score_prediction(SAMPLE, _pred(None, None, "parse_error"))
    assert none["miss_edge_pt"] is None and not none["hit_tol_8pt"]


def test_slice_metrics_counts_parse_failures_separately():
    scored = [
        score_prediction(SAMPLE, p)
        for p in [
            _pred(110, 105),
            _pred(123, 114),
            _pred(None, None, "refused"),
            _pred(None, None, "parse_error"),
        ]
    ]
    m = slice_metrics(scored)
    assert m["count"] == 4
    assert m["hit_box_pct"] == 25.0 and m["hit_tol_8pt_pct"] == 50.0
    assert m["parse_failure_pct"] == 50.0
    assert m["median_miss_edge_pt"] == 2.5


def test_percentile():
    assert percentile([1, 2, 3, 4], 50) == 2.5
    assert percentile([5], 95) == 5


# ---------------------------------------------------------------- pipeline


@pytest.fixture
def dataset(tmp_path: Path) -> Path:
    renders = tmp_path / "renders"
    renders.mkdir()
    for seed in (1, 2):
        write_render(renders, seed=seed)
    out = tmp_path / "ds"
    package_fixture_renders(renders, out)
    return out / "samples.jsonl"


def test_cache_roundtrip_and_key(tmp_path: Path):
    c = DiskCache(tmp_path)
    r = AdapterResult("click(1, 2)", latency_ms=3.0, sent_image_size=(10, 20), input_tokens=5)
    assert c.get("m:x", "v1", "rs-v1-0001", "a" * 64) is None
    c.put("m:x", "v1", "rs-v1-0001", "a" * 64, r)
    assert c.get("m:x", "v1", "rs-v1-0001", "a" * 64) == r
    # Any key component change is a miss (new prompt or new image never reuses old answers).
    assert c.get("m:x", "v2", "rs-v1-0001", "a" * 64) is None
    assert c.get("m:x", "v1", "rs-v1-0001", "b" * 64) is None
    assert cache_key("a", "b", "c", "d") != cache_key("a", "b", "c", "e")


def test_oracle_end_to_end_predictions_are_schema_valid(dataset: Path, tmp_path: Path):
    samples = load_samples(dataset)
    stats = run_eval(
        get_adapter("mock:oracle"),
        samples,
        dataset_dir=dataset.parent,
        out_dir=tmp_path / "res" / "oracle",
        cache=DiskCache(tmp_path / "c"),
        max_usd=None,
    )
    assert stats.total == len(samples) == 4
    schema = load_json_schema("prediction.schema.json")
    preds = [
        json.loads(x) for x in (tmp_path / "res/oracle/predictions.jsonl").read_text().splitlines()
    ]
    for p in preds:
        jsonschema.validate(p, schema)
        assert p["parse_status"] == "ok"
    scored = [score_prediction(s, p) for s, p in zip(samples, preds, strict=True)]
    assert all(s["hit_box"] for s in scored)


def test_budget_requires_cap_and_stops_before_exceeding(dataset: Path, tmp_path: Path):
    samples = load_samples(dataset)
    jitter = get_adapter("mock:jitter")
    with pytest.raises(BudgetError):
        run_eval(
            jitter,
            samples,
            dataset_dir=dataset.parent,
            out_dir=tmp_path / "r",
            cache=None,
            max_usd=None,
        )
    cache = DiskCache(tmp_path / "c")
    s1 = run_eval(
        get_adapter("mock:jitter"),
        samples,
        dataset_dir=dataset.parent,
        out_dir=tmp_path / "r",
        cache=cache,
        max_usd=0.005,
    )
    assert s1.stopped_on_budget and s1.live_calls == 2 and s1.spent_usd <= 0.005
    s2 = run_eval(
        get_adapter("mock:jitter"),
        samples,
        dataset_dir=dataset.parent,
        out_dir=tmp_path / "r",
        cache=cache,
        max_usd=0.005,
    )
    assert not s2.stopped_on_budget and s2.cache_hits == 2 and s2.live_calls == 2
    s3 = run_eval(
        get_adapter("mock:jitter"),
        samples,
        dataset_dir=dataset.parent,
        out_dir=tmp_path / "r",
        cache=cache,
        max_usd=0.0,
    )
    assert s3.live_calls == 0 and s3.cache_hits == 4 and s3.spent_usd == 0


def test_retina_bug_mock_halves_coordinates(dataset: Path, tmp_path: Path):
    samples = load_samples(dataset)
    run_eval(
        get_adapter("mock:retina-bug"),
        samples,
        dataset_dir=dataset.parent,
        out_dir=tmp_path / "r",
        cache=None,
        max_usd=None,
    )
    preds = [json.loads(x) for x in (tmp_path / "r/predictions.jsonl").read_text().splitlines()]
    for s, p in zip(samples, preds, strict=True):
        x1, _, x2, _ = s["target"]["bbox_norm"]
        assert x1 / 2 <= p["predicted_norm"][0] <= x2 / 2


def _run_mock(model: str, dataset: Path, out: Path, max_usd: float | None = None):
    samples = load_samples(dataset)
    run_eval(
        get_adapter(model),
        samples,
        dataset_dir=dataset.parent,
        out_dir=out,
        cache=None,
        max_usd=max_usd,
    )
    preds = [json.loads(x) for x in (out / "predictions.jsonl").read_text().splitlines()]
    return [score_prediction(s, p) for s, p in zip(samples, preds, strict=True)]


def test_menubar_offset_mock_shifts_clicks_up_by_menu_bar(dataset: Path, tmp_path: Path):
    scored = _run_mock("mock:menubar-offset", dataset, tmp_path / "r")
    samples = load_samples(dataset)
    # Targets inside the menu bar get clamped to y=0, so check those below it only.
    below = [
        sc
        for s, sc in zip(samples, scored, strict=True)
        if (s["target"]["bbox_logical"][1] + s["target"]["bbox_logical"][3]) / 2 > 60
    ]
    assert below
    # A uniform ~-37pt vertical shift (σ=5 noise, norm1000 rounding): the drift-map signature.
    assert all(-55 < s["dy_pt"] < -20 for s in below)
    assert all(s["dy_pt"] < 0 for s in scored)
    assert all(abs(s["dx_pt"]) < 20 for s in scored)


def test_precise_mock_is_paid_and_mostly_hits(dataset: Path, tmp_path: Path):
    adapter = get_adapter("mock:precise")
    assert adapter.paid and not adapter.local_private
    with pytest.raises(BudgetError):
        _run_mock("mock:precise", dataset, tmp_path / "no-cap")
    scored = _run_mock("mock:precise", dataset, tmp_path / "r", max_usd=1.0)
    assert all(s["parse_status"] == "ok" for s in scored)
    assert all((s["miss_center_pt"] or 0) < 80 for s in scored)


def test_cli_eval_score_atlas(dataset: Path, tmp_path: Path):
    res, cache = tmp_path / "results", tmp_path / "cache"
    for model in ("mock:oracle", "mock:retina-bug"):
        assert (
            cli_main(
                [
                    "eval",
                    "--model",
                    model,
                    "--samples",
                    str(dataset),
                    "--out",
                    str(res),
                    "--cache-dir",
                    str(cache),
                ]
            )
            == 0
        )
    assert (
        cli_main(
            [
                "eval",
                "--model",
                "mock:jitter",
                "--samples",
                str(dataset),
                "--out",
                str(res),
                "--cache-dir",
                str(cache),
            ]
        )
        == 1
    )  # paid model without --max-usd
    assert (
        cli_main(
            [
                "score",
                "--predictions",
                str(res / "mock_oracle/predictions.jsonl"),
                "--samples",
                str(dataset),
            ]
        )
        == 0
    )
    summary = json.loads((res / "mock_oracle/summary.json").read_text())
    assert summary["overall"]["hit_box_pct"] == 100.0
    out = tmp_path / "atlas"
    bundle = build_atlas_data(dataset, res, out, dataset_version="test", image_format="png")
    assert {m["model_id"] for m in bundle["models"]} == {"mock:oracle", "mock:retina-bug"}
    assert len(bundle["predictions_by_sample"]) == 4
    assert all((out / s["image_path"]).exists() for s in bundle["samples"])
    assert len(bundle["models"][0]["drift_grid_3x3"]) == 9
