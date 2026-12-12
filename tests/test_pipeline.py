"""End-to-end: package -> eval (mock) -> score -> build-atlas-data, all offline."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import pytest

from eval.adapters.base import AdapterTimeout, RawResponse, Request
from eval.atlas import build_atlas
from eval.cache import ResponseCache, cache_key
from eval.cli import main
from eval.io import read_jsonl
from eval.models import get_model
from eval.prompt import PROMPT_VERSION
from eval.runner import BudgetError, run_eval
from eval.schema import jsonschema_errors


def _run(samples_path: Path, model_id: str, tmp: Path, max_usd: float | None = 1.0):
    samples = read_jsonl(samples_path)
    adapter = get_model(model_id).factory({s["id"]: s for s in samples})
    res = run_eval(
        samples,
        samples_path.parent,
        adapter,
        out_path=tmp / "res" / "predictions.jsonl",
        cache=ResponseCache(tmp / "cache"),
        max_usd=max_usd,
    )
    return res, adapter


def test_oracle_hits_everything_and_predictions_match_schema(dev_dataset: Path, tmp_path: Path):
    res, _ = _run(dev_dataset, "mock:oracle", tmp_path)
    preds = read_jsonl(res.predictions_path)
    assert res.n_predictions == 4 and res.n_live == 4
    for p in preds:
        assert jsonschema_errors(p, "prediction.schema.json") == []
        assert p["parse_status"] == "ok" and p["prompt_version"] == PROMPT_VERSION
    from eval.metrics import summarize

    summary, _ = summarize(read_jsonl(dev_dataset), preds)
    assert summary["overall"]["hit_box_pct"] == 100.0


def test_second_run_is_fully_cached(dev_dataset: Path, tmp_path: Path) -> None:
    first, _ = _run(dev_dataset, "mock:jitter", tmp_path)
    before = first.predictions_path.read_bytes()
    second, adapter = _run(dev_dataset, "mock:jitter", tmp_path)
    assert adapter.calls == 0  # type: ignore[attr-defined]
    assert (second.n_cached, second.n_live, second.spent_usd) == (4, 0, 0.0)
    assert second.predictions_path.read_bytes() == before


def test_cache_key_covers_prompt_and_image() -> None:
    base = cache_key("m", PROMPT_VERSION, "rs-v1-0001", "a" * 64)
    assert base != cache_key("m", "rs-prompt-v2", "rs-v1-0001", "a" * 64)
    assert base != cache_key("m", PROMPT_VERSION, "rs-v1-0001", "b" * 64)
    assert base != cache_key("m2", PROMPT_VERSION, "rs-v1-0001", "a" * 64)


def test_budget_cap_stops_before_overspending(dev_dataset: Path, tmp_path: Path) -> None:
    res, _ = _run(dev_dataset, "mock:jitter", tmp_path, max_usd=0.009)  # $0.004 per call
    assert res.stopped_for_budget and res.n_live == 2 and res.spent_usd <= 0.009
    assert res.n_remaining == 2
    # Raising the cap resumes: cached answers are free, only the rest are paid.
    res2, _ = _run(dev_dataset, "mock:jitter", tmp_path, max_usd=0.009)
    assert (res2.n_cached, res2.n_live) == (2, 2)


def test_paid_model_requires_a_cap(dev_dataset: Path, tmp_path: Path) -> None:
    with pytest.raises(BudgetError):
        _run(dev_dataset, "mock:jitter", tmp_path, max_usd=None)


@dataclass
class FlakyAdapter:
    model_id: str = "test:flaky"
    coord_space: str = "norm"
    calls: int = 0

    def max_cost_usd(self, req: Request) -> float:
        return 0.0

    def predict(self, req: Request) -> RawResponse:
        self.calls += 1
        if req.sample_id.endswith("1"):
            raise AdapterTimeout("30s")
        return RawResponse(raw_output="I'm sorry, I can't see it.", latency_ms=50)


def test_timeouts_are_recorded_but_not_cached(dev_dataset: Path, tmp_path: Path) -> None:
    samples = read_jsonl(dev_dataset)
    cache = ResponseCache(tmp_path / "cache")
    out = tmp_path / "p.jsonl"
    a = FlakyAdapter()
    run_eval(samples, dev_dataset.parent, a, out_path=out, cache=cache, max_usd=None)  # type: ignore[arg-type]
    statuses = {p["sample_id"]: p["parse_status"] for p in read_jsonl(out)}
    assert statuses["rs-v1-0001"] == "timeout" and statuses["rs-v1-0002"] == "refused"
    b = FlakyAdapter()
    run_eval(samples, dev_dataset.parent, b, out_path=out, cache=cache, max_usd=None)  # type: ignore[arg-type]
    assert b.calls == 1  # only the timed-out sample is retried


def test_atlas_bundle_validates_and_includes_every_model(dev_dataset: Path, tmp_path: Path):
    samples = read_jsonl(dev_dataset)
    for m in ("mock:oracle", "mock:retina-bug", "mock:messy"):
        adapter = get_model(m).factory({s["id"]: s for s in samples})
        run_eval(
            samples,
            dev_dataset.parent,
            adapter,
            out_path=tmp_path / "results" / m.replace(":", "__") / "predictions.jsonl",
            cache=ResponseCache(tmp_path / "cache"),
            max_usd=None,
        )
    res = build_atlas(
        samples, dev_dataset.parent, tmp_path / "results", tmp_path / "atlas", dataset_version="dev"
    )
    bundle = json.loads(res.bundle_path.read_text())
    assert jsonschema_errors(bundle, "atlas-bundle.schema.json") == []
    assert {m["model_id"] for m in bundle["models"]} == {
        "mock:oracle",
        "mock:retina-bug",
        "mock:messy",
    }
    assert set(bundle["predictions_by_sample"]["rs-v1-0001"]) == {
        "mock:oracle",
        "mock:retina-bug",
        "mock:messy",
    }
    for s in bundle["samples"]:
        assert (tmp_path / "atlas" / s["image_path"]).exists()
    retina = next(m for m in bundle["models"] if m["model_id"] == "mock:retina-bug")
    assert retina["overall"]["hit_box_pct"] == 0.0
    assert retina["overall"]["mean_dx_pt"] < 0 and retina["overall"]["mean_dy_pt"] < 0


def test_cli_end_to_end(dev_dataset: Path, tmp_path: Path, capsys) -> None:
    common = ["--samples", str(dev_dataset)]
    res = tmp_path / "results"
    cache = tmp_path / "cache"
    assert main(["eval", "--model", "mock:oracle", *common, "--results", str(res),
                 "--cache-dir", str(cache)]) == 0  # fmt: skip
    assert main(["eval", "--model", "mock:jitter", *common, "--results", str(res),
                 "--cache-dir", str(cache)]) == 2  # paid without cap  # fmt: skip
    assert main(["eval", "--model", "mock:jitter", *common, "--results", str(res),
                 "--cache-dir", str(cache), "--max-usd", "0.005"]) == 3  # budget stop  # fmt: skip
    pred = res / "mock__oracle" / "predictions.jsonl"
    assert main(["score", "--predictions", str(pred), *common]) == 0
    assert json.loads((res / "mock__oracle" / "summary.json").read_text())["overall"]["count"] == 4
    out = tmp_path / "atlas"
    assert main(["build-atlas-data", "--results", str(res), *common, "--out", str(out),
                 "--no-images"]) == 0  # fmt: skip
    assert (out / "bundle.json").exists()
    assert "Hit@Box 100.0%" in capsys.readouterr().out
