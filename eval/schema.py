"""Zero-dependency contract validator for RetinaSpot sample & prediction records.

Validates both structural rules (matching `dataset/schema.json`) and geometric
Retina coordinate invariants (which JSON Schema alone cannot express).
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from eval.coords import ScreenMeta

SAMPLE_ID_RE = re.compile(r"^rs-v[0-9]+-[0-9]{4,}$")
SHA256_RE = re.compile(r"^[a-f0-9]{64}$")

VALID_SPLITS = frozenset({"v1-eval", "dev", "train-disjoint"})
VALID_SOURCES = frozenset({"native-macos", "playwright-fixture"})
VALID_APP_FAMILIES = frozenset({"native-appkit", "electron-web"})
VALID_THEMES = frozenset({"dark", "light"})
VALID_TAGS = frozenset(
    {
        "icon-only",
        "micro-target",
        "dense-grid",
        "relative-spatial",
        "overlapping-modal",
        "dark-low-contrast",
        "native-appkit",
        "electron-web",
        "multi-window",
    }
)
VALID_PARSE_STATUSES = frozenset({"ok", "out_of_bounds", "parse_error", "refused", "timeout"})

SCHEMA_DIR = Path(__file__).resolve().parent.parent / "dataset"


def load_json_schema(name: str = "schema.json") -> dict[str, Any]:
    """Load a schema file from `dataset/`."""
    path = SCHEMA_DIR / name
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _check_bbox4(
    val: Any, name: str, errors: list[str]
) -> tuple[float, float, float, float] | None:
    if (
        not isinstance(val, list)
        or len(val) != 4
        or not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in val)
    ):
        errors.append(f"{name} must be a 4-number array [x1, y1, x2, y2]")
        return None
    x1, y1, x2, y2 = (float(v) for v in val)
    if x2 <= x1 or y2 <= y1:
        errors.append(f"{name} must satisfy x1 < x2 and y1 < y2, got {val}")
        return None
    return (x1, y1, x2, y2)


def validate_sample_record(record: dict[str, Any]) -> list[str]:
    """Return a list of validation errors for a sample record (empty list == valid)."""
    errors: list[str] = []
    if not isinstance(record, dict):
        return ["Sample record must be a JSON object"]

    required = {
        "id",
        "split",
        "source",
        "app_family",
        "app_name",
        "theme",
        "image_path",
        "image_sha256",
        "screen",
        "instruction",
        "target",
        "tags",
        "metadata",
    }
    missing = sorted(required - set(record.keys()))
    if missing:
        errors.append(f"Missing required keys: {missing}")
        return errors

    extra = sorted(set(record.keys()) - required)
    if extra:
        errors.append(f"Unexpected top-level keys: {extra}")

    if not isinstance(record["id"], str) or not SAMPLE_ID_RE.match(record["id"]):
        errors.append(f"Invalid sample id: {record['id']!r}")
    if record["split"] not in VALID_SPLITS:
        errors.append(f"Invalid split: {record['split']!r}")
    if record["source"] not in VALID_SOURCES:
        errors.append(f"Invalid source: {record['source']!r}")
    if record["app_family"] not in VALID_APP_FAMILIES:
        errors.append(f"Invalid app_family: {record['app_family']!r}")
    if not isinstance(record["app_name"], str) or not record["app_name"].strip():
        errors.append("app_name must be a non-empty string")
    if record["theme"] not in VALID_THEMES:
        errors.append(f"Invalid theme: {record['theme']!r}")
    if not isinstance(record["image_path"], str) or not record["image_path"].strip():
        errors.append("image_path must be a non-empty string")
    if not isinstance(record["image_sha256"], str) or not SHA256_RE.match(record["image_sha256"]):
        errors.append(
            f"image_sha256 must be 64 lowercase hex chars, got {record['image_sha256']!r}"
        )
    if not isinstance(record["instruction"], str) or not record["instruction"].strip():
        errors.append("instruction must be a non-empty string")

    # Validate screen metadata
    screen: ScreenMeta | None = None
    if not isinstance(record["screen"], dict):
        errors.append("screen must be an object")
    else:
        try:
            screen = ScreenMeta.from_dict(record["screen"])
        except (KeyError, TypeError, ValueError) as exc:
            errors.append(f"Invalid screen metadata: {exc}")

    # Validate target and cross-space Retina geometric consistency
    target = record["target"]
    if not isinstance(target, dict):
        errors.append("target must be an object")
    else:
        t_req = {"role", "label", "bbox_logical", "bbox_physical", "bbox_norm", "area_pt2"}
        t_missing = sorted(t_req - set(target.keys()))
        if t_missing:
            errors.append(f"target missing keys: {t_missing}")
        else:
            b_log = _check_bbox4(target["bbox_logical"], "target.bbox_logical", errors)
            b_phys = _check_bbox4(target["bbox_physical"], "target.bbox_physical", errors)
            b_norm = _check_bbox4(target["bbox_norm"], "target.bbox_norm", errors)

            if b_norm is not None and any(v < 0.0 or v > 1.0 for v in b_norm):
                errors.append(f"target.bbox_norm values must lie in [0, 1], got {b_norm}")

            if (
                screen is not None
                and b_log is not None
                and b_phys is not None
                and b_norm is not None
            ):
                # 1. Logical box must fit inside screen logical bounds
                if (
                    b_log[0] < 0
                    or b_log[1] < 0
                    or b_log[2] > screen.logical_w
                    or b_log[3] > screen.logical_h
                ):
                    errors.append(
                        f"target.bbox_logical {b_log} exceeds screen "
                        f"({screen.logical_w}x{screen.logical_h})"
                    )
                # 2. Physical box must match logical * scale_factor (within 1.5px rounding)
                for idx, (lv, pv) in enumerate(zip(b_log, b_phys, strict=True)):
                    if abs(lv * screen.scale_factor - pv) > 1.5:
                        errors.append(
                            f"bbox_physical[{idx}]={pv} inconsistent with "
                            f"bbox_logical[{idx}]*scale_factor={lv * screen.scale_factor}"
                        )
                # 3. Normalized box must match logical / screen dims (within 1e-3)
                denoms = (screen.logical_w, screen.logical_h, screen.logical_w, screen.logical_h)
                for idx, (lv, nv, denom) in enumerate(zip(b_log, b_norm, denoms, strict=True)):
                    if abs((lv / denom) - nv) > 1e-3:
                        errors.append(
                            f"bbox_norm[{idx}]={nv} inconsistent with "
                            f"bbox_logical[{idx}]/screen={lv / denom:.6f}"
                        )
                # 4. area_pt2 must match logical area
                expected_area = (b_log[2] - b_log[0]) * (b_log[3] - b_log[1])
                area = target["area_pt2"]
                if not isinstance(area, (int, float)) or abs(float(area) - expected_area) > 1.0:
                    errors.append(
                        f"target.area_pt2={area} inconsistent with logical area {expected_area:.2f}"
                    )

    # Validate tags
    tags = record["tags"]
    if not isinstance(tags, list):
        errors.append("tags must be a list")
    else:
        invalid_tags = [t for t in tags if t not in VALID_TAGS]
        if invalid_tags:
            errors.append(f"Invalid tags: {invalid_tags}")
        if len(set(tags)) != len(tags):
            errors.append("tags must not contain duplicates")

    # Validate metadata
    meta = record["metadata"]
    if not isinstance(meta, dict):
        errors.append("metadata must be an object")
    else:
        for k in ("window_count", "fixture_seed", "captured_at"):
            if k not in meta:
                errors.append(f"metadata missing key: {k}")
        if "window_count" in meta and (
            not isinstance(meta["window_count"], int)
            or isinstance(meta["window_count"], bool)
            or meta["window_count"] < 1
        ):
            errors.append("metadata.window_count must be an integer >= 1")

    return errors


SCHEMA_FILES = ("schema.json", "prediction.schema.json", "atlas-bundle.schema.json")


def jsonschema_errors(obj: Any, schema_file: str) -> list[str]:
    """Strict JSON Schema validation (needs the `jsonschema` dev extra).

    All dataset schemas are registered by their `$id`, so cross-file `$ref`s resolve offline.
    """
    import jsonschema
    from referencing import Registry, Resource

    schemas = {name: load_json_schema(name) for name in SCHEMA_FILES}
    registry = Registry().with_resources(
        (s["$id"], Resource.from_contents(s)) for s in schemas.values()
    )
    validator = jsonschema.Draft202012Validator(schemas[schema_file], registry=registry)
    return [
        f"{'/'.join(str(p) for p in e.absolute_path) or '<root>'}: {e.message}"
        for e in validator.iter_errors(obj)
    ]
