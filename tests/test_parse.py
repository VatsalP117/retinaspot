"""Parser edge cases: every documented native format maps to the same normalized point."""

from __future__ import annotations

import pytest

from eval.parse import parse_point, to_norm
from eval.prompt import PROMPT_VERSION, build_prompt


@pytest.mark.parametrize(
    ("raw", "space", "expected"),
    [
        ('{"x": 0.25, "y": 0.5}', "norm", (0.25, 0.5)),
        ('Sure! ```json\n{"x": 0.25, "y": 0.5}\n```', "norm", (0.25, 0.5)),
        ('{"X": 0.25, "Y": 0.5, "reason": "toolbar"}', "norm", (0.25, 0.5)),
        ('{"point": [250, 500]}', "norm1000", (0.25, 0.5)),
        ('{"bbox_2d": [200, 400, 300, 600]}', "norm1000", (0.25, 0.5)),
        ("click(x=250, y=500)", "norm1000", (0.25, 0.5)),
        ("click(0.25, 0.5)", "norm", (0.25, 0.5)),
        ("<point>250 500</point>", "norm1000", (0.25, 0.5)),
        ("<|box_start|>(250,500)<|box_end|>", "norm1000", (0.25, 0.5)),
        ("The button is at (735, 478).", "pixels", (0.25, 0.5)),
        ("[200, 400, 300, 600]", "norm1000", (0.25, 0.5)),
        ("x: 0.25, y: 0.5", "norm", (0.25, 0.5)),
    ],
)
def test_native_formats(raw: str, space: str, expected: tuple[float, float]) -> None:
    res = parse_point(raw, space, image_w=2940, image_h=956)  # type: ignore[arg-type]
    assert res.status == "ok"
    assert res.point_norm == pytest.approx(expected)


def test_auto_space_detection() -> None:
    assert to_norm((0.3, 0.7), "auto") == (0.3, 0.7)
    assert to_norm((300, 700), "auto") == (0.3, 0.7)
    assert to_norm((1470, 478), "auto", 2940, 1912) == pytest.approx((0.5, 0.25))


def test_out_of_bounds_keeps_point() -> None:
    res = parse_point('{"x": 1.2, "y": 0.5}')
    assert res.status == "out_of_bounds" and res.point_norm == (1.2, 0.5)


@pytest.mark.parametrize(
    ("raw", "status"),
    [
        ("I'm sorry, I can't find that button.", "refused"),
        ("I cannot determine the element.", "refused"),
        ("The target is the blue button in the toolbar.", "parse_error"),
        ("", "parse_error"),
        ('{"x": "left", "y": "top"}', "parse_error"),
    ],
)
def test_failures(raw: str, status: str) -> None:
    res = parse_point(raw)
    assert res.status == status and res.point_norm is None


def test_pixels_without_image_size_is_an_error() -> None:
    with pytest.raises(ValueError):
        parse_point("(10, 20)", "pixels")


def test_prompt_is_neutral_and_versioned() -> None:
    p = build_prompt("  Click Save  ")
    assert "Task: Click Save\n" in p and '{"x": <x>, "y": <y>}' in p
    assert PROMPT_VERSION == "rs-prompt-v1"


def test_norm_or_pixels_space() -> None:
    from eval.parse import parse_point

    sent = (2380, 1548)
    assert parse_point('{"x": 0.25, "y": 0.5}', "norm_or_pixels", *sent).point_norm == (0.25, 0.5)
    assert parse_point("(1190, 387)", "norm_or_pixels", *sent).point_norm == (0.5, 0.25)
