"""Package fixture captures (`scene.json` + `screenshot.png`) into RetinaSpot sample records.

    retinaspot package-fixtures fixtures/out --out dataset/dev --split dev

Writes `<out>/samples.jsonl` and copies screenshots to `<out>/images/`. Every record
gets the triple box (logical / physical / normalised), measured auto-tags, and is
validated against both `eval.schema` (Retina geometry) and `dataset/schema.json`.
Output is deterministic: captures are processed in (scene, theme, seed) order.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from eval.coords import ScreenMeta, logical_to_triple
from eval.schema import load_json_schema, validate_sample_record
from harvester.python.seeds import check_seed
from harvester.python.tagger import TagInputs, auto_tags

CAPTURE_FORMAT = "retinaspot-fixture-capture/1"


@dataclass(frozen=True, slots=True)
class PackageResult:
    samples_path: Path
    n_samples: int
    n_images: int
    n_rejected_upstream: int


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def find_captures(root: Path) -> list[Path]:
    """All scene.json files under root, ordered by (scene, theme, seed)."""
    caps = []
    for p in root.rglob("scene.json"):
        data = json.loads(p.read_text(encoding="utf-8"))
        if data.get("format") != CAPTURE_FORMAT:
            raise ValueError(f"{p}: unsupported capture format {data.get('format')!r}")
        caps.append(((data["scene"], data["theme"], int(data["seed"])), p))
    return [p for _, p in sorted(caps)]


def capture_to_samples(
    cap: dict[str, Any],
    *,
    image_rel: str,
    image_sha256: str,
    split: str,
    id_prefix: str,
    first_id: int,
    captured_at: str,
) -> list[dict[str, Any]]:
    screen = ScreenMeta.from_dict(cap["screen"])
    app_family = "electron-web"
    out = []
    for k, t in enumerate(cap["targets"]):
        triple = logical_to_triple(tuple(t["bbox_logical"]), screen)
        tags = auto_tags(
            TagInputs(
                app_family=app_family,
                theme=cap["theme"],
                bbox_logical=triple.bbox_logical,
                icon_only=bool(t["icon_only"]),
                dense_grid=bool(t["dense_grid"]),
                relative_spatial=bool(t["relative_spatial"]),
                overlay=bool(cap["overlay"]),
                window_count=int(cap["window_count"]),
                contrast_ratio=t.get("contrast_ratio"),
            )
        )
        out.append(
            {
                "id": f"{id_prefix}-{first_id + k:04d}",
                "split": split,
                "source": "playwright-fixture",
                "app_family": app_family,
                "app_name": cap["app_name"],
                "theme": cap["theme"],
                "image_path": image_rel,
                "image_sha256": image_sha256,
                "screen": screen.to_dict(),
                "instruction": t["instruction"],
                "target": {
                    "role": t["role"],
                    "label": t["label"],
                    "bbox_logical": list(triple.bbox_logical),
                    "bbox_physical": list(triple.bbox_physical),
                    "bbox_norm": list(triple.bbox_norm),
                    "area_pt2": triple.area_pt2,
                },
                "tags": tags,
                "metadata": {
                    "window_count": int(cap["window_count"]),
                    "fixture_seed": int(cap["seed"]),
                    "captured_at": captured_at,
                },
            }
        )
    return out


def _jsonschema_validator() -> Any | None:
    try:
        import jsonschema
    except ImportError:  # optional dev dependency
        return None
    schema = load_json_schema("schema.json")
    return jsonschema.Draft202012Validator(schema)


def package(
    captures_root: Path,
    out_dir: Path,
    *,
    split: str,
    id_prefix: str = "rs-v1",
    start_id: int = 1,
    captured_at: str = "1970-01-01T00:00:00Z",
) -> PackageResult:
    caps = find_captures(captures_root)
    if not caps:
        raise ValueError(f"no scene.json captures under {captures_root}")
    images_dir = out_dir / "images"
    images_dir.mkdir(parents=True, exist_ok=True)
    validator = _jsonschema_validator()

    records: list[dict[str, Any]] = []
    rejected = 0
    next_id = start_id
    for cap_path in caps:
        cap = json.loads(cap_path.read_text(encoding="utf-8"))
        check_seed(split, int(cap["seed"]))
        rejected += len(cap.get("rejected", []))
        if not cap["targets"]:
            continue
        name = f"{cap['scene']}-{cap['theme']}-s{cap['seed']}.png"
        src = cap_path.parent / cap["image"]
        dst = images_dir / name
        shutil.copyfile(src, dst)
        recs = capture_to_samples(
            cap,
            image_rel=f"images/{name}",
            image_sha256=sha256_file(dst),
            split=split,
            id_prefix=id_prefix,
            first_id=next_id,
            captured_at=captured_at,
        )
        next_id += len(recs)
        records.extend(recs)

    problems: list[str] = []
    for rec in records:
        problems += [f"{rec['id']}: {e}" for e in validate_sample_record(rec)]
        if validator is not None:
            problems += [f"{rec['id']}: schema: {e.message}" for e in validator.iter_errors(rec)]
    if problems:
        raise ValueError("packaged records failed validation:\n  " + "\n  ".join(problems[:20]))

    samples_path = out_dir / "samples.jsonl"
    with samples_path.open("w", encoding="utf-8") as fh:
        for rec in records:
            fh.write(json.dumps(rec, separators=(",", ":")) + "\n")
    return PackageResult(
        samples_path=samples_path,
        n_samples=len(records),
        n_images=len({r["image_path"] for r in records}),
        n_rejected_upstream=rejected,
    )
