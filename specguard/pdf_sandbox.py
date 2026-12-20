"""Parse PDFs in a short-lived child with an independent memory and time budget."""

import os
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

MAX_RSS = 384 * 1024 * 1024
MAX_OUTPUT = 16 * 1024 * 1024
WALL_SECONDS = 15
CPU_SECONDS = 10


def _apply_limits():
    if sys.platform == "win32":
        from specguard.windows_pdf_job import enter_parser_job

        enter_parser_job(os.environ.pop("SPECGUARD_PDF_JOB"))
        return

    import resource

    resource.setrlimit(resource.RLIMIT_CPU, (CPU_SECONDS, CPU_SECONDS + 1))
    resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_OUTPUT, MAX_OUTPUT))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    if sys.platform.startswith("linux"):
        resource.setrlimit(resource.RLIMIT_AS, (MAX_RSS * 2, MAX_RSS * 2))


def _worker():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    # Apply limits after exec, before importing the parser or reading the file.
    try:
        _apply_limits()
    except (ImportError, KeyError, OSError, ValueError):
        return 3
    from specguard.ingest import MAX_UPLOAD_BYTES, DocumentError, _ingest_document_in_process

    try:
        document = _ingest_document_in_process("document.pdf", sys.stdin.buffer.read(MAX_UPLOAD_BYTES + 1))
    except DocumentError as exc:
        sys.stdout.buffer.write(str(exc).encode("utf-8")[:2048])
        return 2
    payload = document.model_dump_json().encode("utf-8")
    if len(payload) > MAX_OUTPUT:
        return 4
    sys.stdout.buffer.write(payload)
    return 0


@contextmanager
def _worker_environment():
    # Do not inherit provider credentials, wallet settings or session identifiers.
    if sys.platform == "win32":
        from .windows_pdf_job import parser_job

        with parser_job(MAX_RSS, CPU_SECONDS) as name:
            yield {"SystemRoot": os.environ["SystemRoot"], "SPECGUARD_PDF_JOB": name}
    else:
        yield {"PATH": os.defpath, "LC_ALL": "C"}


def ingest_pdf(filename, data):
    from .ingest import DocumentError

    if sys.platform not in ("win32", "darwin") and not sys.platform.startswith("linux"):
        raise DocumentError("Secure PDF parsing requires Windows, Linux or macOS.")
    try:
        with _worker_environment() as environment:
            return _parse_pdf(filename, data, environment)
    except (ImportError, KeyError, OSError):
        raise DocumentError("PDF process isolation is unavailable.") from None


def _parse_pdf(filename, data, environment):
    import psutil
    from pydantic import ValidationError

    from .ingest import DocumentError
    from .models import SourceDocument

    with tempfile.TemporaryFile() as source, tempfile.TemporaryFile() as output:
        source.write(data)
        source.seek(0)
        with subprocess.Popen(
            [sys.executable, "-I", "-B", str(Path(__file__).resolve())],
            env=environment,
            stdin=source,
            stdout=output,
            stderr=subprocess.DEVNULL,
        ) as proc:
            deadline = time.monotonic() + WALL_SECONDS
            try:
                child = psutil.Process(proc.pid)
                while proc.poll() is None:
                    if time.monotonic() >= deadline or child.memory_info().rss > MAX_RSS:
                        raise DocumentError("PDF processing exceeded the time or memory limit.")
                    try:
                        proc.wait(timeout=0.05)
                    except subprocess.TimeoutExpired:
                        continue
            except psutil.NoSuchProcess:
                pass
            except psutil.AccessDenied:
                raise DocumentError("PDF process resource monitoring is unavailable.") from None
            finally:
                if proc.poll() is None:
                    proc.kill()
                proc.wait()
        output.seek(0)
        if proc.returncode == 2:
            msg = output.read(2048).decode("utf-8", errors="replace")
            raise DocumentError(msg or "Could not read the PDF.")
        if proc.returncode == 3:
            raise DocumentError("PDF process isolation is unavailable.")
        if proc.returncode == 4:
            raise DocumentError("The extracted document is too large.")
        if proc.returncode != 0:
            raise DocumentError("The isolated process could not parse the PDF.")
        payload = output.read(MAX_OUTPUT + 1)
        if len(payload) > MAX_OUTPUT:
            raise DocumentError("The extracted document is too large.")
        try:
            # Keep the validated upload name out of the process command line.
            return SourceDocument.model_validate_json(payload).model_copy(update={"filename": filename})
        except ValidationError:
            raise DocumentError("Invalid PDF parser output.") from None


if __name__ == "__main__":
    raise SystemExit(_worker())
