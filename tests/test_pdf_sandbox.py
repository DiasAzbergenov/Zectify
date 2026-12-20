"""Security regressions for the isolated PDF parser, using synthetic inputs."""

import subprocess
import sys
import time
from pathlib import Path

import pymupdf
import pytest

from specguard import pdf_sandbox
from specguard.ingest import DocumentError, ingest_document

windows = pytest.mark.skipif(sys.platform != "win32", reason="Windows Job Object")


def sample():
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((72, 72), "REQ-101: The service must issue a receipt.")
        return pdf.tobytes()


def test_parser_has_an_allowlisted_environment_and_anonymous_command(monkeypatch):
    monkeypatch.setenv("SPECGUARD_SYNTHETIC_PRIVATE_VALUE", "excluded")
    popen = subprocess.Popen
    seen = []

    def inspect(args, **kwargs):
        seen.append(set(kwargs["env"]))
        assert "private-name.pdf" not in args
        assert "-I" in args
        assert kwargs["stderr"] == subprocess.DEVNULL
        return popen(args, **kwargs)

    monkeypatch.setattr(subprocess, "Popen", inspect)
    document = ingest_document("private-name.pdf", sample())
    assert document.filename == "private-name.pdf"
    assert seen == [{"SystemRoot", "SPECGUARD_PDF_JOB"} if sys.platform == "win32" else {"PATH", "LC_ALL"}]


def test_timeout_rejects_a_valid_pdf(monkeypatch):
    monkeypatch.setattr(pdf_sandbox, "WALL_SECONDS", 0)
    with pytest.raises(DocumentError, match="time or memory"):
        ingest_document("timeout.pdf", sample())


@windows
def test_missing_job_rejects_valid_pdf_before_reading():
    with pytest.raises(DocumentError, match="process isolation is unavailable"):
        pdf_sandbox._parse_pdf("valid.pdf", sample(), {"SystemRoot": pdf_sandbox.os.environ["SystemRoot"]})


@windows
def test_job_creation_failure_never_starts_a_parser(monkeypatch):
    from specguard import windows_pdf_job

    def deny(*args):
        raise OSError("sensitive diagnostic")

    monkeypatch.setattr(windows_pdf_job, "parser_job", deny)
    monkeypatch.setattr(subprocess, "Popen", lambda *a, **kw: pytest.fail("worker started without a job"))
    with pytest.raises(DocumentError, match="^PDF process isolation is unavailable\\.$"):
        ingest_document("valid.pdf", sample())


@windows
def test_windows_job_enforces_memory_and_terminates_worker_on_close(tmp_path):
    from specguard.windows_pdf_job import parser_job

    ready = tmp_path / "limited"
    worker = """
import sys, time
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from specguard.windows_pdf_job import enter_parser_job
enter_parser_job(sys.argv[2])
try:
    data = bytearray(96 * 1024 * 1024)
except MemoryError:
    Path(sys.argv[3]).touch()
    time.sleep(15)
"""
    root = Path(__file__).resolve().parents[1]
    with parser_job(64 * 1024 * 1024, 10) as name:
        proc = subprocess.Popen([sys.executable, "-I", "-B", "-c", worker, root, name, ready])
        deadline = time.monotonic() + 8
        while proc.poll() is None and not ready.exists() and time.monotonic() < deadline:
            time.sleep(0.02)
        assert ready.exists() and proc.poll() is None
    proc.wait(timeout=4)
