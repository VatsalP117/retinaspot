"""Taxonomy auto-tagger (SPEC §4.2). Shared by fixture and native-macOS packaging.

Visual tags are measured, never hand-assigned:
  * icon-only          target renders no visible text
  * micro-target       area < 24x24 pt or shortest side < 20 pt
  * dark-low-contrast  dark theme and foreground/background contrast < 4.5:1 (WCAG AA)
  * overlapping-modal  a modal/popover/menu is open over other UI
  * multi-window       2+ visible windows
Semantic tags (dense-grid, relative-spatial) come from the scene author or harvester.
"""

from __future__ import annotations

from dataclasses import dataclass

from eval.coords import BBox, is_micro_target

LOW_CONTRAST_RATIO = 4.5

# Canonical output order so records are byte-stable.
TAG_ORDER = (
    "icon-only",
    "micro-target",
    "dense-grid",
    "relative-spatial",
    "overlapping-modal",
    "dark-low-contrast",
    "native-appkit",
    "electron-web",
    "multi-window",
)


@dataclass(frozen=True, slots=True)
class TagInputs:
    app_family: str
    theme: str
    bbox_logical: BBox
    icon_only: bool
    dense_grid: bool
    relative_spatial: bool
    overlay: bool
    window_count: int
    contrast_ratio: float | None


def auto_tags(t: TagInputs) -> list[str]:
    tags: set[str] = {t.app_family}
    if t.icon_only:
        tags.add("icon-only")
    if is_micro_target(t.bbox_logical):
        tags.add("micro-target")
    if t.dense_grid:
        tags.add("dense-grid")
    if t.relative_spatial:
        tags.add("relative-spatial")
    if t.overlay:
        tags.add("overlapping-modal")
    if t.theme == "dark" and t.contrast_ratio is not None and t.contrast_ratio < LOW_CONTRAST_RATIO:
        tags.add("dark-low-contrast")
    if t.window_count >= 2:
        tags.add("multi-window")
    return [tag for tag in TAG_ORDER if tag in tags]
