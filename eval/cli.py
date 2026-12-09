"""`retinaspot` command-line interface."""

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
    from harvester.python.packager import PackagingError, package_fixture_renders

    try:
        result = package_fixture_renders(
            args.input,
            args.out,
            split=args.split,
            version=args.version,
            start_index=args.start_index,
        )
    except PackagingError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(result.summary, indent=2))
    print(f"[OK] Wrote {len(result.records)} sample(s) to {args.out / 'samples.jsonl'}")
    return 0


def cmd_overlay(args: argparse.Namespace) -> int:
    from harvester.python.overlay import render_overlays

    written = render_overlays(args.samples, args.out, limit=args.limit)
    print(f"[OK] Wrote {len(written)} overlay image(s) to {args.out}")
    return 0


def cmd_eval(args: argparse.Namespace) -> int:
    from eval.adapters import get_adapter
    from eval.cache import DiskCache
    from eval.runner import BudgetError, load_samples, model_slug, run_eval

    try:
        adapter = get_adapter(args.model)
    except KeyError as exc:
        print(f"Error: {exc.args[0]}", file=sys.stderr)
        return 1
    samples = load_samples(args.samples, split=args.split, limit=args.limit)
    if not samples:
        print("Error: no samples selected", file=sys.stderr)
        return 1
    out_dir = args.out / model_slug(adapter.model_id)
    try:
        stats = run_eval(
            adapter,
            samples,
            dataset_dir=args.samples.parent,
            out_dir=out_dir,
            cache=None if args.no_cache else DiskCache(args.cache_dir),
            max_usd=args.max_usd,
        )
    except BudgetError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    print(
        f"[{adapter.model_id}] {stats.total}/{len(samples)} predictions "
        f"(cache hits {stats.cache_hits}, live calls {stats.live_calls}, "
        f"spent ${stats.spent_usd:.4f}) -> {out_dir / 'predictions.jsonl'}"
    )
    if stats.stopped_on_budget:
        print(f"Stopped: --max-usd {args.max_usd} would be exceeded.", file=sys.stderr)
        return 2
    return 0


def _fmt(v: object, suffix: str = "") -> str:
    return "—" if v is None else f"{v}{suffix}"


def cmd_score(args: argparse.Namespace) -> int:
    from eval.metrics import align, model_summary
    from eval.runner import load_samples

    run_dir = args.predictions.parent
    meta_path = run_dir / "run.json"
    preds = [json.loads(x) for x in args.predictions.read_text("utf-8").splitlines() if x.strip()]
    meta = (
        json.loads(meta_path.read_text("utf-8"))
        if meta_path.exists()
        else {
            "model_id": preds[0]["model_id"],
            "display_name": preds[0]["model_id"],
            "provider": "unknown",
            "local_private": False,
        }
    )
    samples, preds = align(load_samples(args.samples), preds)
    if not samples:
        print("Error: no predictions match the given samples", file=sys.stderr)
        return 1
    summary, _ = model_summary(meta, samples, preds, color="#0a84ff")
    (run_dir / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", "utf-8")

    o = summary["overall"]
    print(f"{summary['model_id']}  n={o['count']}")
    print(
        f"  Hit@Box {o['hit_box_pct']}%  +4pt {o['hit_tol_4pt_pct']}%  "
        f"+8pt {o['hit_tol_8pt_pct']}%  parse-fail {o['parse_failure_pct']}%"
    )
    print(
        f"  miss edge median {_fmt(o['median_miss_edge_pt'], 'pt')} "
        f"p90 {_fmt(o['p90_miss_edge_pt'], 'pt')}  drift "
        f"({_fmt(o['mean_dx_pt'])}, {_fmt(o['mean_dy_pt'])}) pt"
    )
    print(
        f"  latency p50 {summary['latency_p50_ms']}ms p95 {summary['latency_p95_ms']}ms  "
        f"cost/1k {_fmt(summary['cost_per_1k_clicks_usd'], ' USD')}  "
        f"peak RAM {_fmt(summary['peak_ram_mb'], ' MB')}"
    )
    print("  slices:")
    for tag, m in sorted(summary["slices"].items(), key=lambda kv: kv[1]["hit_box_pct"]):
        delta = m["hit_box_pct"] - o["hit_box_pct"]
        print(f"    {tag:<18} n={m['count']:<5} Hit@Box {m['hit_box_pct']:>6}%  ({delta:+.1f})")
    print(f"[OK] Wrote {run_dir / 'summary.json'}")
    return 0


def cmd_build_atlas(args: argparse.Namespace) -> int:
    from eval.atlas import build_atlas_data

    try:
        bundle = build_atlas_data(
            args.samples,
            args.results,
            args.out,
            dataset_version=args.dataset_version,
            image_format=args.image_format,
        )
    except FileNotFoundError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    print(
        f"[OK] Atlas bundle: {len(bundle['models'])} model(s), {len(bundle['samples'])} "
        f"sample(s) -> {args.out / 'bundle.json'}"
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
        "package-fixtures", help="Turn fixture render manifests into schema-valid samples"
    )
    p_pkg.add_argument("--in", dest="input", type=Path, default=Path("fixtures/out"))
    p_pkg.add_argument("--out", type=Path, default=Path("build/dataset-dev"))
    p_pkg.add_argument("--split", choices=["dev", "v1-eval", "train-disjoint"], default="dev")
    p_pkg.add_argument("--version", type=int, default=1)
    p_pkg.add_argument("--start-index", type=int, default=1)

    p_ov = sub.add_parser("overlay", help="Draw ground-truth boxes onto screenshots for QA")
    p_ov.add_argument("samples", type=Path, help="samples.jsonl (images resolved relative to it)")
    p_ov.add_argument("--out", type=Path, default=Path("build/overlays"))
    p_ov.add_argument("--limit", type=int, default=None, help="Max number of images")

    default_samples = Path("dataset/v1/samples.jsonl")
    p_ev = sub.add_parser("eval", help="Run a model over samples (cache-first, budget-capped)")
    p_ev.add_argument("--model", required=True, help="Model id, e.g. mock:oracle")
    p_ev.add_argument("--samples", type=Path, default=default_samples)
    p_ev.add_argument("--split", default=None, help="Only samples of this split")
    p_ev.add_argument("--limit", type=int, default=None)
    p_ev.add_argument("--max-usd", type=float, default=None, help="Hard spend cap (paid models)")
    p_ev.add_argument("--out", type=Path, default=Path("results"))
    p_ev.add_argument("--cache-dir", type=Path, default=Path("eval/cache"))
    p_ev.add_argument("--no-cache", action="store_true", help="Neither read nor write the cache")

    p_sc = sub.add_parser("score", help="Score cached predictions (no model calls)")
    p_sc.add_argument("--predictions", type=Path, required=True)
    p_sc.add_argument("--samples", type=Path, default=default_samples)

    p_at = sub.add_parser("build-atlas-data", help="Compile results/ into the Atlas bundle")
    p_at.add_argument("--results", type=Path, default=Path("results"))
    p_at.add_argument("--samples", type=Path, default=default_samples)
    p_at.add_argument("--out", type=Path, default=Path("atlas/public/data"))
    p_at.add_argument("--dataset-version", default="v1")
    p_at.add_argument("--image-format", choices=["webp", "png"], default="webp")

    args = parser.parse_args(argv)
    if args.command == "validate":
        return cmd_validate(args.path)
    if args.command == "package-fixtures":
        return cmd_package_fixtures(args)
    if args.command == "overlay":
        return cmd_overlay(args)
    if args.command == "eval":
        return cmd_eval(args)
    if args.command == "score":
        return cmd_score(args)
    if args.command == "build-atlas-data":
        return cmd_build_atlas(args)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
