import { useMemo, useRef, useState } from 'react'
import type { MascotState } from '../mascot/states'
import { ApiError, type SpecGuardClient } from '../api/client'
import type { AuditResult } from '../api/types'
import type { LocalDocument } from '../state/useAudit'
import { Icon } from '../components/Icons'
import { checkBundle, readOpening, testCopies, type Opening } from './proof'
import { download, jsonFile } from './downloads'
import './proof.css'

interface Props {
  client: SpecGuardClient
  result: AuditResult | null
  documents: LocalDocument[]
  back: () => void
  signal?: (state: MascotState) => void
}

type Bundle = { proof: Opening; report: File; files: File[] }
const labels = ['Source files', 'JSON report', 'Opening or receipt']
const messages = {
  ready: 'Verify a bundle', local: 'Verified locally', pending: 'Awaiting confirmation',
  unavailable: 'Wallet verification unavailable', rejected: 'Memo verification failed',
  confirmed: 'Confirmed on Zcash testnet', failed: 'Verification failed',
}

export function ProofView({ client, result, documents, back, signal }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [mode, setMode] = useState<'create' | 'verify' | 'local'>(result ? 'create' : 'verify')
  const review = mode !== 'create'
  const localReview = mode === 'local'
  const [created, setCreated] = useState<Bundle>()
  const [checked, setChecked] = useState<Bundle>()
  const [inputs, setInputs] = useState<File[][]>([[], [], []])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [walletError, setWalletError] = useState<'unavailable' | 'rejected'>()
  const [checks, setChecks] = useState<string[]>([])
  const [chain, setChain] = useState('')
  const [copied, setCopied] = useState(false)
  const [tested, setTested] = useState(false)
  const exported = useMemo(() => result && jsonFile(result, 'audit.json'), [result])
  const bundle = review ? checked : created
  const proof = bundle?.proof
  const state = walletError ? walletError : error && !proof ? 'failed' : chain ? 'confirmed' : proof?.operation || proof?.txid ? 'pending' : proof ? 'local' : 'ready'
  const sources = result?.documents.map(d => documents.find(f => f.meta?.document_id === d.document_id)?.file).filter((f): f is File => !!f) ?? []

  function reset() {
    signal?.('idle')
    setChecks([])
    setWalletError(undefined)
    setTested(false)
    setChecked(undefined)
    setError('')
    setChain('')
    setCopied(false)
  }

  function switchMode(next: typeof mode) {
    reset()
    setInputs([[], [], []])
    setMode(next)
  }

  function reviewHere() {
    if (!created) return
    reset()
    // Use the same serialized opening and byte checks as the manual file picker.
    setInputs([created.files, [created.report], [jsonFile(created.proof, 'opening.json')]])
    setMode('local')
    requestAnimationFrame(() => heading.current?.focus())
  }

  async function testChanges() {
    if (!bundle) return
    setBusy(true)
    setError('')
    setTested(false)
    try {
      await testCopies(bundle.files, bundle.report, bundle.proof)
      setTested(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not verify the copies.')
    } finally { setBusy(false) }
  }

  async function run() {
    reset()
    signal?.('verify')
    setBusy(true)
    try {
      const files = review ? inputs[0] : sources
      const report = review ? inputs[1][0] : exported!
      const saved = review ? await readOpening(inputs[2][0]) : created?.proof
      if (saved) setChecks(['Testnet opening format'])
      const opening = await checkBundle(files, report, saved, label => setChecks(prev => [...prev, label]))
      signal?.(opening.operation || opening.txid ? 'proof_pending' : review ? 'proof_local' : 'proof_created')
      if (review) setChecked({proof: opening, report, files})
      else setCreated({proof: opening, report, files})
    } catch (e) {
      signal?.('proof_rejected')
      if (!review) setCreated(undefined)
      setError(e instanceof SyntaxError ? 'Invalid JSON. Check the selected files.' : e instanceof Error ? e.message : 'Could not read the files.')
    } finally { setBusy(false) }
  }

  async function confirm() {
    setChain('')
    setWalletError(undefined)
    if (!proof?.txid || !['127.0.0.1','localhost','[::1]'].includes(location.hostname)) {
      setWalletError('unavailable')
      signal?.('error')
      setError('Open the app on the local reviewer server.')
      return
    }
    setBusy(true)
    signal?.('verify')
    setError('')
    try {
      const status = await client.confirmProof(proof.txid, proof.commitment)
      if (Number.isSafeInteger(status.confirmations) && status.confirmations > 0 && status.pool && ['orchard','sapling','ironwood'].includes(status.pool)) {
        setChain('Independent incoming memo matched · ' + status.pool + ' · confirmations ' + status.confirmations)
        signal?.('proof_confirmed')
      } else if (status.confirmations === 0 && status.pool === null) {
        setError('The wallet has not yet confirmed the transaction. Try again later.')
        signal?.('proof_pending')
      } else {
        setWalletError('unavailable')
        setError('Invalid wallet verification response.')
        signal?.('error')
      }
    } catch (e) {
      const rejected = e instanceof ApiError && e.status === 409
      setWalletError(rejected ? 'rejected' : 'unavailable')
      signal?.(rejected ? 'proof_rejected' : 'error')
      setError(e instanceof ApiError ? e.detail : 'Wallet unavailable.')
    }
    finally { setBusy(false) }
  }

  const hint = walletError ? 'Local bytes match. The incoming memo has not been verified.' : chain || (proof?.txid ? 'The files match. Check the incoming memo in your own wallet.'
    : proof?.operation ? 'The operation is pending. Ask the sender for an updated receipt with a transaction ID.'
    : proof ? 'The source files and report match this commitment. Network confirmation is still unverified.'
    : localReview ? 'Verify the files from this audit in your browser. No wallet or transaction is involved.'
    : review ? 'Choose the files you received. Your browser checks them locally.' : 'Bind the exact bytes of your specification and JSON report in one commitment.')
  return <div className="content proof-page" data-status={state}>
    <div className="pf-row">
      <h1>Document proof</h1>
      <span className="pf-network"><i /> Zcash Testnet</span>
      {result ? <div className="pf-switch">{['Create', 'Verify'].map((name,i) =>
        <button key={name} disabled={busy} aria-pressed={review === !!i} onClick={() => {
          if (review !== !!i) switchMode(i ? 'verify' : 'create')
        }}>{name}</button>)}</div> :
        <button className="btn btn-secondary btn-sm" onClick={back}><Icon name="back" /> Back to audit</button>}
    </div>
    <section className="card pf-hero" aria-live="polite">
      <div className="pf-emblem"><Icon name={state === 'failed' || state === 'rejected' ? 'alert' : 'shield'} size={56} /></div>
      <div className="pf-caption">{localReview ? 'Same-device review · Offline' : 'Document integrity'}</div>
      <h2 ref={heading} tabIndex={-1}>{messages[state]}</h2>
      <p>{state === 'failed' ? error : hint}</p>
      {!!checks.length && <ul className="pf-checks" aria-label="Passed checks">
        {checks.map(label => <li key={label}><Icon name="check" size={15} /> {label}</li>)}
      </ul>}
      {proof && <div className="pf-hash"><b>SHA-256</b><code>{proof.commitment}</code>
        <button className="icon-btn" aria-label="Copy commitment" onClick={async () => {
          try { await navigator.clipboard.writeText(proof.commitment); setCopied(true) }
          catch { setError('Select and copy the commitment manually.') }
        }}><Icon name={copied ? 'check' : 'copy'} /></button></div>}
    </section>
    {bundle && mode !== 'verify' && <section className="card pf-test" aria-live="polite">
      <div><h3>Tamper test</h3>
        <p className="small muted">Change one byte in each copy. The originals stay intact.</p>
      </div>
      {tested && <div className="pf-outcomes">
        <span><Icon name="check" size={16}/> Original matched</span>
        <span><Icon name="x" size={16}/> Source rejected</span>
        <span><Icon name="x" size={16}/> Report rejected</span>
      </div>}
      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={testChanges}>
        <Icon name="bolt" size={16} />{tested ? 'Run again' : 'Change one byte'}
      </button>
    </section>}
    <div className="pf-columns">
      <section className="card pf-panel">
        <h2><Icon name="layers" />{review ? 'Received files' : 'Audit files'}</h2>
        {localReview ? <>
          <p>These files come from this session. The opening stays private. This check cannot confirm a Zcash transaction.</p>
          {inputs.flat().map((file, i) => <div className="pf-file" key={i}>
            <Icon name="doc" size={22} />
            <div><strong>{file.name}</strong><small>{file.size.toLocaleString('en-US')} bytes</small></div>
          </div>)}
          <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => switchMode('verify')}>
            Choose other files
          </button>
        </> : review ? <>
          <p>Select the sources in audit order, then the report and either opening.json or receipt.json.</p>
          {labels.map((label,i) => <label key={label} className="pf-input">{label}
            <input type="file" disabled={busy} multiple={i === 0} accept={i ? '.json' : '.pdf,.md,.markdown,.txt'} onChange={e => {
              reset()
              setInputs(inputs.map((v,j) => i === j ? Array.from(e.target.files ?? []) : v))
            }} />
          </label>)}
          {inputs[0].length > 1 && <ol className="pf-order">
            {inputs[0].map((file,i) => <li key={i}>
              <span>{i+1}. {file.name}</span>
              {i > 0 && <button className="btn btn-secondary btn-sm" disabled={busy} aria-label={'Move source ' + (i+1) + ' up'} onClick={() => {
                const reordered = [...inputs[0]]
                reordered.splice(i-1, 0, ...reordered.splice(i, 1))
                reset()
                setInputs([reordered, inputs[1], inputs[2]])
              }}>Move up</button>}
            </li>)}
          </ol>}
        </> : <>
          <p>Download each file below. Keep the opening private. Even a single space in the JSON changes the commitment.</p>
          {[...sources, exported!].map((file,i) =>
            <div className="pf-file" key={i}>
              <Icon name={i === sources.length ? 'report' : 'doc'} size={22} />
              <div><strong>{file.name}</strong><small>{i === sources.length ? 'Report' : 'Source document'} · {file.size.toLocaleString('en-US')} bytes</small></div>
              <button className="icon-btn" aria-label={'Download ' + file.name} onClick={() => download(file)}><Icon name="download" /></button>
            </div>)}
          {created && <div className="pf-file"><Icon name="shield" size={22} /><div><strong>opening.json</strong><small>Private opening file</small></div>
            <button className="icon-btn" aria-label="Download opening.json" onClick={() => download(jsonFile(created.proof, 'opening.json'))}><Icon name="download"/></button>
          </div>}
        </>}
        <button className="btn btn-primary" onClick={run} disabled={busy || (review && inputs.some(v => !v.length))}>
          <Icon name={proof ? 'retry' : 'shield'} />{busy ? 'Checking…' : proof ? 'Check again' : review ? 'Verify files' : 'Create commitment'}
        </button>
        {created && !review && <button className="btn btn-secondary" disabled={busy} onClick={reviewHere}>
          <Icon name="shield" /> Review on this device
        </button>}
      </section>
      <section className="card pf-panel">
        <h2><Icon name="link" />Zcash verification</h2>
        <ol className="pf-steps">
          <li className={proof ? 'done' : 'current'}><strong>Local integrity</strong><p>{proof ? 'The bytes match the commitment.' : 'Check the source documents and JSON report.'}</p></li>
          <li className={proof?.txid && chain ? 'done' : proof ? 'current' : ''}><strong>Testnet registration</strong>
            <p>{proof?.txid ? 'Receipt TXID' : review ? 'The sender provides a receipt with the TXID.' : 'Save the bundle and send its encrypted memo using the sender wallet CLI.'}</p>
            {proof?.txid && <code>{proof.txid}</code>}
            {!review && <details><summary>Registration commands</summary>
              <p>Only after explicit sender approval, use separate testnet wallets. Registration pays a testnet fee. Run once in Bash from the bundle directory.</p>
              <code>python -m specguard.proof register {sources.map((_,i) => '--input "$SOURCE_' + (i+1) + '"').join(' ')} --report audit.json --opening opening.json --receipt receipt.json --sender "$SENDER_UA" --recipient "$REVIEWER_UA"</code>
              <code>python -m specguard.proof status --receipt receipt.json</code>
              <p>Set SOURCE_1 and subsequent variables to the source paths in order. Share the updated receipt.json with the reviewer.</p>
            </details>}
          </li>
          <li className={chain ? 'done' : proof?.txid ? 'current' : ''}><strong>Independent verification</strong>
            <p>A separate reviewer wallet must match the incoming shielded memo and see at least one current confirmation. A TXID alone cannot establish this.</p>
            {proof?.txid && <button disabled={busy} className="btn btn-secondary btn-sm" onClick={confirm}>Verify with zecd</button>}
          </li>
        </ol>
        {error && proof && <p role="alert">{error}</p>}
        <div className="pf-note"><Icon name="shield" size={19} /><div>Sources, report and private opening stay off-chain. A match establishes integrity only. Authorship, accuracy and ownership remain unproven.
          {proof ? <details><summary>Memo payload · 83 bytes</summary>
            <code>specguard-proof/v1:{proof.commitment}</code></details> : ' Only the format version and commitment go into the encrypted memo.'}
        </div></div>
      </section>
    </div>
  </div>
}
