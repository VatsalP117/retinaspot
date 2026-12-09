"""Shared test helpers: synthetic fixture renders (no browser needed)."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw

from harvester.python.packager import MANIFEST_FORMAT

SCALE = 2.0
LW, LH = 1470, 956


def write_render(d: Path, *, seed: int = 3, theme: str = "dark", scale: float = SCALE) -> Path:
    pw, ph = int(LW * scale), int(LH * scale)
    img = Image.new("RGB", (pw, ph), (30, 30, 31))
    draw = ImageDraw.Draw(img)
    # Bright text-ish target and a dim, low-contrast target.
    draw.rectangle((110 * scale, 108 * scale, 150 * scale, 116 * scale), fill=(230, 230, 235))
    draw.ellipse((10 * scale, 10 * scale, 22 * scale, 22 * scale), fill=(52, 52, 56))
    name = f"spreadsheet-{theme}-s{seed}"
    png = d / f"{name}.png"
    img.save(png)
    manifest = {
        "format": MANIFEST_FORMAT,
        "scene": "spreadsheet",
        "app_name": "Gridline",
        "seed": seed,
        "theme": theme,
        "image": png.name,
        "image_sha256": hashlib.sha256(png.read_bytes()).hexdigest(),
        "screen": {
            "logical_w": LW,
            "logical_h": LH,
            "physical_w": pw,
            "physical_h": ph,
            "scale_factor": scale,
        },
        "window_count": 2,
        "captured_at": "2026-12-09T00:00:00Z",
        "renderer": {"playwright": "1.63.0", "chromium": "test", "platform": "test"},
        "stats": {"candidates": 2, "verified": 2, "rejected": 0},
        "targets": [
            {
                "target_id": "tb:share",
                "role": "button",
                "label": "Share",
                "instruction": "Share this spreadsheet",
                "hints": [],
                "bbox_logical": [100.0, 100.0, 160.0, 124.0],
                "visible_text": "Share",
            },
            {
                "target_id": "win:memo:close",
                "role": "button",
                "label": "Close",
                "instruction": "Close the background Standup Notes window",
                "hints": ["relative-spatial"],
                "bbox_logical": [10.0, 10.0, 22.0, 22.0],
                "visible_text": "",
            },
        ],
        "rejected": [],
    }
    mpath = d / f"{name}.json"
    mpath.write_text(json.dumps(manifest), "utf-8")
    return mpath
