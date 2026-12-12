"""`retinaspot` command-line entrypoint."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from eval.schema import validate_sample_record


def cmd_validate(path: Path) -> int:
    """Validate a JSON or JSONL file of RetinaSpot sample records."""
    if not path.exists():
        print(f"Error: file not found: {path}", file=sys.stderr)
        return 1

    records: list[dict] = []
    text = path.read_text(encoding="utf-8").strip()
    if path.suffix == ".jsonl":
        for line_no, line in enumerate(text.splitlines(), start=1):
            if not line.strip():
                continue
            try:
                records.append(json.loads(line))
            except json.JSONDecodeError as exc:
                print(f"Line {line_no}: invalid JSON: {exc}", file=sys.stderr)
                return 1
    else:
        data = json.loads(text)
        records = data if isinstance(data, list) else [data]

    total_errors = 0
    for idx, rec in enumerate(records):
        errs = validate_sample_record(rec)
        if errs:
            total_errors += len(errs)
            rec_id = rec.get("id", f"index-{idx}") if isinstance(rec, dict) else f"index-{idx}"
            print(f"[FAIL] {rec_id}:", file=sys.stderr)
            for err in errs:
                print(f"  - {err}", file=sys.stderr)

    if total_errors:
        print(f"Validation failed with {total_errors} error(s).", file=sys.stderr)
        return 1

    print(f"[OK] Validated {len(records)} sample record(s) from {path}.")
    return 0


def cmd_package_fixtures(args: argparse.Namespace) -> int:
    from datetime import UTC, datetime

    from harvester.python.package_fixtures import package

    captured_at = args.captured_at or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    res = package(
        args.captures,
        args.out,
        split=args.split,
        id_prefix=args.id_prefix,
        start_id=args.start_id,
        captured_at=captured_at,
    )
    print(
        f"[OK] {res.n_samples} samples on {res.n_images} images -> {res.samples_path} "
        f"({res.n_rejected_upstream} targets rejected by capture hit-tests)"
    )
    return 0


def cmd_overlay(args: argparse.Namespace) -> int:
    from harvester.python.overlay import main as overlay_main

    return overlay_main([str(args.path), *(["--out", str(args.out)] if args.out else [])])


SPLIT_DIRS = {"v1-eval": "v1", "dev": "dev"}
REPO_ROOT = Path(__file__).resolve().parent.parent


def _samples_path(args: argparse.Namespace) -> Path:
    if args.samples is not None:
        return args.samples
    if args.split is None:
        raise SystemExit("pass --samples PATH or --split {v1-eval,dev}")
    return REPO_ROOT / "dataset" / SPLIT_DIRS[args.split] / "samples.jsonl"


def _fmt(v: object, suffix: str = "") -> str:
    return "-" if v is None else f"{v}{suffix}"


def _print_summary(model_id: str, summary: dict) -> None:
    o = summary["overall"]
    print(
        f"{model_id}: Hit@Box {o['hit_box_pct']}%  (+4pt {o['hit_tol_4pt_pct']}%, "
        f"+8pt {o['hit_tol_8pt_pct']}%)  n={o['count']}"
    )
    print(
        f"  miss edge median {_fmt(o['median_miss_edge_pt'], 'pt')}  p90 "
        f"{_fmt(o['p90_miss_edge_pt'], 'pt')}  drift ({_fmt(o['mean_dx_pt'])}, "
        f"{_fmt(o['mean_dy_pt'])})pt  parse failures {o['parse_failure_pct']}%"
    )
    print(
        f"  latency p50 {summary['latency_p50_ms']}ms p95 {summary['latency_p95_ms']}ms  "
        f"cost/1k {_fmt(summary['cost_per_1k_clicks_usd'], ' USD')}  "
        f"peak RAM {_fmt(summary['peak_ram_mb'], ' MB')}"
    )
    for tag, m in summary["slices"].items():
        delta = round(m["hit_box_pct"] - o["hit_box_pct"], 2)
        print(f"    {tag:<20} {m['hit_box_pct']:>6}%  ({delta:+}) n={m['count']}")


def cmd_eval(args: argparse.Namespace) -> int:
    from eval.adapters.base import AdapterError
    from eval.cache import DEFAULT_CACHE_DIR, ResponseCache
    from eval.io import read_jsonl, safe_name, write_json
    from eval.metrics import summarize
    from eval.models import get_model
    from eval.runner import BudgetError, run_eval

    samples_path = _samples_path(args)
    if not samples_path.is_file():
        print(f"Error: no samples at {samples_path} (run package-fixtures first)", file=sys.stderr)
        return 2
    samples = read_jsonl(samples_path)
    info = get_model(args.model)
    adapter = info.factory({s["id"]: s for s in samples})
    out_dir = args.results / safe_name(args.model)
    try:
        res = run_eval(
            samples,
            samples_path.parent,
            adapter,
            out_path=out_dir / "predictions.jsonl",
            cache=ResponseCache(args.cache_dir or DEFAULT_CACHE_DIR),
            max_usd=args.max_usd,
            limit=args.limit,
            log=lambda m: print(m, file=sys.stderr),
        )
    except BudgetError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 2
    except AdapterError as exc:
        print(
            f"Error: {exc}\nRun stopped; answers received so far are cached and will be "
            "reused for free on the next run.",
            file=sys.stderr,
        )
        return 4
    print(
        f"[OK] {res.n_predictions} predictions ({res.n_cached} cached, {res.n_live} live, "
        f"${res.spent_usd:.4f} spent) -> {res.predictions_path}"
    )
    preds = read_jsonl(res.predictions_path)
    done = {p["sample_id"] for p in preds}
    summary, _ = summarize([s for s in samples if s["id"] in done], preds)
    write_json(out_dir / "summary.json", {"model_id": args.model, **summary})
    _print_summary(args.model, summary)
    if res.stopped_for_budget:
        print(
            f"Stopped by --max-usd with {res.n_remaining} sample(s) left; rerun with a higher "
            "cap to continue (cached answers are reused for free).",
            file=sys.stderr,
        )
        return 3
    return 0


def cmd_score(args: argparse.Namespace) -> int:
    from eval.io import read_jsonl, write_json
    from eval.metrics import summarize

    samples = read_jsonl(_samples_path(args))
    preds = read_jsonl(args.predictions)
    if not preds:
        print("Error: no predictions", file=sys.stderr)
        return 1
    model_id = preds[0]["model_id"]
    done = {p["sample_id"] for p in preds}
    subset = samples if args.all_samples else [s for s in samples if s["id"] in done]
    summary, _ = summarize(subset, preds)
    out = args.out or args.predictions.parent / "summary.json"
    write_json(out, {"model_id": model_id, **summary})
    _print_summary(model_id, summary)
    print(f"[OK] wrote {out}")
    return 0


def cmd_build_atlas(args: argparse.Namespace) -> int:
    from eval.atlas import build_atlas
    from eval.io import read_jsonl

    samples_path = _samples_path(args)
    res = build_atlas(
        read_jsonl(samples_path),
        samples_path.parent,
        args.results,
        args.out,
        dataset_version=args.dataset_version or samples_path.parent.name,
        images=not args.no_images,
    )
    print(
        f"[OK] {res.n_models} model(s), {res.n_samples} samples, {res.n_images} images "
        f"-> {res.bundle_path}"
    )
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="retinaspot",
        description="RetinaSpot macOS Retina GUI Grounding Benchmark CLI",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_val = sub.add_parser(
        "validate", help="Validate sample JSON/JSONL against schema & Retina math"
    )
    p_val.add_argument("path", type=Path, help="Path to sample JSON or JSONL file")

    p_pkg = sub.add_parser(
        "package-fixtures", help="Turn fixture captures (scene.json) into sample records"
    )
    p_pkg.add_argument("captures", type=Path, help="Directory containing fixture renders")
    p_pkg.add_argument("--out", type=Path, required=True, help="Output dataset directory")
    p_pkg.add_argument("--split", required=True, choices=["v1-eval", "dev", "train-disjoint"])
    p_pkg.add_argument("--id-prefix", default="rs-v1")
    p_pkg.add_argument("--start-id", type=int, default=1)
    p_pkg.add_argument("--captured-at", default=None, help="ISO-8601 UTC (default: now)")

    p_ov = sub.add_parser("overlay", help="Draw ground-truth boxes onto screenshots")
    p_ov.add_argument("path", type=Path, help="scene.json or samples .jsonl")
    p_ov.add_argument("--out", type=Path, default=None)

    def add_samples_args(p: argparse.ArgumentParser) -> None:
        g = p.add_mutually_exclusive_group()
        g.add_argument("--samples", type=Path, default=None, help="samples.jsonl path")
        g.add_argument("--split", choices=sorted(SPLIT_DIRS), default=None)

    p_ev = sub.add_parser("eval", help="Run a model over a split (cached, cost-capped)")
    p_ev.add_argument("--model", required=True, help="Model id, e.g. mock:jitter")
    add_samples_args(p_ev)
    p_ev.add_argument("--results", type=Path, default=Path("results"))
    p_ev.add_argument("--max-usd", type=float, default=None, help="Hard cap on live spend")
    p_ev.add_argument("--limit", type=int, default=None, help="Only the first N samples")
    p_ev.add_argument("--cache-dir", type=Path, default=None)

    p_sc = sub.add_parser("score", help="Re-score cached predictions (no model calls)")
    p_sc.add_argument("--predictions", type=Path, required=True)
    add_samples_args(p_sc)
    p_sc.add_argument("--out", type=Path, default=None)
    p_sc.add_argument(
        "--all-samples",
        action="store_true",
        help="Count samples without a prediction as misses (default: score predicted ones)",
    )

    p_at = sub.add_parser("build-atlas-data", help="Compile results/ into the Atlas bundle")
    p_at.add_argument("--results", type=Path, default=Path("results"))
    add_samples_args(p_at)
    p_at.add_argument("--out", type=Path, default=Path("atlas/public/data"))
    p_at.add_argument("--dataset-version", default=None)
    p_at.add_argument("--no-images", action="store_true")

    args = parser.parse_args(argv)
    if args.command == "eval":
        return cmd_eval(args)
    if args.command == "score":
        return cmd_score(args)
    if args.command == "build-atlas-data":
        return cmd_build_atlas(args)
    if args.command == "validate":
        return cmd_validate(args.path)
    if args.command == "package-fixtures":
        return cmd_package_fixtures(args)
    if args.command == "overlay":
        return cmd_overlay(args)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
