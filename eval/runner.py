"""`retinaspot eval`: run one model over a sample set with caching and a hard cost cap."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from eval.adapters.base import Adapter, AdapterTimeout, RawResponse, Request
from eval.cache import ResponseCache, cache_key
from eval.coords import ScreenMeta
from eval.io import write_jsonl
from eval.parse import parse_point
from eval.prompt import PROMPT_VERSION, build_prompt


class BudgetError(Exception):
    """A paid adapter was started without a --max-usd cap."""


@dataclass(frozen=True, slots=True)
class RunResult:
    predictions_path: Path
    n_predictions: int
    n_cached: int
    n_live: int
    spent_usd: float
    stopped_for_budget: bool
    n_remaining: int


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def prediction_record(
    sample: dict[str, Any],
    model_id: str,
    adapter: Adapter,
    resp: RawResponse | None,
    called_at: str,
    *,
    timeout_ms: float | None = None,
) -> dict[str, Any]:
    if resp is None:  # timeout
        return {
            "sample_id": sample["id"],
            "model_id": model_id,
            "prompt_version": PROMPT_VERSION,
            "predicted_norm": None,
            "raw_output": "",
            "latency_ms": timeout_ms or 0.0,
            "input_tokens": None,
            "output_tokens": None,
            "estimated_cost_usd": None,
            "peak_ram_mb": None,
            "parse_status": "timeout",
            "timestamp": called_at,
        }
    parsed = parse_point(resp.raw_output, adapter.coord_space, resp.sent_image_w, resp.sent_image_h)
    rec: dict[str, Any] = {
        "sample_id": sample["id"],
        "model_id": model_id,
        "prompt_version": PROMPT_VERSION,
        "predicted_norm": list(parsed.point_norm) if parsed.point_norm else None,
        "raw_output": resp.raw_output,
        "latency_ms": resp.latency_ms,
        "preprocess_ms": resp.preprocess_ms,
        "inference_ms": resp.inference_ms,
        "input_tokens": resp.input_tokens,
        "output_tokens": resp.output_tokens,
        "estimated_cost_usd": resp.estimated_cost_usd,
        "peak_ram_mb": resp.peak_ram_mb,
        "parse_status": parsed.status,
        "timestamp": called_at,
    }
    if resp.extra.get("stop_reason") == "refusal":  # provider-level refusal, whatever the text
        rec["predicted_norm"] = None
        rec["parse_status"] = "refused"
    if resp.sent_image_w and resp.sent_image_h:
        rec["sent_image_w"] = resp.sent_image_w
        rec["sent_image_h"] = resp.sent_image_h
    return rec


def run_eval(
    samples: list[dict[str, Any]],
    dataset_dir: Path,
    adapter: Adapter,
    *,
    out_path: Path,
    cache: ResponseCache,
    max_usd: float | None,
    limit: int | None = None,
    log: Callable[[str], None] = lambda _m: None,
) -> RunResult:
    model_id = adapter.model_id
    todo = sorted(samples, key=lambda s: s["id"])[: limit if limit is not None else None]
    records: list[dict[str, Any]] = []
    spent = 0.0
    n_cached = n_live = 0
    stopped = False

    for sample in todo:
        req = Request(
            sample_id=sample["id"],
            image_path=dataset_dir / sample["image_path"],
            image_sha256=sample["image_sha256"],
            screen=ScreenMeta.from_dict(sample["screen"]),
            instruction=sample["instruction"],
            prompt=build_prompt(sample["instruction"]),
        )
        key = cache_key(model_id, PROMPT_VERSION, sample["id"], sample["image_sha256"])
        hit = cache.get(model_id, key)
        if hit is not None:
            resp, called_at = hit
            n_cached += 1
            records.append(prediction_record(sample, model_id, adapter, resp, called_at))
            continue

        worst = adapter.max_cost_usd(req)
        if worst > 0 and max_usd is None:
            raise BudgetError(f"{model_id} is a paid model: pass --max-usd to cap spend")
        if max_usd is not None and spent + worst > max_usd:
            stopped = True
            log(f"budget: stopping before {sample['id']} (spent ${spent:.4f} of ${max_usd:.2f})")
            break

        called_at = _now()
        try:
            resp = adapter.predict(req)
        except AdapterTimeout as exc:
            log(f"timeout on {sample['id']}: {exc}")
            records.append(prediction_record(sample, model_id, adapter, None, called_at))
            continue
        n_live += 1
        spent += resp.estimated_cost_usd or 0.0
        cache.put(
            model_id,
            key,
            {
                "model_id": model_id,
                "prompt_version": PROMPT_VERSION,
                "sample_id": sample["id"],
                "image_sha256": sample["image_sha256"],
            },
            resp,
            called_at,
        )
        records.append(prediction_record(sample, model_id, adapter, resp, called_at))

    write_jsonl(out_path, records)
    total = len(samples) if limit is None else min(limit, len(samples))
    return RunResult(
        predictions_path=out_path,
        n_predictions=len(records),
        n_cached=n_cached,
        n_live=n_live,
        spent_usd=round(spent, 6),
        stopped_for_budget=stopped,
        n_remaining=total - len(records),
    )
