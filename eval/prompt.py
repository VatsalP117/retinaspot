"""The single, neutral, versioned grounding prompt (PROGRESS decision #3).

Changing the wording MUST bump PROMPT_VERSION: it is part of every cache key, so a
new version never reuses responses produced under an old one.
"""

from __future__ import annotations

PROMPT_VERSION = "rs-prompt-v1"

_TEMPLATE = (
    "This is a screenshot of a macOS desktop.\n"
    "Task: {instruction}\n\n"
    "Reply with only the point to click, as JSON: "
    '{{"x": <number>, "y": <number>}}\n'
    "where x and y are fractions of the image width and height (0.0 to 1.0), "
    "measured from the top-left corner."
)


def build_prompt(instruction: str) -> str:
    return _TEMPLATE.format(instruction=instruction.strip())
