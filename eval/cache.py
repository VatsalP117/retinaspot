"""Disk cache of raw adapter results (zero duplicate cloud spend).

Key: (model_id, prompt_version, sample_id, image_sha256). The cache stores the *raw*
AdapterResult, never the parsed point, so parser and metric changes re-use it freely.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from pathlib import Path

from eval.adapters.base import AdapterResult

DEFAULT_CACHE_DIR = Path(__file__).resolve().parent / "cache"


def cache_key(model_id: str, prompt_version: str, sample_id: str, image_sha256: str) -> str:
    blob = json.dumps([model_id, prompt_version, sample_id, image_sha256], separators=(",", ":"))
    return hashlib.sha256(blob.encode()).hexdigest()


class DiskCache:
    def __init__(self, root: Path = DEFAULT_CACHE_DIR) -> None:
        self.root = root

    def _path(self, model_id: str, key: str) -> Path:
        safe = re.sub(r"[^A-Za-z0-9._-]+", "_", model_id)
        return self.root / safe / key[:2] / f"{key}.json"

    def get(
        self, model_id: str, prompt_version: str, sample_id: str, image_sha256: str
    ) -> AdapterResult | None:
        key = cache_key(model_id, prompt_version, sample_id, image_sha256)
        path = self._path(model_id, key)
        if not path.exists():
            return None
        entry = json.loads(path.read_text("utf-8"))
        return AdapterResult.from_dict(entry["result"])

    def put(
        self,
        model_id: str,
        prompt_version: str,
        sample_id: str,
        image_sha256: str,
        result: AdapterResult,
    ) -> Path:
        key = cache_key(model_id, prompt_version, sample_id, image_sha256)
        path = self._path(model_id, key)
        path.parent.mkdir(parents=True, exist_ok=True)
        entry = {
            "key": {
                "model_id": model_id,
                "prompt_version": prompt_version,
                "sample_id": sample_id,
                "image_sha256": image_sha256,
            },
            "result": result.to_dict(),
        }
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(entry), "utf-8")
        os.replace(tmp, path)  # atomic: an interrupted run never leaves a torn entry
        return path
