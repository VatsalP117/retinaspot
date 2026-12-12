"""`retinaspot build-atlas-data`: compile results/ into the static Atlas bundle.

Reads only cached artefacts (samples.jsonl + results/*/predictions.jsonl): never calls
a model. Writes `<out>/bundle.json` (validated against dataset/atlas-bundle.schema.json)
and, unless disabled, lossless WebP copies of the screenshots under `<out>/images/`.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from eval.io import read_jsonl, write_json
from eval.metrics import summarize
from eval.models import info_for
from eval.schema import jsonschema_errors

# Atlas palette slots 1-8 (see eval/models.py); only for models missing from the registry.
FALLBACK_COLORS = [
    "#257de0",
    "#f47230",
    "#00b894",
    "#f2a600",
    "#ee7fac",
    "#008a17",
    "#6a4ce2",
    "#ec4647",
]


@dataclass(frozen=True, slots=True)
class AtlasResult:
    bundle_path: Path
    n_models: int
    n_samples: int
    n_images: int


def find_prediction_files(results_root: Path) -> list[Path]:
    return sorted(results_root.glob("*/predictions.jsonl"))


def _model_meta(model_id: str, i: int) -> dict[str, Any]:
    info = info_for(model_id)
    if info is not None:
        return {
            "display_name": info.display_name,
            "provider": info.provider,
            "local_private": info.local_private,
            "color": info.color,
        }
    provider = model_id.split(":", 1)[0] if ":" in model_id else "unknown"
    return {
        "display_name": model_id,
        "provider": provider,
        "local_private": provider == "mlx",
        "color": FALLBACK_COLORS[i % len(FALLBACK_COLORS)],
    }


def build_atlas(
    samples: list[dict[str, Any]],
    dataset_dir: Path,
    results_root: Path,
    out_dir: Path,
    *,
    dataset_version: str,
    images: bool = True,
    generated_at: str | None = None,
) -> AtlasResult:
    files = find_prediction_files(results_root)
    if not files:
        raise ValueError(f"no */predictions.jsonl under {results_root}")
    ids = {s["id"] for s in samples}

    models: list[dict[str, Any]] = []
    by_sample: dict[str, dict[str, Any]] = {s["id"]: {} for s in samples}
    for i, f in enumerate(files):
        preds = [p for p in read_jsonl(f) if p["sample_id"] in ids]
        if not preds:
            continue
        model_id = preds[0]["model_id"]
        if any(p["model_id"] != model_id for p in preds):
            raise ValueError(f"{f}: mixes several model ids")
        summary, scored = summarize(samples, preds)
        models.append(
            {
                "model_id": model_id,
                **_model_meta(model_id, i),
                "latency_p50_ms": summary["latency_p50_ms"],
                "latency_p95_ms": summary["latency_p95_ms"],
                "latency_mean_ms": summary["latency_mean_ms"],
                "cost_per_1k_clicks_usd": summary["cost_per_1k_clicks_usd"],
                "peak_ram_mb": summary["peak_ram_mb"],
                "overall": summary["overall"],
                "slices": summary["slices"],
                "drift_grid_3x3": summary["drift_grid_3x3"],
            }
        )
        have = {p["sample_id"] for p in preds}
        for sc in scored:
            if sc.sample_id in have:
                by_sample[sc.sample_id][model_id] = sc.to_atlas()

    out_samples = []
    image_names: set[str] = set()
    for s in samples:
        rec = dict(s)
        if images:
            name = Path(s["image_path"]).with_suffix(".webp").name
            rec["image_path"] = f"images/{name}"
            image_names.add(s["image_path"])
        out_samples.append(rec)

    bundle = {
        "schema_version": "1.0.0",
        "dataset_version": dataset_version,
        "generated_at": generated_at or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "models": models,
        "samples": out_samples,
        "predictions_by_sample": by_sample,
    }
    errors = jsonschema_errors(bundle, "atlas-bundle.schema.json")
    if errors:
        raise ValueError("atlas bundle failed schema validation:\n  " + "\n  ".join(errors[:20]))

    if images:
        from PIL import Image

        (out_dir / "images").mkdir(parents=True, exist_ok=True)
        for rel in sorted(image_names):
            dst = out_dir / "images" / Path(rel).with_suffix(".webp").name
            if not dst.exists():
                Image.open(dataset_dir / rel).save(dst, "WEBP", lossless=True, method=0)
    bundle_path = out_dir / "bundle.json"
    write_json(bundle_path, bundle)
    return AtlasResult(bundle_path, len(models), len(out_samples), len(image_names))
