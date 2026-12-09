"""Parse raw model output into a normalized click point.

Each adapter declares the coordinate format its model natively emits; the parser
accepts that format plus our prompt's JSON form, and converts to `[x_norm, y_norm]`
in [0, 1] image space. Parsing is pure and re-runnable on cached `raw_output`, so
parser fixes never require new API calls.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Literal

CoordFormat = Literal["norm", "norm1000", "pixels"]
ParseStatus = Literal["ok", "out_of_bounds", "parse_error", "refused", "timeout"]

_NUM = r"[-+]?\d+(?:\.\d+)?"
_PAIR_PATTERNS = [
    # {"x": 0.4, "y": 0.2}  /  x=0.4, y=0.2  /  'x': 412
    re.compile(
        rf"""["']?x["']?\s*[:=]\s*({_NUM})\s*[,;\s]\s*["']?y["']?\s*[:=]\s*({_NUM})""", re.I
    ),
    # <point>412 233</point>, <|box_start|>(412,233)
    re.compile(rf"<point>\s*({_NUM})[\s,]+({_NUM})\s*</point>", re.I),
    # click(412, 233) / (0.41, 0.23) / [412, 233]
    re.compile(rf"[\(\[]\s*({_NUM})\s*,\s*({_NUM})\s*[\)\]]"),
]
_REFUSAL = re.compile(
    r"\b(i can(?:no|')t|i am unable|i'm unable|cannot (?:help|assist|determine)|"
    r"not (?:able|possible) to|no such (?:element|button)|i don't see)\b",
    re.I,
)
# Accept points this far outside [0, 1] as out_of_bounds rather than garbage.
_OOB_SLACK = 0.25


@dataclass(frozen=True)
class ParsedPoint:
    point_norm: tuple[float, float] | None
    status: ParseStatus


def _extract_pair(raw: str) -> tuple[float, float] | None:
    text = raw.strip()
    # Prefer real JSON (possibly fenced) when present.
    fenced = re.search(r"\{[^{}]*\}", text, re.S)
    if fenced:
        try:
            obj = json.loads(fenced.group(0))
            if isinstance(obj, dict) and "x" in obj and "y" in obj:
                return float(obj["x"]), float(obj["y"])
        except (ValueError, TypeError):
            pass
    for pat in _PAIR_PATTERNS:
        m = pat.search(text)
        if m:
            return float(m.group(1)), float(m.group(2))
    return None


def to_norm(
    x: float, y: float, fmt: CoordFormat, *, image_w: int | None, image_h: int | None
) -> tuple[float, float]:
    if fmt == "norm":
        return x, y
    if fmt == "norm1000":
        return x / 1000.0, y / 1000.0
    if fmt == "pixels":
        if not image_w or not image_h:
            raise ValueError("pixels format needs the size of the image the model saw")
        return x / image_w, y / image_h
    raise ValueError(f"unknown coord format {fmt!r}")


def parse_point(
    raw: str,
    fmt: CoordFormat,
    *,
    image_w: int | None = None,
    image_h: int | None = None,
) -> ParsedPoint:
    """Parse `raw` in the adapter's declared format. Never raises on model output."""
    pair = _extract_pair(raw or "")
    if pair is None:
        status: ParseStatus = "refused" if _REFUSAL.search(raw or "") else "parse_error"
        return ParsedPoint(None, status)
    try:
        x, y = to_norm(*pair, fmt, image_w=image_w, image_h=image_h)
    except ValueError:
        return ParsedPoint(None, "parse_error")
    pt = (round(x, 6), round(y, 6))
    if 0.0 <= x <= 1.0 and 0.0 <= y <= 1.0:
        return ParsedPoint(pt, "ok")
    if -_OOB_SLACK <= x <= 1 + _OOB_SLACK and -_OOB_SLACK <= y <= 1 + _OOB_SLACK:
        return ParsedPoint(pt, "out_of_bounds")
    # Far outside: almost certainly a format mismatch, not a visual miss.
    return ParsedPoint(None, "parse_error")
