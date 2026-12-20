"""Single-process, bounded, ephemeral storage for the local demo API."""

import os
import secrets
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException

from .http_models import Attachment, AuditStatus, Event, SessionTicket
from .ingest import DocumentError, ingest_document
from .models import AuditResult, DocumentMetadata, SourceDocument

TTL = 3600
lock = threading.RLock()
audit_slots = threading.BoundedSemaphore(2)
parse_slots = threading.BoundedSemaphore(2)


@dataclass
class Job:
    id: str
    docs: list[SourceDocument]
    status: str = "queued"
    result: AuditResult | None = None
    error: str | None = None
    events: list[Event] = field(default_factory=list)
    attachments: dict[str, tuple[Attachment, SourceDocument]] = field(default_factory=dict)
    history: list[tuple[tuple[str, ...], dict[str, str]]] = field(default_factory=list)
    conversation_lock: threading.Lock = field(default_factory=threading.Lock)


@dataclass
class SessionData:
    expires: float
    documents: dict[str, SourceDocument] = field(default_factory=dict)
    jobs: dict[str, Job] = field(default_factory=dict)


class Sessions:
    def __init__(self):
        self.data = {}

    def purge(self):
        with lock:
            now = time.monotonic()
            for key in [k for k, v in self.data.items() if v.expires <= now]:
                del self.data[key]

    def create(self):
        with lock:
            self.purge()
            if len(self.data) >= 24:
                raise HTTPException(429, "Session limit reached.")
            token = secrets.token_urlsafe(32)
            self.data[token] = SessionData(time.monotonic() + TTL)
            selected = os.getenv("SPECGUARD_PROVIDER", "deepseek").lower()
            provider = {"deepseek": "DeepSeek", "overpay": "Overpay"}.get(selected)
            return SessionTicket(
                token=token,
                ttl_seconds=TTL,
                live_provider=provider if os.getenv("SPECGUARD_LIVE") == "1" else None,
            )

    def authenticate(self, token):
        with lock:
            self.purge()
            if token not in self.data:
                raise HTTPException(401, "A valid session is required.")
            return self.data[token]


sessions = Sessions()


def metadata(document):
    return DocumentMetadata.model_validate(document.model_dump(include=set(DocumentMetadata.model_fields)))


@contextmanager
def capacity(semaphore):
    if not semaphore.acquire(blocking=False):
        raise HTTPException(429, "The service is busy. Try again later.")
    try:
        yield
    finally:
        semaphore.release()


def parse(filename, data):
    with capacity(parse_slots):
        try:
            return ingest_document(filename, data)
        except DocumentError as exc:
            raise HTTPException(422, str(exc)) from None


def save_document(s, filename, data):
    doc = parse(filename, data)
    with lock:
        if doc.document_id not in s.documents and len(s.documents) >= 6:
            raise HTTPException(429, "Document limit reached for this session.")
        s.documents.setdefault(doc.document_id, doc)
        return metadata(s.documents[doc.document_id])


def job_for(s, audit_id):
    with lock:
        if audit_id not in s.jobs:
            raise HTTPException(404, "Audit not found.")
        return s.jobs[audit_id]


def event(job, stage, details=None):
    with lock:
        # Result data retains all findings; polling keeps a bounded recent window.
        sequence = job.events[-1].sequence + 1 if job.events else 1
        item = Event(
            sequence=sequence,
            stage=stage,
            time=datetime.now(timezone.utc),
            finding_id=next(iter((details or {}).get("finding_ids", [])), None),
        )
        job.events.append(item)
        del job.events[:-256]


def job_status(s, audit_id):
    with lock:
        job = job_for(s, audit_id)
        return AuditStatus(audit_id=job.id, status=job.status, events=list(job.events), error=job.error)


def provider_for(mode, consent):
    if mode == "offline":
        return None
    if mode != "live" or consent is not True:
        raise HTTPException(400, "External processing requires explicit consent.")
    if os.getenv("SPECGUARD_LIVE") != "1":
        raise HTTPException(503, "The server is not configured for external analysis.")
    from .intelligence import Intelligence, IntelligenceError, provider_selection

    try:
        return Intelligence(live=True, provider=provider_selection())
    except IntelligenceError as exc:
        raise HTTPException(503, f"Provider error ({exc.code}).") from None


def queue_audit(s, req, tasks):
    if len(set(req.document_ids)) != len(req.document_ids):
        raise HTTPException(422, "A document was specified more than once.")
    with lock:
        if any(i not in s.documents for i in req.document_ids):
            raise HTTPException(404, "Document not found.")
        if len(s.jobs) >= 6:
            raise HTTPException(429, "Audit limit reached for this session.")
        provider = provider_for(req.mode, req.allow_external_processing)
        if not audit_slots.acquire(blocking=False):
            raise HTTPException(429, "The audit queue is busy.")
        job = Job(uuid4().hex, [s.documents[key] for key in req.document_ids])
        s.jobs[job.id] = job
        event(job, "document_received")
        tasks.add_task(run_job, job, provider)
        return job_status(s, job.id)


def run_job(job, provider):
    from .provider import IntelligenceError

    try:
        from .core import audit_documents
        from .report import render_markdown

        with lock:
            job.status = "running"

        def progress(stage, details=None):
            if stage not in {"document_received", "generating_report", "completed", "failed"}:
                event(job, stage, details)

        result = audit_documents(job.docs, provider=provider, audit_id=job.id, progress=progress)
        event(job, "generating_report")
        render_markdown(result)
        with lock:
            job.result = result
            job.status = "completed"
            event(job, "completed")
    except Exception as exc:
        with lock:
            job.status = "failed"
            job.error = (
                "Overpay refused the order (spend_limit_reached). The audit stopped."
                if isinstance(exc, IntelligenceError) and exc.code == "spend_limit_reached"
                else "The audit could not be completed."
            )
            event(job, "failed")
    finally:
        audit_slots.release()


def get_result(s, audit_id):
    with lock:
        job = job_for(s, audit_id)
        if job.result is None:
            raise HTTPException(409, job.error or "The result is not ready yet.")
        return job.result


def audit_document(s, audit_id, document_id):
    with lock:
        job = job_for(s, audit_id)
        for doc in [*job.docs, *(d for _, d in job.attachments.values())]:
            if doc.document_id == document_id:
                return doc
    raise HTTPException(404, "Source not found.")


def save_attachment(s, audit_id, filename, data, purpose):
    job = job_for(s, audit_id)
    get_result(s, audit_id)
    event(job, "attachment_received")
    event(job, "attachment_reading")
    doc = parse(filename, data)
    with lock:
        if len(job.attachments) >= 4:
            raise HTTPException(429, "Attachment limit reached.")
        attachment = Attachment(attachment_id=uuid4().hex, document=metadata(doc), purpose=purpose)
        job.attachments[attachment.attachment_id] = attachment, doc
        return attachment


def attachments(s, audit_id):
    with lock:
        return [meta for meta, _ in job_for(s, audit_id).attachments.values()]


def drop_attachment(s, audit_id, attachment_id):
    job = job_for(s, audit_id)
    with capacity(job.conversation_lock), lock:
        if job.attachments.pop(attachment_id, None) is None:
            raise HTTPException(404, "Attachment not found.")
        job.history.clear()
