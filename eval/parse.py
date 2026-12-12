"""Parse a model's raw text into a normalized click point.

The prompt asks every model for `{"x": .., "y": ..}` fractions, but models often answer
in their own documented native format. The parser accepts, in order:
  1. JSON objects with x/y keys (or "point"/"coordinate"/"click" arrays)
  2. click(x=.., y=..) / click(x, y) function-call style
  3. tagged points: <point>x y</point>, <|box_start|>(x,y)<|box_end|>
  4. a bracketed or parenthesised pair, or 4-number box (its centre is used)
Numbers are then mapped to [0, 1] using the adapter's declared coordinate space:
  "norm" (0..1), "norm1000" (0..1000), "pixels" (of the image the model saw),
  "norm_or_pixels" (fractions if both <= 1, else pixels), or "auto".
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Literal

CoordSpace = Literal["norm", "norm1000", "pixels", "norm_or_pixels", "auto"]
ParseStatus = Literal["ok", "out_of_bounds", "parse_error", "refused"]

_NUM = r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?"
_REFUSAL = re.compile(
    r"\b(i can(?:'|no)t|i cannot|i'm unable|i am unable|unable to (?:find|locate|determine)|"
    r"not (?:visible|present|found) in|there is no|sorry)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True, slots=True)
class ParseResult:
    point_norm: tuple[float, float] | None
    status: ParseStatus
    raw_numbers: tuple[float, ...] = ()


def _from_json(text: str) -> tuple[float, ...] | None:
    for m in re.finditer(r"\{[^{}]*\}", text):
        try:
            obj = json.loads(m.group(0))
        except json.JSONDecodeError:
            continue
        if not isinstance(obj, dict):
            continue
        lower = {str(k).lower(): v for k, v in obj.items()}
        x, y = lower.get("x"), lower.get("y")
        if _is_num(x) and _is_num(y):
            return (float(x), float(y))
        for key in ("point", "click", "coordinate", "coordinates", "point_2d", "bbox", "bbox_2d"):
            v = lower.get(key)
            if isinstance(v, list) and len(v) in (2, 4) and all(_is_num(n) for n in v):
                return tuple(float(n) for n in v)
    return None


def _is_num(v: object) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


_PATTERNS = [
    re.compile(rf"click\s*\(\s*x\s*=\s*({_NUM})\s*,\s*y\s*=\s*({_NUM})", re.IGNORECASE),
    re.compile(rf"click\s*\(\s*({_NUM})\s*,\s*({_NUM})\s*\)", re.IGNORECASE),
    re.compile(rf"<point>\s*({_NUM})[\s,]+({_NUM})\s*</point>", re.IGNORECASE),
    re.compile(rf"[\[(]\s*({_NUM})\s*,\s*({_NUM})\s*,\s*({_NUM})\s*,\s*({_NUM})\s*[\])]"),  # box
    re.compile(rf"[\[(]\s*({_NUM})\s*,\s*({_NUM})\s*[\])]"),
    re.compile(rf"\bx\s*[:=]\s*({_NUM})[\s,;]+y\s*[:=]\s*({_NUM})", re.IGNORECASE),
]


def extract_numbers(text: str) -> tuple[float, ...] | None:
    found = _from_json(text)
    if found is not None:
        return found
    for pat in _PATTERNS:
        m = pat.search(text)
        if m:
            return tuple(float(g) for g in m.groups())
    return None


def to_norm(
    nums: tuple[float, ...],
    space: CoordSpace,
    image_w: int | None = None,
    image_h: int | None = None,
) -> tuple[float, float]:
    if len(nums) == 4:  # box -> centre
        x, y = (nums[0] + nums[2]) / 2, (nums[1] + nums[3]) / 2
    else:
        x, y = nums[0], nums[1]
    if space == "norm_or_pixels":
        space = "norm" if max(abs(x), abs(y)) <= 1.0 else "pixels"
    if space == "auto":
        if max(abs(x), abs(y)) <= 1.0:
            space = "norm"
        elif image_w and image_h and max(x, y) > 1000:
            space = "pixels"
        else:
            space = "norm1000"
    if space == "norm":
        return (x, y)
    if space == "norm1000":
        return (x / 1000.0, y / 1000.0)
    if space == "pixels":
        if not image_w or not image_h:
            raise ValueError("pixel coordinates need the size of the image the model saw")
        return (x / image_w, y / image_h)
    raise ValueError(f"unknown coordinate space {space!r}")


def parse_point(
    raw: str,
    space: CoordSpace = "norm",
    image_w: int | None = None,
    image_h: int | None = None,
) -> ParseResult:
    nums = extract_numbers(raw)
    if nums is None:
        status: ParseStatus = "refused" if _REFUSAL.search(raw) else "parse_error"
        return ParseResult(None, status)
    x, y = to_norm(nums, space, image_w, image_h)
    point = (round(x, 6), round(y, 6))
    if not (0.0 <= x <= 1.0 and 0.0 <= y <= 1.0):
        return ParseResult(point, "out_of_bounds", nums)
    return ParseResult(point, "ok", nums)
