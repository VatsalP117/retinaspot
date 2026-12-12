"""Claude adapter request shape, resize math, refusal and cost accounting (offline fake client)."""

from __future__ import annotations

import base64
import io
from pathlib import Path
from types import SimpleNamespace

import anthropic
import httpx2
import pytest
from PIL import Image

from eval.adapters.base import AdapterTimeout, Request
from eval.adapters.claude import ClaudeAdapter
from eval.adapters.images import claude_resized_size, claude_visual_tokens
from eval.cache import ResponseCache
from eval.coords import ScreenMeta
from eval.io import read_jsonl
from eval.runner import run_eval


class FakeMessages:
    def __init__(
        self, reply: str = "", stop_reason: str = "end_turn", exc: Exception | None = None
    ):
        self.reply, self.stop_reason, self.exc = reply, stop_reason, exc
        self.calls: list[dict] = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if self.exc:
            raise self.exc
        return SimpleNamespace(
            content=[
                SimpleNamespace(type="thinking", thinking=""),
                SimpleNamespace(type="text", text=self.reply),
            ],
            stop_reason=self.stop_reason,
            stop_details=SimpleNamespace(category="other")
            if self.stop_reason == "refusal"
            else None,
            usage=SimpleNamespace(input_tokens=4900, output_tokens=300),
        )


def _adapter(fake: FakeMessages) -> ClaudeAdapter:
    return ClaudeAdapter(
        "anthropic:claude-opus-5-5",
        "claude-opus-5-5",
        4.0,
        20.0,
        client=SimpleNamespace(messages=fake),
    )


def test_documented_resize_examples() -> None:
    # Examples from Anthropic's vision-coordinates guide (standard tier).
    assert claude_resized_size(1920, 1080, 1568, 1568) == (1456, 819)
    assert claude_resized_size(1075, 1520, 1568, 1568) == (924, 1307)
    # Our Retina screenshot on the high-res tier.
    w, h = claude_resized_size(2940, 1912, 2576, 4784)
    assert (w, h) == (2380, 1548) and claude_visual_tokens(w, h) <= 4784
    assert claude_resized_size(1470, 956, 2576, 4784) == (1470, 956)  # 1x: untouched


def _run(dev_dataset: Path, tmp_path: Path, fake: FakeMessages):
    samples = read_jsonl(dev_dataset)
    out = tmp_path / "p.jsonl"
    run_eval(samples, dev_dataset.parent, _adapter(fake), out_path=out,
             cache=ResponseCache(tmp_path / "cache"), max_usd=1.0)  # fmt: skip
    return samples, read_jsonl(out)


def test_request_shape_and_pixel_answers(dev_dataset: Path, tmp_path: Path) -> None:
    # Native pixel answer on the 2380x1548 image the model saw: centre of the image.
    fake = FakeMessages(reply="The button is at (1190, 774).")
    _, preds = _run(dev_dataset, tmp_path, fake)
    call = fake.calls[0]
    assert call["model"] == "claude-opus-5-5" and "output_config" not in call
    image, text = call["messages"][0]["content"]
    assert image["transformations"] == {"oversized_image": "error"}
    assert Image.open(io.BytesIO(base64.b64decode(image["source"]["data"]))).size == (2380, 1548)
    assert "Task: Make the selected text bold" in text["text"]
    p = preds[0]
    assert p["parse_status"] == "ok" and p["predicted_norm"] == [0.5, 0.5]
    assert (p["sent_image_w"], p["sent_image_h"]) == (2380, 1548)
    assert p["estimated_cost_usd"] == pytest.approx((4900 * 4 + 300 * 20) / 1e6)


def test_fraction_answers_still_accepted(dev_dataset: Path, tmp_path: Path) -> None:
    _, preds = _run(dev_dataset, tmp_path, FakeMessages(reply='{"x": 0.25, "y": 0.75}'))
    assert preds[0]["predicted_norm"] == [0.25, 0.75]


def test_api_refusal_is_recorded_as_refused(dev_dataset: Path, tmp_path: Path) -> None:
    _, preds = _run(dev_dataset, tmp_path, FakeMessages(reply="(10, 10)", stop_reason="refusal"))
    assert all(p["parse_status"] == "refused" and p["predicted_norm"] is None for p in preds)


def _request(dev_dataset: Path) -> Request:
    s = read_jsonl(dev_dataset)[0]
    image = dev_dataset.parent / s["image_path"]
    screen = ScreenMeta.from_dict(s["screen"])
    return Request(s["id"], image, s["image_sha256"], screen, "x", "x")


def test_sdk_timeout_maps_to_adapter_timeout(dev_dataset: Path, tmp_path: Path) -> None:
    req = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
    fake = FakeMessages(exc=anthropic.APITimeoutError(request=req))
    _, preds = _run(dev_dataset, tmp_path, fake)
    assert all(p["parse_status"] == "timeout" for p in preds)
    with pytest.raises(AdapterTimeout):
        _adapter(fake).predict(_request(dev_dataset))


def test_budget_upper_bound_covers_image_and_max_tokens(dev_dataset: Path) -> None:
    worst = _adapter(FakeMessages()).max_cost_usd(_request(dev_dataset))
    assert worst == pytest.approx(((4760 + 400) * 4 + 4096 * 20) / 1e6)


def test_api_error_stops_run_cleanly(dev_dataset: Path, tmp_path: Path) -> None:
    from eval.adapters.base import AdapterError

    req = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
    resp = httpx2.Response(401, request=req)
    fake = FakeMessages(exc=anthropic.AuthenticationError("bad key", response=resp, body=None))
    with pytest.raises(AdapterError, match="AuthenticationError"):
        _adapter(fake).predict(_request(dev_dataset))
