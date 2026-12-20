import { useEffect, useState } from 'react'
import { ApiError, type SpecGuardClient } from '../api/client'
import { Icon } from '../components/Icons'
import { Markdown } from '../components/Markdown'
import { ModeBadge } from '../components/ModeBadge'
import { SEVERITY_LABELS, SEVERITY_ORDER } from '../labels'
import { download as saveFile, jsonFile } from './downloads'
import { Verdict } from './OverviewView'
import type { WorkspaceProps } from './shared'

export function ReportView(props: WorkspaceProps & { client: SpecGuardClient }) {
  const { result, client } = props
  const [markdown, setMarkdown] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    client
      .report(result.audit_id)
      .then((md) => alive && setMarkdown(md))
      .catch((e) => alive && setError(e instanceof ApiError ? e.detail : 'Could not load report.'))
    return () => {
      alive = false
    }
  }, [client, result.audit_id])

  const download = () => {
    if (!markdown) return
    saveFile(new File([markdown], 'zectify-report-' + result.audit_id.slice(0, 8) + '.md', { type: 'text/markdown;charset=utf-8' }))
  }

  const counts = result.readiness.confirmed_by_severity ?? {}

  return (
    <div className="content">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h1 style={{ flex: 1 }}>Audit report</h1>
        <ModeBadge mode={result.mode} model={result.mode === 'live' ? result.model : undefined} />
        <button type="button" className="btn btn-secondary" onClick={() => props.navigate('proof')}>
          <Icon name="shield" size={16} /> Document proof
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => saveFile(jsonFile(result, 'audit.json'))}>
          <Icon name="download" size={16} /> Download JSON
        </button>
        <button type="button" className="btn btn-secondary" onClick={download} disabled={!markdown}>
          <Icon name="download" size={16} /> Download Markdown
        </button>
      </div>
      <Verdict result={result} />

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Confirmed findings</h3>
          <table className="table">
            <tbody>
              {SEVERITY_ORDER.map((s) => (
                <tr key={s}>
                  <td><span className={`badge badge-${s}`}>{SEVERITY_LABELS[s]}</span></td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{counts[s] ?? 0}</td>
                </tr>
              ))}
              <tr>
                <td>Need clarification</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{result.readiness.clarification_count}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Run details</h3>
          <table className="table">
            <tbody>
              <tr><td>Audit</td><td className="mono">{result.audit_id}</td></tr>
              <tr><td>Created</td><td>{new Date(result.created_at).toLocaleString('en-US')}</td></tr>
              <tr><td>Agent version</td><td className="mono">{result.agent_version}</td></tr>
              <tr><td>Model</td><td>{result.model}</td></tr>
              <tr><td>Documents</td><td>{result.documents.map((d) => d.filename).join(', ')}</td></tr>
              <tr><td>Rejected candidates</td><td>{result.rejected_candidates.length}</td></tr>
            </tbody>
          </table>
          {!!result.usage?.length && (
            <>
              <h4 className="small muted" style={{ margin: '12px 0 4px' }}>Model usage</h4>
              <pre className="small mono" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{JSON.stringify(result.usage, null, 1)}</pre>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 6 }}>Report</h3>
        {error && <div className="notice notice-error">{error}</div>}
        {!markdown && !error && (
          <div className="skeleton" role="status" aria-label="Loading report" style={{ marginTop: 10 }}>
            <i /><i /><i /><i /><i /><i /><i /><i />
          </div>
        )}
        {markdown && <Markdown source={markdown} />}
      </div>
    </div>
  )
}
