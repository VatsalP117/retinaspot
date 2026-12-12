"""Canonical Retina coordinate transforms and invariants.

Single source of truth for converting between:
  1. Logical macOS points (`bbox_logical`) — used by AXUIElement / CGWindowBounds
  2. Physical backing pixels (`bbox_physical`) — used by ScreenCaptureKit PNGs
  3. Normalized screen coordinates (`bbox_norm`) — [0.0, 1.0] scale-free eval space

Never mix coordinate spaces silently. Every box carries all three representations.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

BBox = tuple[float, float, float, float]


@dataclass(frozen=True, slots=True)
class ScreenMeta:
    """Display geometry captured alongside a screenshot."""

    logical_w: float
    logical_h: float
    physical_w: int
    physical_h: int
    scale_factor: float
    origin_x: float = 0.0
    origin_y: float = 0.0

    def __post_init__(self) -> None:
        if self.logical_w <= 0 or self.logical_h <= 0:
            raise ValueError("logical_w and logical_h must be > 0")
        if self.physical_w <= 0 or self.physical_h <= 0:
            raise ValueError("physical_w and physical_h must be > 0")
        if self.scale_factor <= 0:
            raise ValueError("scale_factor must be > 0")

        expected_phys_w = self.logical_w * self.scale_factor
        expected_phys_h = self.logical_h * self.scale_factor
        # Allow <= 2px rounding tolerance for fractional HiDPI scaled modes on macOS.
        if (
            abs(self.physical_w - expected_phys_w) > 2.0
            or abs(self.physical_h - expected_phys_h) > 2.0
        ):
            raise ValueError(
                f"Screen physical dimensions ({self.physical_w}x{self.physical_h}) "
                f"do not match logical ({self.logical_w}x{self.logical_h}) * "
                f"scale_factor ({self.scale_factor})"
            )

    @property
    def logical_diag(self) -> float:
        return math.hypot(self.logical_w, self.logical_h)

    def to_dict(self) -> dict[str, float | int]:
        data: dict[str, float | int] = {
            "logical_w": self.logical_w,
            "logical_h": self.logical_h,
            "physical_w": self.physical_w,
            "physical_h": self.physical_h,
            "scale_factor": self.scale_factor,
        }
        if self.origin_x != 0.0 or self.origin_y != 0.0:
            data["origin_x"] = self.origin_x
            data["origin_y"] = self.origin_y
        return data

    @classmethod
    def from_dict(cls, data: dict[str, float | int]) -> ScreenMeta:
        return cls(
            logical_w=float(data["logical_w"]),
            logical_h=float(data["logical_h"]),
            physical_w=int(data["physical_w"]),
            physical_h=int(data["physical_h"]),
            scale_factor=float(data["scale_factor"]),
            origin_x=float(data.get("origin_x", 0.0)),
            origin_y=float(data.get("origin_y", 0.0)),
        )


@dataclass(frozen=True, slots=True)
class TripleBBox:
    """A bounding box represented simultaneously in logical, physical, and normalized spaces."""

    bbox_logical: BBox
    bbox_physical: BBox
    bbox_norm: BBox
    area_pt2: float


def clamp_logical_box(box: BBox, screen: ScreenMeta) -> BBox:
    """Clamp a logical box to [0, logical_w] x [0, logical_h]."""
    x1, y1, x2, y2 = box
    cx1 = max(0.0, min(screen.logical_w, float(x1)))
    cy1 = max(0.0, min(screen.logical_h, float(y1)))
    cx2 = max(0.0, min(screen.logical_w, float(x2)))
    cy2 = max(0.0, min(screen.logical_h, float(y2)))
    return (cx1, cy1, cx2, cy2)


def logical_to_triple(
    bbox_logical: BBox,
    screen: ScreenMeta,
    *,
    global_coords: bool = False,
    clamp: bool = False,
) -> TripleBBox:
    """Convert a logical-point bounding box into all three canonical spaces.

    If `global_coords=True`, subtracts `(screen.origin_x, screen.origin_y)` first so
    the resulting box is relative to the top-left of the captured display.
    """
    x1, y1, x2, y2 = (float(v) for v in bbox_logical)
    if global_coords:
        x1 -= screen.origin_x
        y1 -= screen.origin_y
        x2 -= screen.origin_x
        y2 -= screen.origin_y

    box = clamp_logical_box((x1, y1, x2, y2), screen) if clamp else (x1, y1, x2, y2)
    lx1, ly1, lx2, ly2 = box

    if lx2 <= lx1 or ly2 <= ly1:
        raise ValueError(f"Degenerate or inverted logical box: {box}")
    if lx1 < 0 or ly1 < 0 or lx2 > screen.logical_w or ly2 > screen.logical_h:
        raise ValueError(
            f"Logical box {box} falls outside screen bounds "
            f"(0..{screen.logical_w}, 0..{screen.logical_h})"
        )

    s = screen.scale_factor
    bbox_physical: BBox = (
        round(lx1 * s, 2),
        round(ly1 * s, 2),
        round(lx2 * s, 2),
        round(ly2 * s, 2),
    )
    bbox_norm: BBox = (
        round(lx1 / screen.logical_w, 6),
        round(ly1 / screen.logical_h, 6),
        round(lx2 / screen.logical_w, 6),
        round(ly2 / screen.logical_h, 6),
    )
    area_pt2 = round((lx2 - lx1) * (ly2 - ly1), 2)
    return TripleBBox(
        bbox_logical=(round(lx1, 2), round(ly1, 2), round(lx2, 2), round(ly2, 2)),
        bbox_physical=bbox_physical,
        bbox_norm=bbox_norm,
        area_pt2=area_pt2,
    )


def physical_to_logical(bbox_physical: BBox, screen: ScreenMeta) -> BBox:
    """Convert a physical-pixel box into display-relative logical points."""
    s = screen.scale_factor
    return tuple(round(float(v) / s, 2) for v in bbox_physical)  # type: ignore[return-value]


def norm_point_to_logical(
    point_norm: tuple[float, float], screen: ScreenMeta
) -> tuple[float, float]:
    """Convert a normalized [0, 1] point to logical macOS points."""
    return (point_norm[0] * screen.logical_w, point_norm[1] * screen.logical_h)


def is_micro_target(bbox_logical: BBox) -> bool:
    """SPEC §4.2: area < 24x24 pt (576 pt^2) OR shortest side < 20 pt."""
    w = bbox_logical[2] - bbox_logical[0]
    h = bbox_logical[3] - bbox_logical[1]
    return (w * h) < (24.0 * 24.0) or min(w, h) < 20.0
