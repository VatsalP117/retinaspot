"""Debug overlays: draw ground-truth boxes onto screenshots for visual spot-checks.

Boxes are drawn from `bbox_physical` directly onto the physical-pixel PNG, so a
misaligned overlay exposes a logical↔physical (Retina) conversion bug immediately.
"""

from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path
from typing import Any

PALETTE = [
    (255, 45, 85),
    (0, 199, 190),
    (255, 159, 10),
    (94, 92, 230),
    (52, 199, 89),
    (255, 55, 255),
    (10, 132, 255),
    (255, 214, 10),
]


def load_samples(path: Path) -> list[dict[str, Any]]:
    return [json.loads(line) for line in path.read_text("utf-8").splitlines() if line.strip()]


def render_overlays(samples_path: Path, out_dir: Path, *, limit: int | None = None) -> list[Path]:
    """Write one overlay PNG per screenshot, with every sample on it boxed and numbered."""
    from PIL import Image, ImageDraw, ImageFont

    dataset_dir = samples_path.parent
    by_image: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for s in load_samples(samples_path):
        by_image[s["image_path"]].append(s)

    out_dir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for n, (image_path, samples) in enumerate(sorted(by_image.items())):
        if limit is not None and n >= limit:
            break
        img = Image.open(dataset_dir / image_path).convert("RGB")
        scale = samples[0]["screen"]["scale_factor"]
        expected = (samples[0]["screen"]["physical_w"], samples[0]["screen"]["physical_h"])
        if img.size != expected:
            raise ValueError(f"{image_path}: image is {img.size}, records say {expected}")
        draw = ImageDraw.Draw(img)
        font = ImageFont.load_default(size=max(10, int(11 * scale)))
        lw = max(1, round(scale))
        for i, s in enumerate(samples):
            color = PALETTE[i % len(PALETTE)]
            x1, y1, x2, y2 = s["target"]["bbox_physical"]
            draw.rectangle((x1, y1, x2, y2), outline=color, width=lw)
            cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
            arm = 4 * scale
            draw.line((cx - arm, cy, cx + arm, cy), fill=color, width=lw)
            draw.line((cx, cy - arm, cx, cy + arm), fill=color, width=lw)
            tag = s["id"].rsplit("-", 1)[-1]
            tx, ty = x1, max(0, y1 - 14 * scale)
            box = draw.textbbox((tx, ty), tag, font=font)
            draw.rectangle(box, fill=color)
            draw.text((tx, ty), tag, fill=(0, 0, 0), font=font)
        dest = out_dir / Path(image_path).name.replace(".png", ".overlay.png")
        img.save(dest)
        legend = out_dir / Path(image_path).name.replace(".png", ".overlay.txt")
        legend.write_text(
            "".join(f"{s['id']}  {','.join(s['tags'])}\n    {s['instruction']}\n" for s in samples),
            "utf-8",
        )
        written.append(dest)
    return written
