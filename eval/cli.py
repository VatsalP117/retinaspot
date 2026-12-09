"""Placeholder CLI entrypoint for `retinaspot` (expanded in M3)."""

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

    args = parser.parse_args(argv)
    if args.command == "validate":
        return cmd_validate(args.path)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
