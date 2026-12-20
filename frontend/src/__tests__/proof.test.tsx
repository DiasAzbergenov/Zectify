import { fireEvent, render, screen } from '@testing-library/react'
import { webcrypto } from 'node:crypto'
import { ApiError, SpecGuardClient } from '../api/client'
import { checkBundle, testCopies } from '../views/proof'
import { File as NodeFile } from 'node:buffer'
import { ProofView } from '../views/ProofView'

const file = (body: string) => ({
  size: body.length,
  text: async () => body,
  arrayBuffer: async () => new TextEncoder().encode(body).buffer,
}) as File
const doc = file('abc')
const report = JSON.stringify({
  documents: [{ sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }],
  mode: 'offline', agent_version: '1',
})

beforeEach(() => { vi.stubGlobal('crypto', webcrypto) })
afterEach(() => { vi.unstubAllGlobals() })

it('runs independent byte controls without modifying the originals or accepting unrelated errors', async () => {
  vi.stubGlobal('File', NodeFile)
  const pretty = file(JSON.stringify(JSON.parse(report), null, 2))
  const opening = await checkBundle([doc], pretty)
  await testCopies([doc], pretty, opening)
  await expect(checkBundle([doc], pretty, opening)).resolves.toEqual(opening)
  await expect(testCopies([file('abd')], pretty, opening)).rejects.toThrow(/Source/)
})

it('binds both source and unmodified JSON bytes', async () => {
  const opening = await checkBundle([doc], file(report))
  await expect(checkBundle([file('abd')], file(report), opening)).rejects.toThrow(/Source/)
  await expect(checkBundle([doc], file(report + ' '), opening)).rejects.toThrow(/Report/)
})

it('keeps receipt pending until simulated reviewer confirmation and clears it on file change', async () => {
  const opening = await checkBundle([doc], file(report))
  const txid = 'a'.repeat(64)
  const client = new SpecGuardClient()
  const confirm = vi.spyOn(client, 'confirmProof').mockResolvedValueOnce({ confirmations: 0, pool: null })
    .mockResolvedValueOnce({ confirmations: 2, pool: 'ironwood' })
  const { container } = render(<ProofView result={null} client={client} documents={[]} back={() => {}} />)
  const inputs = container.querySelectorAll('input')
  const pick = (i: number, f: File) => fireEvent.change(inputs[i], { target: { files: [f] } })
  pick(0, doc)
  pick(1, file(report))
  pick(2, file(JSON.stringify({ ...opening, txid })))
  fireEvent.click(screen.getByText('Verify files'))
  await screen.findByText('Awaiting confirmation')
  expect(confirm).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Verify with zecd'))
  await screen.findByText(/The wallet has not yet/)
  expect(confirm).toHaveBeenCalledWith(txid, opening.commitment)
  fireEvent.click(screen.getByText('Verify with zecd'))
  await screen.findByText('Confirmed on Zcash testnet')
  pick(0, file('abd'))
  expect(screen.queryByText('Confirmed on Zcash testnet')).toBeNull()
  fireEvent.click(screen.getByText('Verify files'))
  await screen.findByText('Verification failed')
  expect(confirm).toHaveBeenCalledTimes(2)
})

it('separates simulated wallet rejection, unavailability and cleared confirmation from local integrity', async () => {
  const client = new SpecGuardClient()
  const opening = await checkBundle([doc], file(report))
  vi.spyOn(client, 'confirmProof')
    .mockResolvedValueOnce({ confirmations: 1, pool: 'orchard' })
    .mockRejectedValueOnce(new ApiError(503, 'Offline'))
    .mockRejectedValueOnce(new ApiError(409, 'Invalid memo'))
    .mockResolvedValueOnce({ confirmations: 2, pool: 'transparent' })
  render(<ProofView result={null} client={client} documents={[]} back={() => {}} />)
  const select = (name: string, f: File) => fireEvent.change(screen.getByLabelText(name), { target: { files: [f] } })
  select('Source files', doc)
  select('JSON report', file(report))
  select('Opening or receipt', file(JSON.stringify({ ...opening, txid: '1'.repeat(64) })))
  fireEvent.click(screen.getByText('Verify files'))
  const check = await screen.findByText('Verify with zecd')
  fireEvent.click(check)
  await screen.findByText('Confirmed on Zcash testnet')
  for (const label of ['Wallet verification unavailable', 'Memo verification failed', 'Wallet verification unavailable']) {
    fireEvent.click(check)
    await screen.findByText(label)
    expect(screen.queryByText('Confirmed on Zcash testnet')).toBeNull()
    expect(screen.getByText('Report and commitment match')).toBeVisible()
  }
})
