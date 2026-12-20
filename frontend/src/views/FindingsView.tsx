import { useId, useState } from 'react'
import type { Severity } from '../api/types'
import { EvidenceList } from '../components/Evidence'
import { Icon } from '../components/Icons'
import { Dias } from '../mascot/Dias'
import { FINDING_STATUS_LABELS, SEVERITY_LABELS, SEVERITY_ORDER, criterionLabel, isContradiction, shortId } from '../labels'
import { SEVERITY_COLOR, bySeverity, displaySummary, requirementLabel, requirementsById, type WorkspaceProps } from './shared'

type Tab = 'analysis' | 'impact' | 'recommendation' | 'source'
const TABS: [Tab, string][] = [
  ['analysis', 'Analysis'],
  ['impact', 'Impact'],
  ['recommendation', 'Recommendation'],
  ['source', 'Source'],
]

export function FindingsView(props: WorkspaceProps & { selectedId?: string; contradictionsOnly?: boolean }) {
  const { result, filenames, openSource, askSpec, requestRevision, navigate, selectedId, contradictionsOnly } = props
  const [filter, setFilter] = useState<Severity | 'all'>('all')
  const [tab, setTab] = useState<Tab>('analysis')
  const tabsId = useId()
  // WAI-ARIA tabs: arrows / Home / End move between tabs with roving focus.
  const onTabKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex(([id]) => id === tab)
    const next =
      e.key === 'ArrowRight' ? (i + 1) % TABS.length
      : e.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? TABS.length - 1
      : -1
    if (next < 0) return
    e.preventDefault()
    setTab(TABS[next][0])
    document.getElementById(`${tabsId}-tab-${TABS[next][0]}`)?.focus()
  }
  const reqs = requirementsById(result)
  const view = contradictionsOnly ? 'contradictions' : 'findings'
  const pool = result.findings.filter((f) => (contradictionsOnly ? isContradiction(f) : true)).sort(bySeverity)
  const list = pool.filter((f) => filter === 'all' || f.severity === filter)
  const selected = pool.find((f) => f.finding_id === selectedId)
  const pairReqs = selected ? (selected.requirement_ids ?? []).map((id) => reqs[id]).filter(Boolean) : []

  return (
    <div className="content">
      <h1>
        {contradictionsOnly ? 'Conflicts' : 'Findings'} <span className="muted" style={{ fontWeight: 600 }}>({pool.length})</span>
      </h1>
      <div className="split">
        <div className="card" style={{ padding: 10 }}>
          <div className="filters" role="group" aria-label="Filter by severity">
            <button type="button" className="chip-filter" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
            {SEVERITY_ORDER.filter((s) => pool.some((f) => f.severity === s)).map((s) => (
              <button key={s} type="button" className="chip-filter" aria-pressed={filter === s} onClick={() => setFilter(s)}>
                {SEVERITY_LABELS[s]}
              </button>
            ))}
          </div>
          {list.length === 0 && (
            <div className="empty">
              {contradictionsOnly
                ? result.mode === 'offline'
                  ? 'No conflicts detected by local rules. Semantic analysis was skipped.'
                  : 'No conflicts found.'
                : 'No findings.'}
            </div>
          )}
          <div className="list">
            {list.map((f) => (
              <button
                key={f.finding_id}
                type="button"
                className="list-row"
                aria-current={f.finding_id === selectedId}
                onClick={() => {
                  setTab('analysis')
                  navigate(view, f.finding_id)
                }}
              >
                <Icon name={isContradiction(f) ? 'swap' : 'alert'} size={18} style={{ flex: 'none', color: SEVERITY_COLOR[f.severity] }} />
                <span className="grow">
                  <span className="title">{f.title}</span>
                  <span className="sub">
                    {(f.requirement_ids ?? []).map((id) => (reqs[id] ? requirementLabel(reqs[id]) : id)).join(' ↔ ') || criterionLabel(f.criterion)}
                  </span>
                </span>
                <span className={`badge badge-${f.severity}`}>{SEVERITY_LABELS[f.severity]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card" data-testid="finding-detail">
          {!selected ? (
            <p className="empty">Select a finding to see evidence and recommendations.</p>
          ) : (
            <>
              <div className="detail-kicker">
                <span className="mono" title={selected.finding_id}>{shortId(selected.finding_id).toUpperCase()}</span>
                <span className={`badge badge-${selected.severity}`}>
                  <Icon name="alert" size={13} /> {SEVERITY_LABELS[selected.severity]}
                </span>
              </div>
              <h2 style={{ fontSize: 21 }}>{selected.title}</h2>
              <div className="detail-sub">
                {pairReqs.length > 0 && (
                  <>
                    <span className="mono">{pairReqs.map(requirementLabel).join(' ↔ ')}</span>
                    <span className="sep" aria-hidden="true" />
                  </>
                )}
                <span>{criterionLabel(selected.criterion)}</span>
                <span className="sep" aria-hidden="true" />
                <span>{selected.scope === 'global' ? 'Global review' : 'Individual requirement'}</span>
                <span className="badge badge-neutral">{FINDING_STATUS_LABELS[selected.status]}</span>
              </div>

              {pairReqs.length >= 2 && (
                <div className="compare-pair" style={{ marginBottom: 16 }}>
                  <button type="button" className="pair-card" onClick={() => navigate('requirements', pairReqs[0].requirement_id)}>
                    <span className="id-pill">{requirementLabel(pairReqs[0])}</span>
                    <p style={{ marginTop: 8 }}>{displaySummary(pairReqs[0])}</p>
                  </button>
                  <span className="swap" aria-hidden="true"><Icon name="swap" /></span>
                  <button type="button" className="pair-card" onClick={() => navigate('requirements', pairReqs[1].requirement_id)}>
                    <span className="id-pill">{requirementLabel(pairReqs[1])}</span>
                    <p style={{ marginTop: 8 }}>{displaySummary(pairReqs[1])}</p>
                  </button>
                </div>
              )}

              <div className="tabs" role="tablist" aria-label="Finding details">
                {TABS.map(([id, label]) => (
                  <button
                    key={id}
                    id={`${tabsId}-tab-${id}`}
                    type="button"
                    role="tab"
                    className="tab"
                    aria-selected={tab === id}
                    aria-controls={`${tabsId}-panel`}
                    tabIndex={tab === id ? 0 : -1}
                    onClick={() => setTab(id)}
                    onKeyDown={onTabKey}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div role="tabpanel" id={`${tabsId}-panel`} aria-labelledby={`${tabsId}-tab-${tab}`} tabIndex={0}>
                {tab === 'analysis' && (
                  <div className="insight">
                    <Dias compact state="idle" decorative />
                    <div className="bubble">
                      <strong>Audit interpretation</strong>
                      <p>{selected.explanation}</p>
                      {selected.conflict_scenario && <p style={{ marginTop: 8 }}><b>Conflict scenario ·</b> {selected.conflict_scenario}</p>}
                      {selected.uncertainty && <p className="small" style={{ marginTop: 8, opacity: 0.8 }}>Uncertainty · {selected.uncertainty}</p>}
                    </div>
                  </div>
                )}
                {tab === 'impact' && <p>{selected.impact}</p>}
                {tab === 'recommendation' && (
                  <>
                    <p>{selected.recommendation}</p>
                    {!selected.recommendation.endsWith('?') && <div className="section">
                      <h4>Clarification for the owner</h4>
                      <p>{isContradiction(selected) ? 'Which constraint takes precedence, and when does each limit apply?'
                        : selected.kind === 'unfilled_placeholder' ? 'What value and unit should replace the placeholder?'
                        : 'Which observable result should the acceptance test require?'}</p>
                    </div>}
                    {selected.review_explanation && <p className="small muted" style={{ marginTop: 8 }}>Independent review · {selected.review_explanation}</p>}
                  </>
                )}
                {tab === 'source' && (
                  <>
                    <EvidenceList items={selected.evidence} filenames={filenames} onOpen={openSource} />
                    {!!selected.counterevidence?.length && (
                      <div className="section">
                        <h4>Counterevidence</h4>
                        <EvidenceList items={selected.counterevidence} filenames={filenames} onOpen={openSource} />
                      </div>
                    )}
                  </>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => askSpec({ finding: selected })}>
                  <Icon name="chat" size={15} /> Ask Dias
                </button>
                {(selected.requirement_ids ?? []).map((rid) => (
                  <button key={rid} type="button" className="btn btn-ghost btn-sm" onClick={() => requestRevision(selected, rid)}>
                    <Icon name="pen" size={15} /> Draft revision {reqs[rid] ? requirementLabel(reqs[rid]) : ''}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
