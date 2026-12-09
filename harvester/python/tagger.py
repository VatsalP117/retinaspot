"""Machine-verified difficulty taxonomy tags (SPEC §4.2).

Tags derived from geometry, DOM/AX text, window count, or pixels are computed here;
tags that depend on scene semantics (dense-grid, relative-spatial, overlapping-modal)
are asserted by the scene author as hints and passed through after validation.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence

from eval.coords import BBox, is_micro_target
from eval.schema import VALID_TAGS

# Canonical output order, matching dataset/schema.json.
TAG_ORDER: tuple[str, ...] = (
    "icon-only",
    "micro-target",
    "dense-grid",
    "relative-spatial",
    "overlapping-modal",
    "dark-low-contrast",
    "native-appkit",
    "electron-web",
    "multi-window",
)
assert set(TAG_ORDER) == VALID_TAGS

SCENE_HINTS = frozenset({"dense-grid", "relative-spatial", "overlapping-modal"})

# WCAG AA body-text threshold; below this a dark-mode target counts as low contrast.
LOW_CONTRAST_RATIO = 4.5


def _srgb_to_linear(c: float) -> float:
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def relative_luminance(rgb: Sequence[int]) -> float:
    r, g, b = (_srgb_to_linear(float(v)) for v in rgb[:3])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_ratio_of_pixels(pixels: Iterable[Sequence[int]]) -> float:
    """Robust WCAG contrast between the dark and light extremes of a pixel set.

    Uses the 0.1st/99.9th luminance percentiles: thin glyphs (an "I", a 1.4pt icon
    stroke) can cover < 1% of a wide box, so coarser percentiles would miss the
    foreground entirely, while a few stray antialiasing pixels still cannot dominate.
    """
    lum = sorted(relative_luminance(p) for p in pixels)
    if not lum:
        raise ValueError("no pixels")
    lo = lum[int(0.001 * (len(lum) - 1))]
    hi = lum[round(0.999 * (len(lum) - 1))]
    return (hi + 0.05) / (lo + 0.05)


def target_contrast_ratio(image, bbox_physical: BBox) -> float:
    """Contrast ratio inside a target's physical-pixel box of a PIL image."""
    x1, y1, x2, y2 = (round(v) for v in bbox_physical)
    crop = image.crop((x1, y1, x2, y2)).convert("RGB")
    return contrast_ratio_of_pixels(crop.get_flattened_data())


def auto_tags(
    *,
    app_family: str,
    theme: str,
    bbox_logical: BBox,
    visible_text: str | None,
    window_count: int,
    hints: Iterable[str] = (),
    contrast_ratio: float | None = None,
) -> list[str]:
    tags: set[str] = {app_family}
    hints = set(hints)
    unknown = hints - SCENE_HINTS
    if unknown:
        raise ValueError(f"Unknown scene hints: {sorted(unknown)}")
    tags |= hints
    if not (visible_text or "").strip():
        tags.add("icon-only")
    if is_micro_target(bbox_logical):
        tags.add("micro-target")
    if window_count >= 2:
        tags.add("multi-window")
    if theme == "dark" and contrast_ratio is not None and contrast_ratio < LOW_CONTRAST_RATIO:
        tags.add("dark-low-contrast")
    return [t for t in TAG_ORDER if t in tags]
