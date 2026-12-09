"""Uniform model adapter contract (SPEC §5.2).

An adapter turns (image, screen, instruction, prompt) into an `AdapterResult` holding
the *raw* model output plus telemetry. Parsing into a point happens later in
`eval.parse`, so cached raw outputs can be re-parsed for free.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from eval.coords import ScreenMeta
from eval.parse import CoordFormat


@dataclass(frozen=True)
class PredictRequest:
    sample_id: str
    image_path: Path
    image_sha256: str
    screen: ScreenMeta
    instruction: str
    prompt: str


@dataclass
class AdapterResult:
    raw_output: str
    latency_ms: float
    #: Size of the image the model actually saw (after any provider downscale).
    sent_image_size: tuple[int, int]
    input_tokens: int | None = None
    output_tokens: int | None = None
    estimated_cost_usd: float | None = None
    peak_ram_mb: float | None = None
    preprocess_ms: float | None = None
    inference_ms: float | None = None
    #: "refused" / "timeout" when the transport says so; parsing decides otherwise.
    status_override: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["sent_image_size"] = list(self.sent_image_size)
        return d

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> AdapterResult:
        d = dict(d)
        d["sent_image_size"] = tuple(d["sent_image_size"])
        return cls(**d)


class Adapter(ABC):
    model_id: str
    display_name: str
    provider: str
    local_private: bool
    coord_format: CoordFormat
    #: True if calls cost money; the runner then requires an explicit --max-usd.
    paid: bool = False

    def bind_dataset(self, samples: list[dict[str, Any]]) -> None:  # noqa: B027
        """Optional hook (mock adapters use it to look up ground truth)."""

    def estimate_max_cost_usd(self, request: PredictRequest) -> float:
        """Upper-bound cost of one call, checked against the budget before calling."""
        return 0.0

    @abstractmethod
    def predict(self, request: PredictRequest) -> AdapterResult: ...
