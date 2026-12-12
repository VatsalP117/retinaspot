"""The single, neutral, versioned grounding prompt (no per-model tuning).

Changing the wording in any way requires bumping PROMPT_VERSION: it is part of the
response cache key, so old responses are never reused for a different prompt.
"""

from __future__ import annotations

PROMPT_VERSION = "rs-prompt-v1"

_TEMPLATE = (
    "This is a screenshot of a macOS desktop.\n"
    "Task: {instruction}\n"
    "Where should the mouse click to do this? Reply with only the click point as JSON "
    '{{"x": <x>, "y": <y>}}, where x and y are fractions of the image width and height '
    "measured from the top-left corner (each between 0.0 and 1.0)."
)


def build_prompt(instruction: str) -> str:
    return _TEMPLATE.format(instruction=instruction.strip())
