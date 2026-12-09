"""Package fixture render manifests (fixtures/capture.ts output) into sample records.

Input:  a directory of `<scene>-<theme>-s<seed>.json` manifests + their PNGs.
Output: `<out>/samples.jsonl`, `<out>/images/*.png`, `<out>/summary.json`.

Every record gets triple boxes from `eval.coords.logical_to_triple`, auto-tags from
`harvester.python.tagger`, and must pass `eval.schema.validate_sample_record`.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from eval.coords import ScreenMeta, logical_to_triple
from eval.schema import validate_sample_record
from harvester.python.tagger import auto_tags, target_contrast_ratio

MANIFEST_FORMAT = "retinaspot-fixture-render/1"


class PackagingError(RuntimeError):
    pass


@dataclass(frozen=True)
class PackageResult:
    records: list[dict[str, Any]]
    summary: dict[str, Any]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_manifests(in_dir: Path) -> list[tuple[Path, dict[str, Any]]]:
    manifests = []
    for path in in_dir.glob("*.json"):
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("format") != MANIFEST_FORMAT:
            continue
        manifests.append((path, data))
    # Stable, human-meaningful order: scene, seed, then light before dark.
    manifests.sort(key=lambda pm: (pm[1]["scene"], pm[1]["seed"], pm[1]["theme"] != "light"))
    return manifests


def package_fixture_renders(
    in_dir: Path,
    out_dir: Path | None,
    *,
    split: str = "dev",
    version: int = 1,
    start_index: int = 1,
) -> PackageResult:
    """Convert render manifests into validated sample records.

    With `out_dir=None` nothing is written (dry run / tests).
    """
    from PIL import Image  # lazy: only packaging needs Pillow

    manifests = load_manifests(in_dir)
    if not manifests:
        raise PackagingError(f"No fixture manifests ({MANIFEST_FORMAT}) found in {in_dir}")

    records: list[dict[str, Any]] = []
    renderers: Counter[str] = Counter()
    idx = start_index
    for mpath, m in manifests:
        img_path = mpath.parent / m["image"]
        if not img_path.exists():
            raise PackagingError(f"{mpath.name}: image {m['image']} missing")
        sha = sha256_file(img_path)
        if sha != m["image_sha256"]:
            raise PackagingError(
                f"{mpath.name}: image sha256 mismatch (file changed after capture?)"
            )
        screen = ScreenMeta.from_dict(m["screen"])
        image = Image.open(img_path)
        if image.size != (screen.physical_w, screen.physical_h):
            raise PackagingError(
                f"{mpath.name}: PNG is {image.size}, manifest says "
                f"{screen.physical_w}x{screen.physical_h}"
            )
        r = m["renderer"]
        renderers[f"{r['platform']} chromium {r['chromium']} playwright {r['playwright']}"] += 1

        for t in m["targets"]:
            triple = logical_to_triple(tuple(t["bbox_logical"]), screen)
            contrast = target_contrast_ratio(image, triple.bbox_physical)
            tags = auto_tags(
                app_family="electron-web",
                theme=m["theme"],
                bbox_logical=triple.bbox_logical,
                visible_text=t["visible_text"],
                window_count=m["window_count"],
                hints=t["hints"],
                contrast_ratio=contrast,
            )
            record = {
                "id": f"rs-v{version}-{idx:04d}",
                "split": split,
                "source": "playwright-fixture",
                "app_family": "electron-web",
                "app_name": m["app_name"],
                "theme": m["theme"],
                "image_path": f"images/{m['image']}",
                "image_sha256": sha,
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
                    "window_count": m["window_count"],
                    "fixture_seed": m["seed"],
                    "captured_at": m["captured_at"],
                    "scene": m["scene"],
                    "target_ref": t["target_id"],
                },
            }
            errors = validate_sample_record(record)
            if errors:
                raise PackagingError(f"{record['id']} ({t['target_id']}): {errors}")
            records.append(record)
            idx += 1

    summary = {
        "split": split,
        "version": version,
        "samples": len(records),
        "images": len(manifests),
        "by_scene": dict(Counter(r["metadata"]["scene"] for r in records)),
        "by_theme": dict(Counter(r["theme"] for r in records)),
        "by_tag": dict(Counter(tag for r in records for tag in r["tags"])),
        "renderers": dict(renderers),
    }

    if out_dir is not None:
        images_dir = out_dir / "images"
        images_dir.mkdir(parents=True, exist_ok=True)
        for mpath, m in manifests:
            shutil.copy2(mpath.parent / m["image"], images_dir / m["image"])
        with (out_dir / "samples.jsonl").open("w", encoding="utf-8") as fh:
            for rec in records:
                fh.write(json.dumps(rec, separators=(",", ":")) + "\n")
        (out_dir / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", "utf-8")

    return PackageResult(records=records, summary=summary)
