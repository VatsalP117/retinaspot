"""Tests for the taxonomy auto-tagger, fixture packager, and overlay renderer."""

from __future__ import annotations

import json
from pathlib import Path

import jsonschema
import pytest
from conftest import LH, LW, SCALE
from conftest import write_render as _write_render
from PIL import Image

from eval.schema import load_json_schema
from harvester.python.overlay import render_overlays
from harvester.python.packager import (
    PackagingError,
    package_fixture_renders,
)
from harvester.python.tagger import auto_tags, contrast_ratio_of_pixels

# ---------------------------------------------------------------- tagger


def _tags(**kw):
    base = dict(
        app_family="electron-web",
        theme="light",
        bbox_logical=(100.0, 100.0, 200.0, 140.0),
        visible_text="Share",
        window_count=1,
    )
    base.update(kw)
    return auto_tags(**base)


def test_plain_text_button_only_family_tag():
    assert _tags() == ["electron-web"]


def test_icon_only_and_micro_target():
    tags = _tags(visible_text="", bbox_logical=(10.0, 10.0, 24.0, 24.0))
    assert tags == ["icon-only", "micro-target", "electron-web"]


def test_micro_target_by_short_side():
    # 200x19 pt: big area but shortest side < 20 pt
    assert "micro-target" in _tags(bbox_logical=(0.0, 0.0, 200.0, 19.0))
    assert "micro-target" not in _tags(bbox_logical=(0.0, 0.0, 24.0, 24.0))


def test_hints_and_multi_window_pass_through_in_canonical_order():
    tags = _tags(hints=["relative-spatial", "dense-grid"], window_count=2)
    assert tags == ["dense-grid", "relative-spatial", "electron-web", "multi-window"]


def test_unknown_hint_rejected():
    with pytest.raises(ValueError):
        _tags(hints=["micro-target"])  # geometric tags are computed, never asserted


def test_dark_low_contrast_requires_dark_theme_and_low_ratio():
    assert "dark-low-contrast" in _tags(theme="dark", contrast_ratio=1.8)
    assert "dark-low-contrast" not in _tags(theme="dark", contrast_ratio=9.0)
    assert "dark-low-contrast" not in _tags(theme="light", contrast_ratio=1.8)
    assert "dark-low-contrast" not in _tags(theme="dark", contrast_ratio=None)


def test_contrast_ratio_black_white_is_21():
    px = [(0, 0, 0)] * 50 + [(255, 255, 255)] * 50
    assert contrast_ratio_of_pixels(px) == pytest.approx(21.0, rel=1e-3)


def test_contrast_ratio_sees_thin_glyphs():
    # 0.5% foreground pixels (a thin "I" in a wide header cell) must still count.
    px = [(38, 38, 40)] * 995 + [(229, 229, 234)] * 5
    assert contrast_ratio_of_pixels(px) > 8


# ---------------------------------------------------------------- packager


def test_package_produces_schema_valid_records(tmp_path: Path):
    src = tmp_path / "renders"
    src.mkdir()
    _write_render(src)
    out = tmp_path / "pkg"
    result = package_fixture_renders(src, out, split="dev", start_index=7)

    schema = load_json_schema("schema.json")
    lines = (out / "samples.jsonl").read_text().splitlines()
    assert len(lines) == 2
    for line in lines:
        jsonschema.validate(json.loads(line), schema)
    assert (out / "images" / "spreadsheet-dark-s3.png").exists()

    share, close = result.records
    assert share["id"] == "rs-v1-0007" and close["id"] == "rs-v1-0008"
    assert share["target"]["bbox_physical"] == [200.0, 200.0, 320.0, 248.0]
    assert share["target"]["bbox_norm"][0] == pytest.approx(100 / LW, abs=1e-6)
    assert share["tags"] == ["electron-web", "multi-window"]
    assert close["tags"] == [
        "icon-only",
        "micro-target",
        "relative-spatial",
        "dark-low-contrast",
        "electron-web",
        "multi-window",
    ]
    assert close["metadata"]["target_ref"] == "win:memo:close"
    assert close["metadata"]["fixture_seed"] == 3


def test_package_at_scale_1(tmp_path: Path):
    _write_render(tmp_path, scale=1.0)
    rec = package_fixture_renders(tmp_path, None).records[0]
    assert rec["screen"]["physical_w"] == LW
    assert rec["target"]["bbox_physical"] == rec["target"]["bbox_logical"]


def test_package_rejects_tampered_image(tmp_path: Path):
    _write_render(tmp_path)
    png = tmp_path / "spreadsheet-dark-s3.png"
    Image.new("RGB", (int(LW * SCALE), int(LH * SCALE))).save(png)
    with pytest.raises(PackagingError, match="sha256"):
        package_fixture_renders(tmp_path, None)


def test_package_rejects_empty_dir(tmp_path: Path):
    with pytest.raises(PackagingError):
        package_fixture_renders(tmp_path, None)


def test_overlay_renders_one_image_per_screenshot(tmp_path: Path):
    src = tmp_path / "renders"
    src.mkdir()
    _write_render(src, seed=1)
    _write_render(src, seed=2, theme="light")
    out = tmp_path / "pkg"
    package_fixture_renders(src, out)
    written = render_overlays(out / "samples.jsonl", tmp_path / "ov")
    assert len(written) == 2
    with Image.open(written[0]) as im:
        assert im.size == (int(LW * SCALE), int(LH * SCALE))
