"""Tests for fixture packaging: auto-tagging, seed firewall, record generation, overlays."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from PIL import Image

from eval.schema import validate_sample_record
from harvester.python.overlay import overlay_samples, overlay_scene
from harvester.python.package_fixtures import package
from harvester.python.seeds import check_seed
from harvester.python.tagger import TagInputs, auto_tags


def _tags(**kw) -> list[str]:
    base = dict(
        app_family="electron-web",
        theme="light",
        bbox_logical=(0.0, 0.0, 100.0, 40.0),
        icon_only=False,
        dense_grid=False,
        relative_spatial=False,
        overlay=False,
        window_count=1,
        contrast_ratio=10.0,
    )
    base.update(kw)
    return auto_tags(TagInputs(**base))


class TestTagger:
    def test_plain_target_only_has_family(self) -> None:
        assert _tags() == ["electron-web"]

    def test_measured_tags_in_canonical_order(self) -> None:
        tags = _tags(
            theme="dark",
            bbox_logical=(10, 10, 24, 24),
            icon_only=True,
            dense_grid=True,
            relative_spatial=True,
            overlay=True,
            window_count=3,
            contrast_ratio=2.1,
        )
        assert tags == [
            "icon-only",
            "micro-target",
            "dense-grid",
            "relative-spatial",
            "overlapping-modal",
            "dark-low-contrast",
            "electron-web",
            "multi-window",
        ]

    def test_low_contrast_only_counts_in_dark_mode(self) -> None:
        assert "dark-low-contrast" not in _tags(theme="light", contrast_ratio=1.5)
        assert "dark-low-contrast" not in _tags(theme="dark", contrast_ratio=4.5)
        assert "dark-low-contrast" in _tags(theme="dark", contrast_ratio=4.49)


class TestSeedFirewall:
    def test_ranges_are_disjoint(self) -> None:
        check_seed("v1-eval", 1)
        check_seed("dev", 10_000)
        check_seed("train-disjoint", 1_000_000)
        with pytest.raises(ValueError):
            check_seed("train-disjoint", 42)  # an eval seed must never become training data
        with pytest.raises(ValueError):
            check_seed("v1-eval", 10_000)
        with pytest.raises(ValueError):
            check_seed("nope", 1)


def _write_capture(root: Path, *, seed: int, theme: str, scale: float = 2.0) -> Path:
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


class TestPackager:
    def test_packages_valid_records_with_retina_math(self, tmp_path: Path) -> None:
        caps = tmp_path / "caps"
        _write_capture(caps, seed=10002, theme="light")
        _write_capture(caps, seed=10001, theme="dark")
        res = package(caps, tmp_path / "ds", split="dev", captured_at="2026-12-12T00:00:00Z")
        assert (res.n_samples, res.n_images, res.n_rejected_upstream) == (4, 2, 2)

        recs = [json.loads(line) for line in res.samples_path.read_text().splitlines()]
        assert [r["id"] for r in recs] == ["rs-v1-0001", "rs-v1-0002", "rs-v1-0003", "rs-v1-0004"]
        # Deterministic (scene, theme, seed) order: dark before light.
        assert recs[0]["theme"] == "dark" and recs[0]["metadata"]["fixture_seed"] == 10001
        for r in recs:
            assert validate_sample_record(r) == []
            assert (tmp_path / "ds" / r["image_path"]).exists()

        bold = recs[0]
        assert bold["target"]["bbox_physical"] == [201.0, 101.0, 233.0, 133.0]
        assert bold["tags"] == ["icon-only", "micro-target", "dark-low-contrast", "electron-web"]
        light_bold = recs[2]
        assert "dark-low-contrast" not in light_bold["tags"]
        cell = recs[1]
        assert cell["tags"] == ["dense-grid", "relative-spatial", "electron-web"]

    def test_output_is_byte_stable(self, tmp_path: Path) -> None:
        caps = tmp_path / "caps"
        _write_capture(caps, seed=10001, theme="light")
        a = package(caps, tmp_path / "a", split="dev", captured_at="2026-12-12T00:00:00Z")
        b = package(caps, tmp_path / "b", split="dev", captured_at="2026-12-12T00:00:00Z")
        assert a.samples_path.read_bytes() == b.samples_path.read_bytes()

    def test_refuses_seed_from_another_split(self, tmp_path: Path) -> None:
        caps = tmp_path / "caps"
        _write_capture(caps, seed=5, theme="light")
        with pytest.raises(ValueError, match="outside the dev range"):
            package(caps, tmp_path / "ds", split="dev")

    def test_1x_external_display_capture(self, tmp_path: Path) -> None:
        caps = tmp_path / "caps"
        _write_capture(caps, seed=10001, theme="light", scale=1.0)
        res = package(caps, tmp_path / "ds", split="dev")
        rec = json.loads(res.samples_path.read_text().splitlines()[0])
        assert rec["target"]["bbox_physical"] == rec["target"]["bbox_logical"]
        assert validate_sample_record(rec) == []


class TestOverlay:
    def test_scene_and_samples_overlays_draw_at_physical_scale(self, tmp_path: Path) -> None:
        caps = tmp_path / "caps"
        scene = _write_capture(caps, seed=10001, theme="light")
        out = overlay_scene(scene)
        img = Image.open(out)
        assert img.size == (2940, 1912)
        # Box edge for tb-bold is drawn at physical x=201 (logical 100.5 * 2), not at x=100.
        assert img.getpixel((201, 115)) != (240, 240, 240)
        assert img.getpixel((100, 115)) == (240, 240, 240)

        res = package(caps, tmp_path / "ds", split="dev")
        outs = overlay_samples(res.samples_path, tmp_path / "ov")
        assert len(outs) == 1 and outs[0].exists()
