"""Shared test helpers: synthetic fixture captures and packaged datasets."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from PIL import Image

from harvester.python.package_fixtures import package


def write_capture(root: Path, *, seed: int, theme: str, scale: float = 2.0) -> Path:
    lw, lh = 1470, 956
    d = root / "spreadsheet" / f"{theme}-s{seed}"
    d.mkdir(parents=True)
    Image.new("RGB", (int(lw * scale), int(lh * scale)), (240, 240, 240)).save(d / "screenshot.png")
    cap = {
        "format": "retinaspot-fixture-capture/1",
        "scene": "spreadsheet",
        "app_name": "Tabulate",
        "seed": seed,
        "theme": theme,
        "screen": {
            "logical_w": lw,
            "logical_h": lh,
            "physical_w": int(lw * scale),
            "physical_h": int(lh * scale),
            "scale_factor": scale,
        },
        "window_count": 1,
        "overlay": False,
        "image": "screenshot.png",
        "targets": [
            {
                "target": "tb-bold",
                "instruction": "Make the selected text bold",
                "role": "button",
                "label": "Bold",
                "bbox_logical": [100.5, 50.5, 116.5, 66.5],
                "visible_fraction": 1,
                "icon_only": True,
                "contrast_ratio": 3.2,
                "relative_spatial": False,
                "dense_grid": False,
            },
            {
                "target": "cell-1-3",
                "instruction": "Click the Region cell for invoice INV-10002",
                "role": "gridcell",
                "label": "EMEA",
                "bbox_logical": [400, 300, 466, 321],
                "visible_fraction": 1,
                "icon_only": False,
                "contrast_ratio": 13.0,
                "relative_spatial": True,
                "dense_grid": True,
            },
        ],
        "rejected": [{"target": "filter-7", "reason": "partially-occluded(0.60)"}],
    }
    (d / "scene.json").write_text(json.dumps(cap))
    return d / "scene.json"


@pytest.fixture
def dev_dataset(tmp_path: Path) -> Path:
    """A packaged dev dataset (4 samples on 2 images); returns samples.jsonl."""
    caps = tmp_path / "caps"
    write_capture(caps, seed=10001, theme="light")
    write_capture(caps, seed=10001, theme="dark")
    res = package(caps, tmp_path / "ds", split="dev", captured_at="2026-12-12T00:00:00Z")
    return res.samples_path
