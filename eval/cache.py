"""On-disk raw response cache keyed by (model_id, prompt_version, sample_id, image_sha256).

Only raw model output and telemetry are cached, never parsed points: re-parsing,
re-scoring and rebuilding the Atlas therefore never need a live call.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict
from pathlib import Path

from eval.adapters.base import RawResponse
from eval.io import safe_name

DEFAULT_CACHE_DIR = Path(__file__).resolve().parent / "cache"


def cache_key(model_id: str, prompt_version: str, sample_id: str, image_sha256: str) -> str:
    blob = json.dumps([model_id, prompt_version, sample_id, image_sha256])
    return hashlib.sha256(blob.encode()).hexdigest()


class ResponseCache:
    def __init__(self, root: Path = DEFAULT_CACHE_DIR) -> None:
        self.root = root

    def _path(self, model_id: str, key: str) -> Path:
        return self.root / safe_name(model_id) / f"{key}.json"

    def get(self, model_id: str, key: str) -> tuple[RawResponse, str] | None:
        """Return (response, called_at) or None."""
        p = self._path(model_id, key)
        if not p.exists():
            return None
        data = json.loads(p.read_text(encoding="utf-8"))
        return RawResponse(**data["response"]), data["called_at"]

    def put(
        self,
        model_id: str,
        key: str,
        meta: dict[str, str],
        response: RawResponse,
        called_at: str,
    ) -> None:
        p = self._path(model_id, key)
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(
                {"key": meta, "called_at": called_at, "response": asdict(response)}, indent=1
            ),
            encoding="utf-8",
        )
        tmp.replace(p)  # atomic: an interrupted run never leaves a half-written entry
