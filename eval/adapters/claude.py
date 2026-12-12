"""Anthropic Claude adapter (Messages API via the official `anthropic` SDK).

* Images are downscaled locally to the size Claude would use (high-res tier for
  Claude 4.7+: long edge <= 2576 px, <= 4784 visual tokens) and the image block asks
  the API to error rather than silently resize again, so coordinates map exactly.
* Claude's native answer format is absolute pixels on the image it saw; the parser
  accepts that ("norm_or_pixels") as well as the requested 0..1 fractions.
* No server-side refusal fallbacks: a benchmark must attribute every answer to the
  model under test, so a refusal is recorded as `refused`, not re-run elsewhere.
* Credentials come from the SDK's usual chain (ANTHROPIC_API_KEY, `ant auth login`, ...).
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any

from eval.adapters.base import AdapterError, AdapterTimeout, RawResponse, Request
from eval.adapters.images import claude_resized_size, claude_visual_tokens, load_resized_png
from eval.parse import CoordSpace

HIGH_RES = (2576, 4784)  # Claude 4.7 and later
PROMPT_TOKEN_ALLOWANCE = 400  # instruction + prompt text, generous upper bound


@dataclass
class ClaudeAdapter:
    model_id: str  # e.g. "anthropic:claude-opus-5-5"
    api_model: str  # e.g. "claude-opus-5-5"
    input_usd_per_mtok: float
    output_usd_per_mtok: float
    max_tokens: int = 4096  # includes adaptive thinking tokens
    effort: str | None = None  # None = the model's default effort
    timeout_s: float = 120.0
    max_retries: int = 2
    image_limits: tuple[int, int] = HIGH_RES
    coord_space: CoordSpace = "norm_or_pixels"
    client: Any = field(default=None, repr=False)

    def __post_init__(self) -> None:
        if self.client is None:
            import anthropic

            self.client = anthropic.Anthropic(timeout=self.timeout_s, max_retries=self.max_retries)

    def _sent_size(self, req: Request) -> tuple[int, int]:
        return claude_resized_size(req.screen.physical_w, req.screen.physical_h, *self.image_limits)

    def max_cost_usd(self, req: Request) -> float:
        w, h = self._sent_size(req)
        tokens_in = claude_visual_tokens(w, h) + PROMPT_TOKEN_ALLOWANCE
        return (
            tokens_in * self.input_usd_per_mtok + self.max_tokens * self.output_usd_per_mtok
        ) / 1e6

    def predict(self, req: Request) -> RawResponse:
        import anthropic

        t0 = time.perf_counter()
        data, w, h = load_resized_png(req.image_path, self._sent_size(req))
        prep_ms = (time.perf_counter() - t0) * 1000
        kwargs: dict[str, Any] = {}
        if self.effort:
            kwargs["output_config"] = {"effort": self.effort}
        t1 = time.perf_counter()
        try:
            msg = self.client.messages.create(
                model=self.api_model,
                max_tokens=self.max_tokens,
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "image",
                                "source": {
                                    "type": "base64",
                                    "media_type": "image/png",
                                    "data": data,
                                },
                                "transformations": {"oversized_image": "error"},
                            },
                            {"type": "text", "text": req.prompt},
                        ],
                    }
                ],
                **kwargs,
            )
        except anthropic.APITimeoutError as exc:
            raise AdapterTimeout(str(exc)) from exc
        except anthropic.APIError as exc:
            raise AdapterError(f"{self.model_id}: {type(exc).__name__}: {exc}") from exc
        infer_ms = (time.perf_counter() - t1) * 1000

        text = "".join(b.text for b in msg.content if getattr(b, "type", None) == "text")
        extra = {"stop_reason": str(msg.stop_reason)}
        if msg.stop_reason == "refusal" and getattr(msg, "stop_details", None):
            extra["refusal_category"] = str(getattr(msg.stop_details, "category", None))
        usage = msg.usage
        cost = (
            usage.input_tokens * self.input_usd_per_mtok
            + usage.output_tokens * self.output_usd_per_mtok
        ) / 1e6
        return RawResponse(
            raw_output=text,
            latency_ms=round(prep_ms + infer_ms, 1),
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
            estimated_cost_usd=round(cost, 6),
            preprocess_ms=round(prep_ms, 1),
            inference_ms=round(infer_ms, 1),
            sent_image_w=w,
            sent_image_h=h,
            extra=extra,
        )
