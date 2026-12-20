"""Zectify command line (stable specguard package)."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

from .core import AuditError, audit_documents
from .ingest import MAX_UPLOAD_BYTES, DocumentError, ingest_document
from .intelligence import Intelligence, IntelligenceError, provider_selection
from .report import render_json, render_markdown

EXIT_CONFIGURATION = 2
EXIT_INCOMPLETE = 3


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Zectify requirements review.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("check-provider", help="Check the DeepSeek catalog or local Overpay configuration.")
    commands.add_parser(
        "overpay-usage", help="Show aggregate costs from the local ledger, without network access."
    )
    validator = commands.add_parser("validate", help="Audit PDF, Markdown or TXT files.")
    validator.add_argument(
        "--input",
        type=Path,
        required=True,
        action="append",
        help="Specification path. Repeat for multiple files.",
    )
    validator.add_argument("--output", type=Path, required=True, help="Path to the .md or .json report.")
    validator.add_argument("--json-output", type=Path, help="Optional path to an additional JSON report.")
    validator.add_argument(
        "--reference-roles",
        action="store_true",
        help="Use verifiable source references for individual, critic and risk analysis.",
    )
    mode = validator.add_mutually_exclusive_group()
    mode.add_argument("--offline", action="store_true", help="Run local checks without sending data.")
    mode.add_argument(
        "--consent",
        action="store_true",
        help="Allow paid processing of document text by the configured provider (DeepSeek or Overpay and its upstream model).",
    )
    return parser


def _write(path: Path, content: str) -> None:
    temporary = None
    try:
        with NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as file:
            temporary = Path(file.name)
            file.write(content)
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def _output_paths(args: argparse.Namespace) -> list[tuple[Path, str]]:
    suffix = args.output.suffix.lower()
    if suffix not in {".md", ".markdown", ".json"}:
        raise ValueError("Choose a .md or .json output file.")
    output = [(args.output, suffix)]
    if args.json_output is not None:
        if args.json_output.suffix.lower() != ".json":
            raise ValueError("The additional report must have a .json extension.")
        output.append((args.json_output, ".json"))
    paths = {path.resolve() for path, _ in output}
    if len(paths) != len(output) or paths.intersection(path.resolve() for path in args.input):
        raise ValueError("Input and report paths must be distinct.")
    if any(not path.parent.is_dir() or (path.exists() and not path.is_file()) for path, _ in output):
        raise ValueError("Choose an existing directory and a report filename.")
    return output


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    if args.command == "overpay-usage":
        from .overpay import usage_summary

        try:
            print(usage_summary())
        except IntelligenceError as error:
            print(f"Could not read usage ({error.code}).", file=sys.stderr)
            return EXIT_CONFIGURATION
        return 0
    if args.command == "check-provider":
        try:
            selected = provider_selection()
            engine = Intelligence(live=True, provider=selected)
            if selected == "overpay":
                print(
                    "Local Overpay settings passed. No network request was made. Account access is untested."
                )
                return 0
            engine.provider.verify_audit_models()
        except IntelligenceError as error:
            print(f"Could not check provider ({error.code}).", file=sys.stderr)
            return EXIT_CONFIGURATION
        print("Both models are listed in the DeepSeek catalog. No generation requests were sent.")
        return 0
    if not args.offline and not args.consent:
        print(
            "Sending text to an external provider requires --consent. Use --offline for local checks.",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION
    try:
        paths = _output_paths(args)
        documents = []
        for path in args.input:
            with path.open("rb") as file:
                documents.append(ingest_document(path.name, file.read(MAX_UPLOAD_BYTES + 1)))
        provider = None
        if not args.offline:
            selected = provider_selection()
            provider = Intelligence(live=True, reference_roles=args.reference_roles, provider=selected)
            if selected == "deepseek":
                provider.provider.verify_audit_models()
        result = audit_documents(documents, provider)
        for path, suffix in paths:
            _write(path, render_json(result) if suffix == ".json" else render_markdown(result))
    except IntelligenceError as error:
        if error.code == "spend_limit_reached":
            print("Overpay refused the order (spend_limit_reached). The audit stopped.", file=sys.stderr)
            return EXIT_CONFIGURATION
        print(f"Could not configure the model ({error.code}). Check your provider settings.", file=sys.stderr)
        return EXIT_CONFIGURATION
    except (DocumentError, AuditError, ValueError) as error:
        print(str(error), file=sys.stderr)
        return EXIT_CONFIGURATION
    except OSError:
        print("Could not read the input files or write the report.", file=sys.stderr)
        return EXIT_CONFIGURATION

    if result.mode == "live" and not result.coverage.complete:
        print("Report saved. Semantic review is incomplete.", file=sys.stderr)
        return EXIT_INCOMPLETE
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
