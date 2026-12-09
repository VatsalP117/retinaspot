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
