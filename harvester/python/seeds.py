"""Fixture seed ranges per split: the train/eval firewall (SPEC §4.4).

A fixture seed may belong to exactly one split. Downstream training data (e.g. Mantis)
must only ever use `train-disjoint` seeds, so no v1-eval screen can leak into training.
"""

from __future__ import annotations

SEED_RANGES: dict[str, range] = {
    "v1-eval": range(1, 10_000),
    "dev": range(10_000, 100_000),
    "train-disjoint": range(1_000_000, 2**31),
}


def check_seed(split: str, seed: int) -> None:
    """Raise ValueError when `seed` is not allowed in `split`."""
    allowed = SEED_RANGES.get(split)
    if allowed is None:
        raise ValueError(f"unknown split {split!r}")
    if seed not in allowed:
        raise ValueError(
            f"seed {seed} is outside the {split} range [{allowed.start}, {allowed.stop}); "
            "seed ranges keep splits disjoint"
        )
