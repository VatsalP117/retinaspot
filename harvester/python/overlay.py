"""Debug overlay: draw ground-truth boxes onto screenshots for visual spot-checks.

Works on both fixture captures (`scene.json`) and packaged sample records (JSONL),
always drawing from `bbox_logical * scale_factor` so a logical/physical mix-up shows
up immediately as boxes that are half-size or shifted.

    uv run python -m harvester.python.overlay fixtures/out/spreadsheet/light-s1/scene.json
    uv run python -m harvester.python.overlay dataset/dev/samples.jsonl --out /tmp/overlays
"""

from __future__ import annotations

import argparse
import json
from collections.abc import Iterable
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

COLORS = [
    (255, 59, 48),
    (52, 199, 89),
    (0, 122, 255),
    (255, 149, 0),
    (175, 82, 222),
    (255, 45, 85),
    (90, 200, 250),
    (255, 204, 0),
]


def _font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    for name in ("DejaVuSans.ttf", "Arial.ttf", "Helvetica.ttc"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def draw_boxes(
    image_path: Path,
    boxes: Iterable[tuple[str, tuple[float, float, float, float]]],
    scale: float,
    out_path: Path,
) -> Path:
    """Draw labelled logical boxes (scaled to physical pixels) and the centre crosshair."""
    img = Image.open(image_path).convert("RGB")
    draw = ImageDraw.Draw(img)
    font = _font(int(11 * scale))
    lw = max(1, int(round(scale)))
    for i, (_label, (x1, y1, x2, y2)) in enumerate(boxes):
        c = COLORS[i % len(COLORS)]
        px = [v * scale for v in (x1, y1, x2, y2)]
        draw.rectangle(px, outline=c, width=lw)
        cx, cy = (px[0] + px[2]) / 2, (px[1] + px[3]) / 2
        r = 4 * scale
        draw.line([cx - r, cy, cx + r, cy], fill=c, width=lw)
        draw.line([cx, cy - r, cx, cy + r], fill=c, width=lw)
        tx, ty = px[0], max(0.0, px[1] - 14 * scale)
        bbox = draw.textbbox((tx, ty), f"{i}", font=font)
        draw.rectangle(bbox, fill=c)
        draw.text((tx, ty), f"{i}", fill=(255, 255, 255), font=font)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def overlay_scene(scene_json: Path, out: Path | None = None) -> Path:
    cap = json.loads(scene_json.read_text(encoding="utf-8"))
    scale = float(cap["screen"]["scale_factor"])
    boxes = [(t["target"], tuple(t["bbox_logical"])) for t in cap["targets"]]
    image = scene_json.parent / cap["image"]
    out_path = out or scene_json.parent / "overlay.png"
    return draw_boxes(image, boxes, scale, out_path)  # type: ignore[arg-type]


def overlay_samples(samples_path: Path, out_dir: Path) -> list[Path]:
    """One overlay per distinct image, with every sample on that image drawn."""
    by_image: dict[str, list[dict]] = {}
    for line in samples_path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            rec = json.loads(line)
            by_image.setdefault(rec["image_path"], []).append(rec)
    outs = []
    for image_rel, recs in sorted(by_image.items()):
        scale = float(recs[0]["screen"]["scale_factor"])
        boxes = [(r["id"], tuple(r["target"]["bbox_logical"])) for r in recs]
        out_path = out_dir / Path(image_rel).name
        outs.append(draw_boxes(samples_path.parent / image_rel, boxes, scale, out_path))  # type: ignore[arg-type]
    return outs


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("path", type=Path, help="scene.json or samples .jsonl")
    ap.add_argument(
        "--out", type=Path, default=None, help="output file (scene) or directory (jsonl)"
    )
    args = ap.parse_args(argv)
    if args.path.suffix == ".jsonl":
        outs = overlay_samples(args.path, args.out or args.path.parent / "overlays")
        print(f"wrote {len(outs)} overlay(s) to {outs[0].parent if outs else args.out}")
    else:
        print(f"wrote {overlay_scene(args.path, args.out)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
