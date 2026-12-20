"""Rehearse the synthetic audit offline. Never submit a wallet operation."""

import argparse
import json
import sys
from pathlib import Path

from specguard import proof
from specguard.__main__ import main as audit

SOURCE = Path("benchmarks/fixtures/proof-example.md")
DEFAULT = Path(".specguard/proof-weekend")


def substitute(data: bytes, old: bytes, new: bytes) -> bytes:
    changed = data.replace(old, new, 1)
    if len(changed) != len(data) or sum(a != b for a, b in zip(data, changed)) != 1:
        raise ValueError("Expected exactly one byte substitution.")
    return changed


def rehearse(directory: Path) -> None:
    source = directory / "spec.md"
    report = directory / "audit.json"
    opening = directory / "opening.json"
    changed_source = directory / "changed-spec.md"
    changed_report = directory / "changed-audit.json"

    def files(doc: Path, result: Path) -> list[str]:
        return ["--input", str(doc), "--report", str(result), "--opening", str(opening)]

    # A fresh directory is the only place this rehearsal may create files. Never replace a bundle.
    fresh = not directory.exists()
    if fresh:
        directory.mkdir(parents=True, mode=0o700)
        source.write_bytes(SOURCE.read_bytes())
        if audit(["validate", "--offline", "--input", str(source), "--output", str(report)]) != 0:
            raise ValueError("Offline audit failed.")
        if proof.main(["prepare", *files(source, report)]) != 0:
            raise ValueError("Could not prepare the commitment.")
    else:
        print("Reusing the original audit and opening. No files will be replaced.")

    if proof.main(["check", *files(source, report)]) != 0:
        raise ValueError("The original bundle did not pass.")
    original = report.read_bytes()
    result = json.loads(original)
    print(
        f"Offline audit: {len(result['findings'])} finding(s). Complete coverage: {result['coverage']['complete']}."
    )
    print(f"Commitment: {json.loads(opening.read_bytes())['commitment']}")
    mutations = [
        (changed_source, substitute(source.read_bytes(), b"501", b"502")),
        (changed_report, substitute(original, b'  "', b' \t"')),
    ]
    if json.loads(mutations[1][1]) != result:
        raise ValueError("The JSON whitespace change altered the parsed report.")
    for path, data in mutations:
        if fresh:
            path.write_bytes(data)
        if path.read_bytes() != data:
            raise ValueError("A tamper example differs from the expected one-byte edit.")
        test = files(path, report) if path == changed_source else files(source, path)
        print(f"Local negative control: {path.name}, one byte replaced. Expect rejection.", flush=True)
        if proof.main(["check", *test]) != 2:
            raise ValueError("A one-byte edit was not rejected.")
    print(f"Local rehearsal passed. No wallet contacted. Bundle: {directory}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--directory", type=Path, default=DEFAULT, help="Fresh or previously rehearsed folder"
    )
    args = parser.parse_args()
    try:
        rehearse(args.directory)
    except (OSError, ValueError, KeyError):
        print("Rehearsal failed. Preserve existing files and try a fresh --directory.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
