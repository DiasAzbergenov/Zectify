import type { AnalysisMode } from '../api/types'
import { Icon } from './Icons'

/** Always distinguishes offline deterministic checks from live analysis. */
export function ModeBadge({ mode, model }: { mode: AnalysisMode; model?: string }) {
  if (mode === 'live') {
    return (
      <span className="badge badge-live" title="AI semantic analysis">
        <Icon name="sparkle" size={13} /> Live AI{model ? ` · ${model}` : ''}
      </span>
    )
  }
  return (
    <span className="badge badge-offline" title="Local rule-based checks without a language model">
      <Icon name="offline" size={13} /> Offline · no model
    </span>
  )
}

export function OfflineNotice() {
  return (
    <div className="notice notice-offline" role="note">
      <Icon name="info" size={18} />
      <span>
        <b>Offline mode.</b> Local checks covered structure, references, placeholders, numerical limits and API consistency.
        AI semantic analysis was skipped, so coverage is partial and readiness may be undetermined.
      </span>
    </div>
  )
}
