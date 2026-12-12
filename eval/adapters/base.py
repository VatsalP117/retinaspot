"""Adapter contract (SPEC §5.2).

An adapter turns (image, screen, instruction) into a raw model response plus telemetry.
It never parses coordinates and never sees ground truth (mocks excepted, see mock.py):
parsing happens later, from the cached raw text, so parser fixes cost nothing.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

from eval.coords import ScreenMeta
from eval.parse import CoordSpace


@dataclass(frozen=True, slots=True)
class Request:
    sample_id: str
    image_path: Path
    image_sha256: str
    screen: ScreenMeta
    instruction: str
    prompt: str


@dataclass(frozen=True, slots=True)
class RawResponse:
    raw_output: str
    latency_ms: float
    input_tokens: int | None = None
    output_tokens: int | None = None
    estimated_cost_usd: float | None = None
    peak_ram_mb: float | None = None
    preprocess_ms: float | None = None
    inference_ms: float | None = None
    # Size of the image actually sent after the provider's mandatory downscale.
    sent_image_w: int | None = None
    sent_image_h: int | None = None
    extra: dict[str, str] = field(default_factory=dict)


class AdapterTimeout(Exception):
    """Raised when a model call exceeded its time limit (recorded, never cached)."""


class AdapterError(Exception):
    """A provider error that should stop the run (bad credentials, invalid request,
    retries exhausted). Answers already received stay in the cache."""


class Adapter(Protocol):
    model_id: str
    coord_space: CoordSpace

    def max_cost_usd(self, req: Request) -> float:
        """Upper bound on the cost of one call, used by the --max-usd guard before calling."""
        ...

    def predict(self, req: Request) -> RawResponse: ...
