"""Render the same audit result as a Russian report or structured JSON."""

from __future__ import annotations

import re
from collections.abc import Mapping

from .models import AuditResult, Evidence, Finding

_SEVERITY = {
    "critical": "Critical",
    "major": "Major",
    "minor": "Minor",
    "informational": "Informational",
}
_STATUS = {
    "confirmed": "Confirmed",
    "requires_clarification": "Needs clarification",
    "context_dependent": "Context dependent",
    "valid": "No violation found",
    "confirmed_defect": "Confirmed defect",
    "insufficient_evidence": "Insufficient evidence",
    "not_applicable": "Not applicable",
}
_CRITERIA = {
    "necessity": "Necessity",
    "appropriateness": "Appropriateness",
    "unambiguity": "Unambiguity",
    "completeness": "Completeness",
    "singularity": "Singularity",
    "feasibility": "Feasibility",
    "verifiability": "Verifiability",
    "correctness": "Correctness",
    "conformance": "Conformance",
    "consistency": "Consistency",
    "traceability": "Traceability",
}
_VERDICT = {
    "ready": "Ready",
    "ready_with_conditions": "Ready with conditions",
    "requires_revision": "Requires revision",
    "unable_to_determine": "Readiness unknown",
}
_CHECK = {
    "complete": "Semantic review complete",
    "incomplete": "Semantic review incomplete",
    "offline": "Only local rule checks ran",
}
_ROLE = {
    "extract": "Extraction",
    "individual": "Individual requirements",
    "global": "Requirement set",
    "critic": "Independent review",
}
_REJECTED = {"unsupported": "Unsupported by source", "duplicate": "Duplicate", "rejected": "Rejected"}


def _md(value: str) -> str:
    flat = re.sub(r"\s+", " ", value).strip()
    return re.sub(r"([\\`*_{}\[\]()<>#!+|~])", r"\\\1", flat)


def _location(evidence: Evidence, documents: Mapping[str, str]) -> str:
    loc = evidence.location
    parts = [_md(documents[loc.document_id])]
    if loc.page:
        parts.append(f"p. {loc.page}")
    if loc.line_start:
        end = f"–{loc.line_end}" if loc.line_end and loc.line_end != loc.line_start else ""
        parts.append(f"line {loc.line_start}{end}")
    if loc.section:
        parts.append(f"section “{_md(loc.section)}”")
    parts.append(f"`{loc.block_id}`")
    return ", ".join(parts)


def _source(evidence: Evidence, documents: Mapping[str, str]) -> list[str]:
    location = _location(evidence, documents)
    if evidence.kind == "absence":
        scope = evidence.scope
        if scope == evidence.location.document_id:
            scope = "entire document"
        return [f"- Scope checked for omissions “{_md(scope or 'specified passage')}” ({location})."]
    quote = evidence.quote or ""
    fence = "`" * max([3, *(len(run) + 1 for run in re.findall(r"`+", quote))])
    return [f"Source: {location}.", "", fence + "text", quote, fence]


def _finding(finding: Finding, documents: Mapping[str, str], heading: str = "####") -> list[str]:
    result = [
        f"{heading} {_md(finding.title)}",
        "",
        f"`{finding.finding_id}` · {_SEVERITY[finding.severity]} · {_STATUS[finding.status]}",
        "",
        f"**Criterion** — {_md(_CRITERIA.get(finding.criterion, finding.criterion))}.",
        "",
        _md(finding.explanation),
        "",
        f"**Impact** — {_md(finding.impact)}",
        "",
        f"**Recommendation** — {_md(finding.recommendation)}",
        "",
    ]
    if finding.conflict_scenario:
        result.extend([f"**Conflict scenario** — {_md(finding.conflict_scenario)}", ""])
    if finding.requirement_ids:
        linked = ", ".join(f"`{item}`" for item in finding.requirement_ids)
        result.extend([f"**Related requirements** — {linked}.", ""])
    for evidence in finding.evidence:
        result.extend([*_source(evidence, documents), ""])
    if finding.review_explanation:
        result.extend([f"**Reviewer decision** — {_md(finding.review_explanation)}", ""])
    if finding.counterevidence:
        result.extend(["**Evidence for an alternative interpretation**", ""])
        for evidence in finding.counterevidence:
            result.extend([*_source(evidence, documents), ""])
    return result


def render_markdown(result: AuditResult) -> str:
    documents = {doc.document_id: doc.filename for doc in result.documents}
    lines = [
        "# Requirements audit report",
        "",
        "## 1. Run details",
        "",
        f"- Documents: {', '.join(_md(name) for name in documents.values())}",
        f"- Date and time (UTC): {result.created_at:%Y-%m-%d %H:%M:%S}",
        f"- Model: {_md(result.model)}",
        f"- Agent version: {_md(result.agent_version)}",
        f"- Audit ID: `{result.audit_id}`",
        f"- Mode: {'semantic review and rule checks' if result.mode == 'live' else 'local rule checks'}",
    ]
    for document in result.documents:
        lines.append(f"- SHA-256 for “{_md(document.filename)}”: `{document.sha256}`")
    prompt_versions = ", ".join(
        dict.fromkeys(row.prompt_version for row in result.usage if row.prompt_version)
    )
    if prompt_versions:
        lines.append(f"- Prompt versions: {_md(prompt_versions)}")
    lines.extend(
        [
            "",
            "## 2. Requirements register",
            "",
            "| Internal ID | ID in document | Summary | Quote | Location |",
            "| --- | --- | --- | --- | --- |",
        ]
    )
    for req in result.requirements:
        quotes = " / ".join(f"“{_md(cite.quote or '')}”" for cite in req.evidence)
        locations = "; ".join(_location(cite, documents) for cite in req.evidence)
        original_id = _md(req.original_id) if req.original_id else "—"
        lines.append(
            f"| `{req.requirement_id}` | {original_id} | {_md(req.summary)} | {quotes} | {locations} |"
        )
    if not result.requirements:
        lines.extend(["", "No requirements identified for review."])
    lines.extend(["", "## 3. Individual requirement checks", ""])

    requirements = {req.requirement_id: req for req in result.requirements}
    findings = {finding.finding_id: finding for finding in result.findings}
    included = set()
    for assessment in result.assessments:
        req = requirements[assessment.requirement_id]
        lines.extend(
            [
                f"### `{req.requirement_id}` — {_md(req.summary)}",
                "",
                f"**Status** — {_CHECK[assessment.status]}.",
                "",
            ]
        )
        for evidence in req.evidence:
            lines.extend([*_source(evidence, documents), ""])
        if assessment.criteria:
            lines.extend(["| Criterion | Result | Rationale |", "| --- | --- | --- |"])
            for item in assessment.criteria:
                name = _CRITERIA.get(item.criterion, item.criterion)
                lines.append(f"| {_md(name)} | {_STATUS[item.status]} | {_md(item.explanation)} |")
            lines.append("")
        for finding_id in assessment.finding_ids:
            finding = findings[finding_id]
            if finding.scope == "individual" and finding_id not in included:
                lines.extend(_finding(finding, documents))
                included.add(finding_id)
            else:
                lines.append(f"- Related finding `{finding_id}` — {_md(finding.title)}.")
        if assessment.finding_ids:
            lines.append("")
        elif assessment.status == "complete":
            lines.extend(["No confirmed defects or other findings supported by the source.", ""])
    for finding in result.findings:
        if finding.scope == "individual" and finding.finding_id not in included:
            lines.extend(_finding(finding, documents, "###"))

    lines.extend(["## 4. Review of the full requirement set", ""])
    cov = result.coverage
    lines.extend(
        [
            f"- Semantic review of sources: {cov.extraction_blocks_reviewed} of {cov.source_blocks} blocks.",
            f"- Individual semantic review: {cov.individually_assessed} of {cov.requirements} requirements.",
            f"- Global semantic review: {'complete' if cov.global_pass_complete else 'incomplete'}.",
            f"- Independent review of proposed findings: {'complete' if cov.critic_complete else 'incomplete'}.",
            "",
        ]
    )
    global_findings = [finding for finding in result.findings if finding.scope == "global"]
    for finding in global_findings:
        lines.extend(_finding(finding, documents, "###"))
    if not global_findings:
        lines.extend(["No findings for the requirement set as a whole.", ""])
    if result.rejected_candidates:
        lines.extend(["### Rejected and duplicate findings", ""])
        for item in result.rejected_candidates:
            lines.append(
                f"- `{item.candidate_id}` · {_REJECTED[item.status]} · {_md(item.title)}. {_md(item.reason)}"
            )
        lines.append("")
    if result.limitations:
        lines.extend(["### Limitations", ""])
        lines.extend(f"- {_md(item)}" for item in result.limitations)
        lines.append("")

    readiness = result.readiness
    counts = readiness.confirmed_by_severity
    critical = [
        finding
        for finding in result.findings
        if finding.status == "confirmed" and finding.severity == "critical"
    ]
    lines.extend(
        [
            "## 5. Summary",
            "",
            f"- Requirements identified: {len(result.requirements)}.",
            f"- Confirmed defects: {counts['critical'] + counts['major'] + counts['minor']}.",
            f"- Critical: {counts['critical']}. Major: {counts['major']}. Minor: {counts['minor']}.",
            f"- Informational findings: {counts['informational']}.",
            f"- Open questions: {readiness.clarification_count}.",
            "",
            "### Critical defects",
            "",
        ]
    )
    if critical:
        lines.extend(f"- `{finding.finding_id}` — {_md(finding.title)}." for finding in critical)
    else:
        lines.append("The completed checks confirmed no critical defects.")
    if result.usage:
        lines.extend(
            [
                "",
                "### Model usage",
                "",
                "| Stage | Model | Attempt | Input | Reasoning | Output including reasoning | Result |",
                "| --- | --- | ---: | ---: | ---: | ---: | --- |",
            ]
        )
        for row in result.usage:
            stat = "Validated" if row.status == "validated" else _md(row.status or "Unknown")
            counts = [
                str(value) if value is not None else "—"
                for value in (
                    row.attempt,
                    row.input_tokens,
                    row.reasoning_tokens,
                    row.output_tokens,
                )
            ]
            lines.append(
                f"| {_ROLE.get(row.role, _md(row.role))} | {_md(row.model or '—')} | {' | '.join(counts)} | {stat} |"
            )

    lines.extend(
        [
            "",
            "## 6. Conclusion",
            "",
            f"**Readiness for development and testing — {_VERDICT[readiness.verdict].lower()}.**",
            "",
            readiness.rationale,
            "",
            "### Priority fixes",
            "",
        ]
    )
    if readiness.priority_finding_ids:
        for index, finding_id in enumerate(readiness.priority_finding_ids, 1):
            finding = findings[finding_id]
            lines.append(
                f"{index}. `{finding.finding_id}` — {_md(finding.title)}. {_md(finding.recommendation)}"
            )
    else:
        lines.append("The completed checks identified no priority fixes.")
    return "\n".join(lines) + "\n"


def render_json(result: AuditResult) -> str:
    return result.model_dump_json(indent=2) + "\n"
