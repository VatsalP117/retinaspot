"""Unit tests for M0: JSON schemas, Retina coordinate transforms, and contract validation."""

from __future__ import annotations

import unittest

from eval.coords import (
    ScreenMeta,
    is_micro_target,
    logical_to_triple,
    norm_point_to_logical,
    physical_to_logical,
)
from eval.schema import load_json_schema, validate_sample_record


def _make_valid_sample() -> dict:
    return {
        "id": "rs-v1-0042",
        "split": "v1-eval",
        "source": "native-macos",
        "app_family": "native-appkit",
        "app_name": "System Settings",
        "theme": "dark",
        "image_path": "images/rs-v1-0042.png",
        "image_sha256": "a" * 64,
        "screen": {
            "logical_w": 1470,
            "logical_h": 956,
            "physical_w": 2940,
            "physical_h": 1912,
            "scale_factor": 2.0,
        },
        "instruction": "Turn off the 'Allow Handoff' toggle",
        "target": {
            "role": "AXCheckBox",
            "label": "Allow Handoff",
            "bbox_logical": [982, 412, 1020, 434],
            "bbox_physical": [1964, 824, 2040, 868],
            "bbox_norm": [0.668027, 0.430962, 0.693878, 0.453975],
            "area_pt2": 836,
        },
        "tags": ["native-appkit", "dark-low-contrast", "relative-spatial"],
        "metadata": {
            "window_count": 2,
            "fixture_seed": None,
            "captured_at": "2026-12-08T00:00:00Z",
        },
    }


class TestSchemasExist(unittest.TestCase):
    def test_all_json_schemas_parse(self) -> None:
        for fname in ("schema.json", "prediction.schema.json", "atlas-bundle.schema.json"):
            schema = load_json_schema(fname)
            self.assertEqual(schema["$schema"], "https://json-schema.org/draft/2020-12/schema")
            self.assertIn("properties", schema)


class TestRetinaCoords(unittest.TestCase):
    def test_retina_2x_transform(self) -> None:
        screen = ScreenMeta(
            logical_w=1470,
            logical_h=956,
            physical_w=2940,
            physical_h=1912,
            scale_factor=2.0,
        )
        triple = logical_to_triple((982, 412, 1020, 434), screen)
        self.assertEqual(triple.bbox_logical, (982.0, 412.0, 1020.0, 434.0))
        self.assertEqual(triple.bbox_physical, (1964.0, 824.0, 2040.0, 868.0))
        self.assertAlmostEqual(triple.bbox_norm[0], 982 / 1470, places=5)
        self.assertAlmostEqual(triple.bbox_norm[3], 434 / 956, places=5)
        self.assertEqual(triple.area_pt2, 836.0)
        self.assertEqual(physical_to_logical(triple.bbox_physical, screen), triple.bbox_logical)

    def test_external_1x_monitor_with_origin_offset(self) -> None:
        screen = ScreenMeta(
            logical_w=1920,
            logical_h=1080,
            physical_w=1920,
            physical_h=1080,
            scale_factor=1.0,
            origin_x=1470,
            origin_y=0,
        )
        triple = logical_to_triple((1570, 100, 1670, 140), screen, global_coords=True)
        self.assertEqual(triple.bbox_logical, (100.0, 100.0, 200.0, 140.0))
        self.assertEqual(triple.bbox_physical, (100.0, 100.0, 200.0, 140.0))
        self.assertEqual(triple.area_pt2, 4000.0)

    def test_scale_factor_mismatch_rejected(self) -> None:
        with self.assertRaises(ValueError):
            ScreenMeta(
                logical_w=1470,
                logical_h=956,
                physical_w=1470,  # Wrong for scale_factor=2.0!
                physical_h=956,
                scale_factor=2.0,
            )

    def test_clamping_and_out_of_bounds_rejection(self) -> None:
        screen = ScreenMeta(1000, 500, 2000, 1000, 2.0)
        with self.assertRaises(ValueError):
            logical_to_triple((-10, 10, 50, 50), screen, clamp=False)

        clamped = logical_to_triple((-10, 10, 50, 50), screen, clamp=True)
        self.assertEqual(clamped.bbox_logical, (0.0, 10.0, 50.0, 50.0))

    def test_micro_target_rule(self) -> None:
        self.assertTrue(is_micro_target((0, 0, 18, 40)))  # shortest side < 20pt
        self.assertTrue(is_micro_target((0, 0, 23, 23)))  # area < 576 pt^2
        self.assertFalse(is_micro_target((0, 0, 24, 24)))  # exactly 24x24 is not micro

    def test_norm_point_to_logical(self) -> None:
        screen = ScreenMeta(1470, 956, 2940, 1912, 2.0)
        self.assertEqual(norm_point_to_logical((0.5, 0.25), screen), (735.0, 239.0))


class TestSampleContractValidator(unittest.TestCase):
    def test_valid_sample_passes(self) -> None:
        self.assertEqual(validate_sample_record(_make_valid_sample()), [])

    def test_detects_silent_retina_mixing_bug(self) -> None:
        """Catch the classic macOS bug: storing logical coords inside bbox_physical."""
        bad = _make_valid_sample()
        bad["target"]["bbox_physical"] = list(bad["target"]["bbox_logical"])
        errors = validate_sample_record(bad)
        self.assertTrue(any("bbox_physical" in e for e in errors))

    def test_detects_invalid_tag_and_bad_area(self) -> None:
        bad = _make_valid_sample()
        bad["tags"].append("made-up-tag")
        bad["target"]["area_pt2"] = 99999
        errors = validate_sample_record(bad)
        self.assertTrue(any("Invalid tags" in e for e in errors))
        self.assertTrue(any("area_pt2" in e for e in errors))


if __name__ == "__main__":
    unittest.main()
