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

    args = parser.parse_args(argv)
    if args.command == "validate":
        return cmd_validate(args.path)
    if args.command == "package-fixtures":
        return cmd_package_fixtures(args)
    if args.command == "overlay":
        return cmd_overlay(args)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
