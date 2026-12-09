"""`retinaspot build-atlas-data`: compile results/ into the static Atlas bundle.

Reads only predictions.jsonl + run.json from each results/<model>/ directory (no
model calls), scores them, and writes `bundle.json` (dataset/atlas-bundle.schema.json)
plus screenshots converted for the web.
"""

from __future__ import annotations

import json
import shutil
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from eval.metrics import align, model_summary
from eval.runner import load_samples

ATLAS_SCHEMA_VERSION = "1.0.0"
# Categorical slots (dataviz reference palette, dark-mode steps; the Atlas is dark by
# default and maps each to its light-mode step). Assigned in fixed order, never cycled:
# the Atlas folds models past slot 8 into "Other".
MODEL_COLORS = [
    "#338ced",
    "#e76624",
    "#00a888",
    "#d28e05",
    "#e24d8b",
    "#0aac23",
    "#9887ef",
    "#eb6263",
]


def load_results(results_dir: Path) -> list[tuple[dict[str, Any], list[dict[str, Any]]]]:
    runs = []
    for run_json in sorted(results_dir.glob("*/run.json")):
        meta = json.loads(run_json.read_text("utf-8"))
        preds_path = run_json.parent / "predictions.jsonl"
        preds = [json.loads(x) for x in preds_path.read_text("utf-8").splitlines() if x.strip()]
        runs.append((meta, preds))
    return runs


def build_atlas_data(
    samples_path: Path,
    results_dir: Path,
    out_dir: Path,
    *,
    dataset_version: str,
    image_format: str = "webp",
) -> dict[str, Any]:
    samples = load_samples(samples_path)
    runs = load_results(results_dir)
    if not runs:
        raise FileNotFoundError(f"No */run.json + predictions.jsonl under {results_dir}")

    used_ids: set[str] = set()
    models = []
    by_sample: dict[str, dict[str, Any]] = {}
    for i, (meta, preds) in enumerate(runs):
        s_aligned, p_aligned = align(samples, preds)
        if not s_aligned:
            continue
        summary, scored = model_summary(
            meta,
            s_aligned,
            p_aligned,
            color=MODEL_COLORS[i] if i < len(MODEL_COLORS) else "#8a8a8a",
        )
        models.append(summary)
        for s, sc in zip(s_aligned, scored, strict=True):
            by_sample.setdefault(s["id"], {})[meta["model_id"]] = sc
            used_ids.add(s["id"])

    out_dir.mkdir(parents=True, exist_ok=True)
    images_out = out_dir / "images"
    images_out.mkdir(exist_ok=True)
    bundle_samples = []
    converted: dict[str, str] = {}
    for s in samples:
        if s["id"] not in used_ids:
            continue
        src = samples_path.parent / s["image_path"]
        if s["image_path"] not in converted:
            converted[s["image_path"]] = _export_image(src, images_out, image_format)
        bundle_samples.append({**s, "image_path": f"images/{converted[s['image_path']]}"})

    bundle = {
        "schema_version": ATLAS_SCHEMA_VERSION,
        "dataset_version": dataset_version,
        "generated_at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "models": models,
        "samples": bundle_samples,
        "predictions_by_sample": by_sample,
    }
    validate_bundle(bundle)
    (out_dir / "bundle.json").write_text(json.dumps(bundle, separators=(",", ":")), "utf-8")
    return bundle


def validate_bundle(bundle: dict[str, Any]) -> None:
    """Validate against dataset/atlas-bundle.schema.json (needs the dev extra: jsonschema)."""
    import jsonschema
    from referencing import Registry, Resource

    from eval.schema import load_json_schema

    sample = load_json_schema("schema.json")
    atlas = load_json_schema("atlas-bundle.schema.json")
    res = Resource.from_contents(sample)
    # atlas-bundle refers to "schema.json" relative to its own $id.
    registry = Registry().with_resources(
        [(sample["$id"], res), ("https://retinaspot.dev/schemas/schema.json", res)]
    )
    jsonschema.Draft202012Validator(atlas, registry=registry).validate(bundle)


def _export_image(src: Path, dest_dir: Path, fmt: str) -> str:
    if fmt == "png":
        shutil.copy2(src, dest_dir / src.name)
        return src.name
    from PIL import Image

    name = src.with_suffix(f".{fmt}").name
    with Image.open(src) as im:
        im.save(dest_dir / name, quality=85, method=4)
    return name
