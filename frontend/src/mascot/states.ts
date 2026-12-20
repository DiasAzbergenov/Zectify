// SPEC 4.1/4.2 state table, ported 1:1 from references/spec-source/prototype.js.
import type { EventStage } from '../api/types'

export const MASCOT_STATES = [
  'idle',
  'greeting',
  'upload',
  'extract',
  'thinking',
  'critical',
  'verify',
  'report',
  'success',
  'error',
  'attachment',
  'reading',
  'compare',
] as const

// Browser proof outcomes are separate from the 13 audit / Copilot states.
export type ProofSignal = 'proof_created' | 'proof_local' | 'proof_pending' | 'proof_confirmed' | 'proof_rejected'
export type MascotState = (typeof MASCOT_STATES)[number] | ProofSignal

const neutral = 'M74 105V109H86V105'
const happy = 'M72 103V110H88V103'
const sad = 'M73 112V106H87V112'
const focus = 'M74 106H86'
const surprise = 'M76 103H84V112H76Z'

export interface MascotLook {
  led: string
  eye: string
  label: string
  /** Eye height in viewBox units; eyes are centred on y=92. */
  eyeHeight: number
  mouth: string
  brows: string
}

export const LOOKS: Record<MascotState, MascotLook> = {
  idle: { led: '#facc15', eye: '#b4faff', label: 'Ready to help', eyeHeight: 16, mouth: neutral, brows: '' },
  greeting: { led: '#facc15', eye: '#b4faff', label: 'Hello!', eyeHeight: 10, mouth: happy, brows: '' },
  upload: { led: '#38bdf8', eye: '#a5f3fc', label: 'Document received', eyeHeight: 12, mouth: happy, brows: '' },
  extract: { led: '#38bdf8', eye: '#a5f3fc', label: 'Extracting requirements', eyeHeight: 12, mouth: focus, brows: '' },
  thinking: { led: '#a78bfa', eye: '#ddd6fe', label: 'Analyzing…', eyeHeight: 8, mouth: focus, brows: 'M55 79H68M91 79H104' },
  critical: { led: '#f59e0b', eye: '#fde68a', label: 'Conflict detected!', eyeHeight: 20, mouth: surprise, brows: 'M55 78L68 75M91 75L104 78' },
  verify: { led: '#22d3ee', eye: '#a5f3fc', label: 'Checking evidence', eyeHeight: 10, mouth: focus, brows: '' },
  report: { led: '#818cf8', eye: '#e0e7ff', label: 'Building report', eyeHeight: 14, mouth: neutral, brows: '' },
  success: { led: '#22c55e', eye: '#bbf7d0', label: 'Report ready!', eyeHeight: 10, mouth: happy, brows: '' },
  error: { led: '#ef4444', eye: '#fca5a5', label: 'Task failed', eyeHeight: 13, mouth: sad, brows: 'M55 80L68 84M91 84L104 80' },
  attachment: { led: '#facc15', eye: '#b4faff', label: 'File attached', eyeHeight: 12, mouth: happy, brows: '' },
  reading: { led: '#38bdf8', eye: '#a5f3fc', label: 'Reading attachment', eyeHeight: 10, mouth: focus, brows: '' },
  compare: { led: '#a78bfa', eye: '#ddd6fe', label: 'Comparing documents', eyeHeight: 10, mouth: focus, brows: '' },
  proof_created: { led: '#facc15', eye: '#fde68a', label: 'Commitment created', eyeHeight: 14, mouth: happy, brows: '' },
  proof_local: { led: '#38bdf8', eye: '#a5f3fc', label: 'Local files match', eyeHeight: 14, mouth: happy, brows: '' },
  proof_pending: { led: '#f59e0b', eye: '#fde68a', label: 'Awaiting confirmation', eyeHeight: 10, mouth: focus, brows: '' },
  proof_confirmed: { led: '#22c55e', eye: '#bbf7d0', label: 'Testnet memo confirmed', eyeHeight: 12, mouth: happy, brows: '' },
  proof_rejected: { led: '#ef4444', eye: '#fca5a5', label: 'Verification failed', eyeHeight: 13, mouth: sad, brows: 'M55 80L68 84M91 84L104 80' },
}

/** Accessible names in the order of the prototype controls. */
export const STATE_NAMES: Record<MascotState, string> = {
  idle: 'Idle',
  greeting: 'Greeting',
  upload: 'Document received',
  extract: 'Extraction',
  thinking: 'Analysis',
  critical: 'Conflict',
  verify: 'Checking evidence',
  report: 'Generating report',
  success: 'Success',
  error: 'Error',
  attachment: 'Attachment received',
  reading: 'Reading attachment',
  compare: 'Comparing documents',
  proof_created: 'Commitment created',
  proof_local: 'Local verification passed',
  proof_pending: 'Transaction pending',
  proof_confirmed: 'Testnet memo confirmed',
  proof_rejected: 'Verification failed',
}

/**
 * Backend event stage → mascot state. Only real `Event.stage` values drive the mascot
 * (contracts/Event.schema.json); the UI never fabricates progress.
 */
export const STAGE_TO_STATE: Record<EventStage, MascotState> = {
  document_received: 'upload',
  extracting: 'extract',
  validating_individual: 'thinking',
  validating_global: 'thinking',
  contradiction_detected: 'critical',
  verifying_evidence: 'verify',
  generating_report: 'report',
  completed: 'success',
  failed: 'error',
  attachment_received: 'attachment',
  attachment_reading: 'reading',
  comparing_documents: 'compare',
  copilot_thinking: 'thinking',
  copilot_response_completed: 'idle',
}

/**
 * Dramatic states play a short, finite motion and then settle into the idle float
 * while keeping their colour and face (SPEC 4.2: "briefly play and settle").
 * Work-in-progress states loop while the backend reports that stage.
 */
export const DRAMATIC: ReadonlySet<MascotState> = new Set([
  'greeting', 'upload', 'critical', 'success', 'error', 'attachment',
  'proof_created', 'proof_local', 'proof_confirmed', 'proof_rejected',
])

/** Minimum time each real event is shown so fast offline runs remain legible. */
export const EVENT_DWELL_MS = 650
