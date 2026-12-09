"""Model adapters for Cloud VLMs and local Apple Silicon (MLX) VLMs."""

from __future__ import annotations

from collections.abc import Callable

from eval.adapters.base import Adapter, AdapterResult, PredictRequest
from eval.adapters.mock import (
    JitterAdapter,
    MenuBarOffsetAdapter,
    OracleAdapter,
    PreciseAdapter,
    RetinaBugAdapter,
)

_REGISTRY: dict[str, Callable[[], Adapter]] = {
    OracleAdapter.model_id: OracleAdapter,
    JitterAdapter.model_id: JitterAdapter,
    RetinaBugAdapter.model_id: RetinaBugAdapter,
    PreciseAdapter.model_id: PreciseAdapter,
    MenuBarOffsetAdapter.model_id: MenuBarOffsetAdapter,
}


def available_models() -> list[str]:
    return sorted(_REGISTRY)


def get_adapter(model_id: str) -> Adapter:
    try:
        return _REGISTRY[model_id]()
    except KeyError:
        raise KeyError(f"Unknown model {model_id!r}; available: {available_models()}") from None


__all__ = ["Adapter", "AdapterResult", "PredictRequest", "available_models", "get_adapter"]
