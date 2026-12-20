// Russian display labels for contract enums. Values come from contracts/openapi.json.
import type { EventStage, Finding, Readiness, RequirementAssessment, Severity } from './api/types'

export const STAGE_LABELS: Record<EventStage, string> = {
  document_received: 'Document received',
  extracting: 'Extracting requirements',
  validating_individual: 'Checking individual requirements',
  validating_global: 'Checking dependencies and consistency',
  contradiction_detected: 'Conflict detected',
  verifying_evidence: 'Checking evidence',
  generating_report: 'Generating report',
  completed: 'Audit complete',
  failed: 'Audit failed',
  attachment_received: 'Attachment received',
  attachment_reading: 'Reading attachment',
  comparing_documents: 'Comparing documents',
  copilot_thinking: 'Dias is checking your question',
  copilot_response_completed: 'Dias has an answer',
}

/** Audit pipeline stages in display order (copilot/attachment stages are shown in the Copilot). */
export const PIPELINE: { stage: EventStage; label: string }[] = [
  { stage: 'document_received', label: 'Receiving document' },
  { stage: 'extracting', label: 'Extracting requirements' },
  { stage: 'validating_individual', label: 'Checking requirements' },
  { stage: 'validating_global', label: 'Checking conflicts and dependencies' },
  { stage: 'verifying_evidence', label: 'Checking evidence' },
  { stage: 'generating_report', label: 'Generating report' },
]

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'Critical',
  major: 'High',
  minor: 'Medium',
  informational: 'Info',
}

export const SEVERITY_ORDER: Severity[] = ['critical', 'major', 'minor', 'informational']

export const FINDING_STATUS_LABELS: Record<Finding['status'], string> = {
  confirmed: 'Confirmed',
  requires_clarification: 'Needs clarification',
  context_dependent: 'Context dependent',
}

export const VERDICT_LABELS: Record<Readiness['verdict'], string> = {
  ready: 'Ready for development',
  ready_with_conditions: 'Ready with conditions',
  requires_revision: 'Revision required',
  unable_to_determine: 'Readiness undetermined',
}

export const ASSESSMENT_LABELS: Record<RequirementAssessment['status'], string> = {
  complete: 'Verified',
  incomplete: 'Partially checked',
  offline: 'Formal checks only',
}

export const CRITERION_STATUS_LABELS: Record<string, string> = {
  valid: 'Meets criterion',
  confirmed_defect: 'Defect',
  requires_clarification: 'Needs clarification',
  context_dependent: 'Context dependent',
  insufficient_evidence: 'Insufficient evidence',
  not_applicable: 'Not applicable',
}

export const CRITERION_LABELS: Record<string, string> = {
  completeness: 'Completeness',
  correctness: 'Correctness',
  unambiguity: 'Clarity',
  unambiguous: 'Clarity',
  consistency: 'Consistency',
  verifiability: 'Verifiability',
  testability: 'Testability',
  traceability: 'Traceability',
  feasibility: 'Feasibility',
  necessity: 'Necessity',
  singularity: 'Singularity',
  conformity: 'Conformity',
  appropriateness: 'Appropriateness',
}

export const criterionLabel = (c: string) => CRITERION_LABELS[c] ?? c

/** Mirrors specguard/core.py CONTRADICTIONS. */
export const CONTRADICTION_KINDS = new Set(['contradiction', 'conflict', 'противоречие'])
export const isContradiction = (f: Finding) => CONTRADICTION_KINDS.has(f.kind)

export const PURPOSE_LABELS = {
  context: 'Context',
  comparison: 'Comparison',
  revision: 'Revision',
} as const

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.ceil(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export function fileTypeLabel(name: string): string {
  const ext = name.split('.').pop()?.toUpperCase() ?? ''
  return ext === 'MARKDOWN' ? 'MD' : ext
}

export function shortId(id: string, keep = 8): string {
  const dash = id.indexOf('-')
  const prefix = dash > 0 && dash < 9 ? id.slice(0, dash + 1) : ''
  const rest = id.slice(prefix.length)
  return prefix + (rest.length > keep ? rest.slice(0, keep) : rest)
}
