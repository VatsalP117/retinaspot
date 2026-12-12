"""Provider-mandated image downscaling, done locally so the eval knows exactly what
size the model saw (recorded as sent_image_w/h on every prediction)."""

from __future__ import annotations

import base64
import io
import math
from pathlib import Path

from PIL import Image


def claude_resized_size(width: int, height: int, max_edge: int, max_tokens: int) -> tuple[int, int]:
    """The size Claude resizes an image to (Anthropic's documented algorithm).

    An image costs ceil(w/28)*ceil(h/28) visual tokens; Claude keeps the largest
    aspect-preserving size that fits both the long-edge and the token limit.
    """

    def fits(w: int, h: int) -> bool:
        return (
            math.ceil(w / 28) * 28 <= max_edge
            and math.ceil(h / 28) * 28 <= max_edge
            and math.ceil(w / 28) * math.ceil(h / 28) <= max_tokens
        )

    if fits(width, height):
        return width, height
    if height > width:
        h, w = claude_resized_size(height, width, max_edge, max_tokens)
        return w, h
    aspect = width / height
    lo, hi = 1, width  # lo always fits; hi never fits
    while lo + 1 < hi:
        mid = (lo + hi) // 2
        if fits(mid, max(round(mid / aspect), 1)):
            lo = mid
        else:
            hi = mid
    return lo, max(round(lo / aspect), 1)


def claude_visual_tokens(width: int, height: int) -> int:
    return math.ceil(width / 28) * math.ceil(height / 28)


def load_resized_png(path: Path, size: tuple[int, int]) -> tuple[str, int, int]:
    """Return (base64 PNG, w, h) of the image resized to `size` (no-op if equal)."""
    img = Image.open(path).convert("RGB")
    if img.size != size:
        img = img.resize(size, Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=False)
    return base64.standard_b64encode(buf.getvalue()).decode("ascii"), img.width, img.height
