import { UPLOAD_LIMIT_BYTES } from '../api/client'

export interface Opening {
  version: 1
  network: 'testnet'
  nonce: string
  commitment: string
  operation?: string | null
  txid?: string | null
}

const hex = (data: Uint8Array) => Array.from(data, b => b.toString(16).padStart(2, '0')).join('')
const hash = async (data: ArrayBuffer) => new Uint8Array(await crypto.subtle.digest('SHA-256', data))
const text = (s: string) => new TextEncoder().encode(s)
const digest = (s: unknown) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)
const number = (n: number) => {
  const bytes = new Uint8Array(4)
  new DataView(bytes.buffer).setUint32(0, n)
  return bytes
}

export async function readOpening(file: File): Promise<Opening> {
  if (file.size > 4096) throw Error('Receipt file is too large.')
  const data = JSON.parse(await file.text())
  if (data?.version !== 1 || data.network !== 'testnet' || !digest(data.nonce) || !digest(data.commitment)
    || (data.txid != null && !digest(data.txid))
    || (data.operation != null && (typeof data.operation !== 'string' || !/^opid-[a-f0-9-]{36}$/.test(data.operation)))
    || Object.keys(data).some(k => !['version','network','nonce','commitment','txid','operation'].includes(k))) {
    throw Error('Choose a Zectify v1 testnet opening.json or receipt.json file.')
  }
  return data
}

class SourceMismatch extends Error {}
class ReportMismatch extends Error {}

// Wire format shared with specguard.proof.bundle_commitment. Hash the original report bytes.
export async function checkBundle(files: File[], report: File, saved?: Opening, passed?: (label: string) => void): Promise<Opening> {
  if (!crypto.subtle) throw Error('Use localhost or HTTPS to verify files.')
  if (report.size > 64 * 1024 * 1024) throw Error('Report exceeds 64 MB.')
  const raw = await report.arrayBuffer()
  const audit = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw))
  if (!Array.isArray(audit?.documents) || !['offline','live'].includes(audit.mode) || typeof audit.agent_version !== 'string')
    throw Error('Choose a Zectify JSON report.')
  if (!files.length || files.length !== audit.documents.length) throw Error('Select all sources in audit order.')
  passed?.('Report header and source count')
  const nonce = saved ? Uint8Array.from(saved.nonce.match(/../g)!, s => parseInt(s, 16)) : crypto.getRandomValues(new Uint8Array(32))
  const fields = [text('SpecGuard Proof commitment v1'), text('testnet'), nonce, text(audit.mode), text(audit.agent_version), number(files.length)]
  for (const [i, file] of files.entries()) {
    if (file.size > UPLOAD_LIMIT_BYTES) throw Error('Source file exceeds 5 MB.')
    const bytes = await hash(await file.arrayBuffer())
    if (hex(bytes) !== audit.documents[i]?.sha256) throw new SourceMismatch('Source file #' + (i+1) + ' has changed or is out of order.')
    passed?.('Source ' + (i+1) + ' SHA-256')
    fields.push(bytes)
  }
  fields.push(await hash(raw))
  const framed = new Uint8Array(fields.reduce((n, v) => n + 4 + v.length, 0))
  let offset = 0
  for (const field of fields) {
    framed.set(number(field.length), offset)
    framed.set(field, offset + 4)
    offset += 4 + field.length
  }
  const commitment = hex(await hash(framed.buffer))
  if (saved && commitment !== saved.commitment) throw new ReportMismatch('Report or receipt data has changed. The commitment does not match.')
  passed?.(saved ? 'Report and commitment match' : 'Report bound to commitment')
  return saved ?? {version: 1, network: 'testnet', nonce: hex(nonce), commitment}
}

// Only the browser's own pretty-printed export is used here. A JSON tab preserves its meaning.
export async function testCopies(files: File[], report: File, proof: Opening) {
  await checkBundle(files, report, proof)
  const source = new Uint8Array(await files[0].arrayBuffer())
  const json = new Uint8Array(await report.arrayBuffer())
  const space = json.indexOf(32)
  if (!source.length || space < 0 || space > 3) throw Error('Use the original browser export.')
  source[0] ^= 1
  json[space] = 9
  const modified = [new File([source], files[0].name), ...files.slice(1)]
  const badReport = new File([json], report.name)
  const rejected = async (attempt: Promise<Opening>, expected: typeof Error | typeof SourceMismatch) => {
    try { await attempt } catch (err) {
      if (err instanceof expected) return
      throw err
    }
    throw Error('Verification error. A modified copy was accepted.')
  }
  await rejected(checkBundle(modified, report, proof), SourceMismatch)
  await rejected(checkBundle(files, badReport, proof), ReportMismatch)
}
