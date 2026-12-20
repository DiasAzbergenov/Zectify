import { EvidenceList } from '../components/Evidence'
import { Icon } from '../components/Icons'
import { ASSESSMENT_LABELS, CRITERION_STATUS_LABELS, SEVERITY_LABELS, criterionLabel } from '../labels'
import { displaySummary, findingsById, requirementLabel, type WorkspaceProps } from './shared'

export function RequirementsView(props: WorkspaceProps & { selectedId?: string }) {
  const { result, filenames, openSource, askSpec, navigate, selectedId } = props
  const assessments = Object.fromEntries(result.assessments.map((a) => [a.requirement_id, a]))
  const findings = findingsById(result)
  const selected = result.requirements.find((r) => r.requirement_id === selectedId)

  return (
    <div className="content">
      <h1>Requirements <span className="muted" style={{ fontWeight: 600 }}>({result.requirements.length})</span></h1>
      <div className="split">
        <div className="card" style={{ padding: 8 }}>
          {result.requirements.length === 0 && <p className="empty">No requirements extracted.</p>}
          <div className="list" role="list" aria-label="Requirements list">
            {result.requirements.map((r) => {
              const a = assessments[r.requirement_id]
              const n = a?.finding_ids?.length ?? 0
              return (
                <button
                  key={r.requirement_id}
                  type="button"
                  className="list-row"
                  aria-current={r.requirement_id === selectedId}
                  onClick={() => navigate('requirements', r.requirement_id)}
                >
                  <span className="mono" style={{ color: 'var(--primary)', flex: 'none', minWidth: 64 }}>{requirementLabel(r)}</span>
                  <span className="grow">
                    <span className="title" style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{displaySummary(r)}</span>
                    <span className="sub">{r.section ?? r.kind}</span>
                  </span>
                  {n > 0 && <span className="badge badge-major">{n}</span>}
                </button>
              )
            })}
          </div>
        </div>

        <div className="card">
          {!selected ? (
            <p className="empty">Select a requirement to see its evidence and assessment.</p>
          ) : (
            <>
              <div className="detail-head">
                <h2><span className="id-pill" style={{ fontSize: 15, padding: '3px 10px' }}>{requirementLabel(selected)}</span></h2>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => askSpec({ requirement: selected })}>
                  <Icon name="chat" size={15} /> Ask Dias
                </button>
              </div>
              <div className="detail-meta">
                <span>{selected.kind}</span>
                {selected.section && <span>§ {selected.section}</span>}
                {assessments[selected.requirement_id] && (
                  <span className="badge badge-neutral">{ASSESSMENT_LABELS[assessments[selected.requirement_id].status]}</span>
                )}
                <span className="mono">{selected.requirement_id}</span>
              </div>
              <p style={{ fontSize: 15 }}>{displaySummary(selected)}</p>
              {selected.uncertainty && <p className="small muted" style={{ marginTop: 6 }}>{selected.uncertainty}</p>}

              <div className="section">
                <h4>Source document</h4>
                <EvidenceList items={selected.evidence} filenames={filenames} onOpen={openSource} />
              </div>

              {!!assessments[selected.requirement_id]?.criteria?.length && (
                <div className="section">
                  <h4>Assessment by criterion</h4>
                  <table className="table">
                    <tbody>
                      {assessments[selected.requirement_id].criteria!.map((c) => (
                        <tr key={c.criterion}>
                          <td style={{ width: 150, fontWeight: 600 }}>{criterionLabel(c.criterion)}</td>
                          <td style={{ width: 150 }}>{CRITERION_STATUS_LABELS[c.status] ?? c.status}</td>
                          <td className="muted">{c.explanation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="section">
                <h4>Related findings</h4>
                {(assessments[selected.requirement_id]?.finding_ids ?? []).length === 0 ? (
                  <p className="muted small">No findings.</p>
                ) : (
                  <div className="list">
                    {assessments[selected.requirement_id].finding_ids!.map((id) => findings[id]).filter(Boolean).map((f) => (
                      <button key={f.finding_id} type="button" className="list-row" onClick={() => navigate('findings', f.finding_id)}>
                        <span className="grow"><span className="title">{f.title}</span></span>
                        <span className={`badge badge-${f.severity}`}>{SEVERITY_LABELS[f.severity]}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!!selected.relationships?.length && (
                <div className="section">
                  <h4>Dependencies</h4>
                  <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
                    {selected.relationships.map((r) => <li key={r}>{r}</li>)}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
