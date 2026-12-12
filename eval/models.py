"""Model registry: display metadata for the Atlas plus adapter factories."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from eval.adapters.base import Adapter
from eval.adapters.claude import ClaudeAdapter
from eval.adapters.mock import MockAdapter

Samples = dict[str, dict[str, Any]]


@dataclass(frozen=True, slots=True)
class ModelInfo:
    model_id: str
    display_name: str
    provider: str
    local_private: bool
    color: str
    factory: Callable[[Samples], Adapter]


def _mock(model_id: str, **kw: Any) -> Callable[[Samples], Adapter]:
    def make(samples: Samples) -> Adapter:
        return MockAdapter(model_id=model_id, truth=samples, **kw)

    return make


def _claude(
    model_id: str, api_model: str, usd_in: float, usd_out: float
) -> Callable[[Samples], Adapter]:
    def make(_samples: Samples) -> Adapter:
        return ClaudeAdapter(model_id, api_model, usd_in, usd_out)

    return make


# Anthropic list prices per million tokens (input, output), checked 2026-12-12.
CLAUDE_MODELS = [
    ("claude-opus-5-5", "Claude Opus 5.5", 4.00, 20.00, "#d97757"),
    ("claude-sonnet-5-5", "Claude Sonnet 5.5", 2.00, 10.00, "#c2a35a"),
    ("claude-haiku-5-5", "Claude Haiku 5.5", 0.10, 0.50, "#8f6bd1"),
]

REGISTRY: dict[str, ModelInfo] = {
    m.model_id: m
    for m in [
        ModelInfo("mock:oracle", "Mock Oracle", "mock", True, "#34c759", _mock("mock:oracle")),
        ModelInfo(
            "mock:jitter",
            "Mock Jitter (cloud-like)",
            "mock",
            False,
            "#0a84ff",
            _mock("mock:jitter", cost_per_call_usd=0.004),
        ),
        ModelInfo(
            "mock:retina-bug",
            "Mock Retina Bug (local-like)",
            "mock",
            True,
            "#ff9f0a",
            _mock("mock:retina-bug", peak_ram_mb=1450.0),
        ),
        ModelInfo(
            "mock:messy",
            "Mock Messy Formatter",
            "mock",
            True,
            "#bf5af2",
            _mock("mock:messy", coord_space="auto", peak_ram_mb=5200.0),
        ),
        *[
            ModelInfo(
                f"anthropic:{api}",
                name,
                "anthropic",
                False,
                color,
                _claude(f"anthropic:{api}", api, pin, pout),
            )  # fmt: skip
            for api, name, pin, pout, color in CLAUDE_MODELS
        ],
    ]
}


def get_model(model_id: str) -> ModelInfo:
    try:
        return REGISTRY[model_id]
    except KeyError:
        known = ", ".join(sorted(REGISTRY))
        raise ValueError(f"unknown model {model_id!r}; known: {known}") from None


def info_for(model_id: str) -> ModelInfo | None:
    return REGISTRY.get(model_id)
