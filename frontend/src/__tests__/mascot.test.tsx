import { act, render, renderHook } from '@testing-library/react'
import openapi from '../../../contracts/openapi.json'
import type { AuditEvent, EventStage } from '../api/types'
import { Dias } from '../mascot/Dias'
import { GAZE_MAX_X, GAZE_MAX_Y, GAZE_SENSITIVITY, gazeOffset } from '../mascot/gaze'
import { DRAMATIC, LOOKS, MASCOT_STATES, STAGE_TO_STATE } from '../mascot/states'
import { useMascotDriver } from '../mascot/useMascotDriver'

describe('Dias state table', () => {
  it('defines exactly the 13 approved states', () => {
    expect(MASCOT_STATES).toHaveLength(13)
    for (const s of MASCOT_STATES) expect(LOOKS[s]).toBeDefined()
  })

  it('maps every backend Event.stage from the contract to a mascot state', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stages = (openapi as any).components.schemas.Event.properties.stage.enum as EventStage[]
    expect(stages.length).toBeGreaterThan(0)
    for (const stage of stages) expect(MASCOT_STATES).toContain(STAGE_TO_STATE[stage])
  })

  it('uses the approved colours for key states', () => {
    expect(LOOKS.idle.led).toBe('#facc15')
    expect(LOOKS.error.led).toBe('#ef4444')
    expect(LOOKS.success.led).toBe('#22c55e')
    expect(LOOKS.critical.led).toBe('#f59e0b')
    expect(LOOKS.verify.led).toBe('#22d3ee')
    expect(LOOKS.report.led).toBe('#818cf8')
  })

  it('treats error/success/contradiction as brief dramatic states', () => {
    for (const s of ['error', 'success', 'critical', 'greeting'] as const) expect(DRAMATIC.has(s)).toBe(true)
    for (const s of ['extract', 'thinking', 'verify'] as const) expect(DRAMATIC.has(s)).toBe(false)
  })
})

describe('70% gaze', () => {
  it('is bounded to 10.5 × 6.3 viewBox units', () => {
    expect(GAZE_SENSITIVITY).toBe(0.7)
    expect(GAZE_MAX_X).toBeCloseTo(10.5)
    expect(GAZE_MAX_Y).toBeCloseTo(6.3)
    for (const [x, y] of [
      [10000, 92],
      [-10000, 92],
      [80, 10000],
      [80, -10000],
      [5000, 5000],
    ]) {
      const o = gazeOffset(x, y)
      expect(Math.abs(o.x)).toBeLessThanOrEqual(10.5 + 1e-9)
      expect(Math.abs(o.y)).toBeLessThanOrEqual(6.3 + 1e-9)
    }
    expect(gazeOffset(10000, 92).x).toBeGreaterThan(10.4)
  })

  it('is neutral at the eye centre', () => {
    const o = gazeOffset(80, 92)
    expect(Math.abs(o.x)).toBeLessThan(1e-9)
    expect(Math.abs(o.y)).toBeLessThan(1e-9)
  })
})

describe('Dias', () => {
  it.each([...MASCOT_STATES, 'proof_created', 'proof_local', 'proof_pending', 'proof_confirmed', 'proof_rejected'] as const)('uses the same model render for %s in both sizes', state => {
    const {container} = render(<><Dias compact state={state} /><Dias state={state} motion={false} /></>)
    const images = container.querySelectorAll('image')
    expect(images).toHaveLength(2)
    const frame = images[0].getAttribute('href')
    if (state.startsWith('proof_')) expect(frame).toMatch(/^data:image\/png;base64,iVBOR/)
    else expect(frame).toBe('/assets/dias/' + state + '.png')
    expect(images[1].getAttribute('href')).toBe(frame)
    expect(container.querySelector('.zec-mascot')).toHaveAttribute('data-motion','off')
    expect(container.querySelector('.zec-mascot')).toHaveAttribute('data-renderer','frame')
    expect(container.querySelector('[role="img"]')).toHaveAttribute('aria-label', 'Dias: ' + LOOKS[state].label)
  })

  it('reserves the testnet confirmation label for independent confirmation', () => {
    const local = [LOOKS.proof_created, LOOKS.proof_local, LOOKS.proof_pending, LOOKS.proof_rejected]
    for (const look of local) expect(look.label).not.toMatch(/confirmed/i)
    expect(LOOKS.proof_confirmed.label).toMatch(/testnet memo confirmed/i)
    expect(LOOKS.proof_local.led).not.toEqual(LOOKS.proof_confirmed.led)
  })
})

describe('useMascotDriver', () => {
  const ev = (sequence: number, stage: EventStage): AuditEvent => ({ sequence, stage, time: '2026-11-26T00:00:00Z', finding_id: null })

  it('plays only unseen real events in order, each for the dwell time', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useMascotDriver('idle', 100))
    act(() => result.current.pushEvents('a', [ev(1, 'document_received'), ev(2, 'extracting')]))
    expect(result.current.state).toBe('upload')
    act(() => vi.advanceTimersByTime(100))
    expect(result.current.state).toBe('extract')
    // Re-polling the same events must not replay them.
    act(() => result.current.pushEvents('a', [ev(1, 'document_received'), ev(2, 'extracting'), ev(3, 'completed')]))
    act(() => vi.advanceTimersByTime(100))
    expect(result.current.state).toBe('success')
    act(() => vi.advanceTimersByTime(1000))
    expect(result.current.state).toBe('success')
    vi.useRealTimers()
  })

  it('maps failed to the error state', () => {
    const { result } = renderHook(() => useMascotDriver('idle', 10))
    act(() => result.current.pushEvents('b', [ev(1, 'failed')]))
    expect(result.current.state).toBe('error')
  })

  it('gives current proof results priority over an old replay and forgets them on reset', () => {
    vi.useFakeTimers()
    try {
      const { result } = renderHook(() => useMascotDriver('idle', 100))
      act(() => result.current.pushEvents('a', [ev(1, 'document_received'), ev(2, 'completed')]))
      for (const state of ['proof_created', 'proof_local', 'proof_pending', 'proof_confirmed', 'verify', 'proof_rejected'] as const) {
        act(() => result.current.signal(state))
        expect(result.current.state).toBe(state)
      }
      act(() => vi.advanceTimersByTime(1000))
      expect(result.current.state).toBe('proof_rejected')
      act(() => result.current.reset())
      expect(result.current.state).toBe('idle')
      act(() => result.current.pushEvents('a', [ev(1, 'document_received')]))
      expect(result.current.state).toBe('upload')
    } finally {
      vi.useRealTimers()
    }
  })
})
