import { publicDemo, publicModeNotice } from '../publicDemo'
import { demoSpecification } from './demoSpecification'
import { useRef, useState } from 'react'
import { ACCEPT_ATTRIBUTE } from '../api/client'
import { Icon } from '../components/Icons'
import { Dias } from '../mascot/Dias'
import type { MascotState } from '../mascot/states'
import type { SessionTicket } from '../api/types'
import { fileTypeLabel, formatBytes } from '../labels'
import type { AuditController } from '../state/useAudit'

interface SetupProps {
  audit: AuditController
  openProof: () => void
  openCopilot: () => void
  motion: boolean
  state: MascotState
  provider?: SessionTicket['live_provider']
}

export function SetupView({ audit, openProof, openCopilot, motion, state, provider }: SetupProps) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const ready = audit.documents.filter((d) => d.state === 'ready')
  const uploading = audit.documents.some((d) => d.state === 'uploading')
  const liveBlocked = audit.mode === 'live' && (!provider || !audit.consent)
  const duplicate = new Set(ready.map(d => d.meta?.document_id)).size !== ready.length
  const invalid = audit.documents.some(d => d.state === 'error')
  const canStart = ready.length > 0 && !uploading && !liveBlocked && !invalid && !duplicate
  const recipient = provider === 'Overpay' ? 'Overpay and its model provider' : provider ?? 'the configured AI provider'

  return (
    <div className="content">
      <section className="hero">
        <div className="intro">
          <span className="eyebrow"><Icon name="shield" size={16} /> Private requirements audit</span>
          <h1>Audit the spec.<span className="ai">Prove the version.</span></h1>
          <p className="lead">Find conflicting requirements with exact source quotes. Prove which files you reviewed without publishing them on Zcash.</p>
          <div className="proof-actions">
            <button className="btn btn-primary" disabled={audit.starting} onClick={() => input.current?.click()}>
              Start an audit <Icon name="arrow" size={17} />
            </button>
            <button className="btn btn-secondary" disabled={audit.starting} onClick={openProof}>
              <Icon name="shield" size={17} /> Verify a proof
            </button>
          </div>
          <div className="demo-link">
            <button className="linklike" disabled={audit.starting || uploading} aria-describedby="demo-description" onClick={() => void audit.start(demoSpecification())}>
              <Icon name="bolt" size={15} /> Run demo audit
            </button>
            <span id="demo-description">Synthetic data · Offline</span>
          </div>
        </div>
        <div className="spec-stage">
          <div className="guide" aria-hidden="true" />
          <button className="hero-spec" onClick={openCopilot} aria-label="Ask Dias Copilot">
            <Dias state={state} motion={motion} />
            <span className="ask-label"><Icon name="chat" size={16} /> Ask Dias</span>
          </button>
        </div>
      </section>
      <section className="card setup-panel" aria-labelledby="upload-title">
        <div className="setup-heading">
          <h2 id="upload-title">Audit workspace</h2>
          <span><Icon name="shield" size={16}/> Files go to this Zectify server. External AI requires consent.</span>
        </div>
        <div className="upload-card">
          <div
            className={`dropzone${over ? ' over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(true)
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setOver(false)
              if (e.dataTransfer.files.length) audit.addFiles(e.dataTransfer.files)
            }}
            data-testid="dropzone"
          >
            <div className="cloud"><Icon name="upload" size={24} /></div>
            <strong>Drop specifications here or <button type="button" className="linklike" onClick={() => input.current?.click()}>browse files</button></strong>
            <p className="muted small">PDF, Markdown or TXT · Up to 4 files · 5 MB each</p>
            <input
              ref={input}
              type="file"
              multiple
              hidden
              accept={ACCEPT_ATTRIBUTE}
              aria-label="Choose specification files"
              onChange={(e) => {
                if (e.target.files?.length) {
                  audit.addFiles(e.target.files)
                  e.target.closest('section')?.scrollIntoView({ block: 'nearest' })
                }
                e.target.value = ''
              }}
            />
          </div>

          <div>
            {audit.documents.length > 0 ? (
              <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 16px' }} aria-label="Uploaded documents">
                {audit.documents.map((d) => (
                  <li key={d.localId} className="file-row" data-state={d.state}>
                    <span className="ficon">{fileTypeLabel(d.file.name)}</span>
                    <span className="grow">
                      <span className="name">{d.file.name}</span>
                      <span className="small muted">
                        {formatBytes(d.file.size)} ·{' '}
                        {d.state === 'uploading' && 'uploading…'}
                        {d.state === 'ready' && (
                          <span className="text-ok">
                            uploaded{d.meta?.page_count ? `, ${d.meta.page_count} pages` : ''}
                          </span>
                        )}
                        {d.state === 'error' && <span className="text-bad" role="alert">{d.error}</span>}
                      </span>
                      {d.meta?.warnings?.map((w) => (
                        <span key={w} className="small text-warn" style={{ display: 'block' }}>{w}</span>
                      ))}
                    </span>
                    {d.state === 'error' && (
                      <button type="button" className="icon-btn" onClick={() => audit.retryDocument(d.localId)} aria-label={`Retry upload ${d.file.name}`}>
                        <Icon name="retry" size={16} />
                      </button>
                    )}
                    <button type="button" className="icon-btn" onClick={() => audit.removeDocument(d.localId)} aria-label={`Remove ${d.file.name}`}>
                      <Icon name="x" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="small muted" style={{ marginBottom: 8, fontWeight: 600 }}>Audit mode</legend>
              <div className="mode-options">
                <label className="mode-option">
                  <input type="radio" name="mode" checked={audit.mode === 'offline'} onChange={() => { audit.setMode('offline'); audit.setConsent(false) }} />
                  <span>
                    <b>Offline</b>
                    <span className="small muted" style={{ display: 'block' }}>Local rules, no external AI</span>
                  </span>
                </label>
                <label className="mode-option">
                  <input type="radio" name="mode" disabled={publicDemo} checked={audit.mode === 'live'} onChange={() => audit.setMode('live')} />
                  <span>
                    <b>{provider ?? 'Live AI'}</b>
                    <span className="small muted" style={{ display: 'block' }}>{publicDemo ? publicModeNotice : provider === null ? 'Disabled on this server' : provider ? 'Paid semantic review' : 'DeepSeek or Overpay'}</span>
                  </span>
                </label>
              </div>
              {audit.mode === 'live' && (
                <label className="consent">
                  <input type="checkbox" checked={audit.consent} onChange={(e) => audit.setConsent(e.target.checked)} />
                  <span>
                    I agree to send document text and filenames to {recipient} for analysis. One audit can make several paid requests.
                  </span>
                </label>
              )}
            </fieldset>

            {audit.error && (
              <div className="notice notice-error" role="alert" style={{ marginTop: 12 }}>
                {audit.error}
              </div>
            )}

            <button type="button" className="btn btn-primary" style={{ width: '100%', marginTop: 16, padding: '12px 16px' }} disabled={!canStart || audit.starting} aria-describedby={canStart ? undefined : 'start-help'} onClick={() => void audit.start()}>
              {audit.starting ? 'Starting audit…' : 'Start audit'} <Icon name="arrow" size={16} />
            </button>
            {!canStart && (
              <p className="helper" id="start-help">
                {uploading
                  ? 'Wait for uploads to finish.'
                  : duplicate ? 'Remove identical copies. Audit each document once.'
                  : invalid ? 'Remove failed uploads or retry them before starting.'
                  : liveBlocked && ready.length > 0
                    ? provider ? 'Consent is required for live analysis.' : 'Live analysis is unavailable. Select Offline.'
                    : 'Add at least one PDF, Markdown or TXT file.'}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
