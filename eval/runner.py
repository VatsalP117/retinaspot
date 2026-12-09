"""`retinaspot eval`: run one model over a sample set, cache-first, under a hard budget."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from eval.adapters import Adapter, AdapterResult, PredictRequest
from eval.cache import DiskCache
from eval.coords import ScreenMeta
from eval.parse import parse_point
from eval.prompt import PROMPT_VERSION, build_prompt


class BudgetError(RuntimeError):
    pass


@dataclass
class RunStats:
    total: int = 0
    cache_hits: int = 0
    live_calls: int = 0
    spent_usd: float = 0.0
    stopped_on_budget: bool = False


def load_samples(path: Path, *, split: str | None = None, limit: int | None = None) -> list[dict]:
    samples = [json.loads(line) for line in path.read_text("utf-8").splitlines() if line.strip()]
    if split:
        samples = [s for s in samples if s["split"] == split]
    return samples[:limit] if limit is not None else samples


def model_slug(model_id: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "_", model_id)


def _utcnow() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def to_prediction(
    sample: dict, adapter: Adapter, result: AdapterResult, *, timestamp: str
) -> dict[str, Any]:
    """Parse a raw result into a prediction record (dataset/prediction.schema.json)."""
    if result.status_override in ("refused", "timeout"):
        point, status = None, result.status_override
    else:
        w, h = result.sent_image_size
        parsed = parse_point(result.raw_output, adapter.coord_format, image_w=w, image_h=h)
        point, status = parsed.point_norm, parsed.status
    return {
        "sample_id": sample["id"],
        "model_id": adapter.model_id,
        "prompt_version": PROMPT_VERSION,
        "predicted_norm": list(point) if point is not None else None,
        "raw_output": result.raw_output,
        "latency_ms": result.latency_ms,
        "preprocess_ms": result.preprocess_ms,
        "inference_ms": result.inference_ms,
        "input_tokens": result.input_tokens,
        "output_tokens": result.output_tokens,
        "estimated_cost_usd": result.estimated_cost_usd,
        "peak_ram_mb": result.peak_ram_mb,
        "parse_status": status,
        "sent_image_size": list(result.sent_image_size),
        "timestamp": timestamp,
    }


def run_eval(
    adapter: Adapter,
    samples: list[dict],
    *,
    dataset_dir: Path,
    out_dir: Path,
    cache: DiskCache | None,
    max_usd: float | None,
) -> RunStats:
    """Evaluate `adapter` on `samples`; writes predictions.jsonl and run.json to out_dir.

    Cached results are free and always used. Before every live call the adapter's
    worst-case cost is checked so spend can never exceed `max_usd`.
    """
    if adapter.paid and max_usd is None:
        raise BudgetError(f"{adapter.model_id} is a paid model: pass --max-usd")
    adapter.bind_dataset(samples)
    stats = RunStats()
    preds: list[dict[str, Any]] = []
    for s in samples:
        req = PredictRequest(
            sample_id=s["id"],
            image_path=dataset_dir / s["image_path"],
            image_sha256=s["image_sha256"],
            screen=ScreenMeta.from_dict(s["screen"]),
            instruction=s["instruction"],
            prompt=build_prompt(s["instruction"]),
        )
        key = (adapter.model_id, PROMPT_VERSION, s["id"], s["image_sha256"])
        result = cache.get(*key) if cache else None
        if result is not None:
            stats.cache_hits += 1
        else:
            if max_usd is not None:
                worst = adapter.estimate_max_cost_usd(req)
                if stats.spent_usd + worst > max_usd + 1e-12:
                    stats.stopped_on_budget = True
                    break
            result = adapter.predict(req)
            stats.live_calls += 1
            stats.spent_usd += result.estimated_cost_usd or 0.0
            if cache:
                cache.put(*key, result)
        preds.append(to_prediction(s, adapter, result, timestamp=_utcnow()))
        stats.total += 1

    out_dir.mkdir(parents=True, exist_ok=True)
    with (out_dir / "predictions.jsonl").open("w", encoding="utf-8") as fh:
        for p in preds:
            fh.write(json.dumps(p, separators=(",", ":")) + "\n")
    run_meta = {
        "model_id": adapter.model_id,
        "display_name": adapter.display_name,
        "provider": adapter.provider,
        "local_private": adapter.local_private,
        "coord_format": adapter.coord_format,
        "prompt_version": PROMPT_VERSION,
        "samples_requested": len(samples),
        "predictions": stats.total,
        "cache_hits": stats.cache_hits,
        "live_calls": stats.live_calls,
        "live_spend_usd": round(stats.spent_usd, 6),
        "max_usd": max_usd,
        "stopped_on_budget": stats.stopped_on_budget,
        "finished_at": _utcnow(),
    }
    (out_dir / "run.json").write_text(json.dumps(run_meta, indent=2) + "\n", "utf-8")
    return stats
