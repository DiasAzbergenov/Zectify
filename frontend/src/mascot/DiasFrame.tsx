import { useEffect, useRef } from 'react'
import { LOOKS, type MascotState } from './states'
import { installGaze } from './gaze'
import './mascot.css'

declare const __DIAS_PROOF_FRAMES__: Record<string, string>

export type Gesture = 'wake' | 'ack' | null

interface Props {
  state: MascotState
  gesture?: Gesture
  /** Changes on each gesture so a repeated gesture restarts. */
  gestureKey?: number
  onGestureEnd?: () => void
  /** Element whose pointer movement the eyes follow; omit for a static avatar. */
  gazeRoot?: HTMLElement | null
  onGaze?: (x: number, y: number) => void
  motionAllowed?: () => boolean
  className?: string
  title?: string
  /** Purely decorative illustration: hidden from assistive technology. */
  decorative?: boolean
}

export function DiasFrame({ state, gesture = null, gestureKey = 0, onGestureEnd, gazeRoot, onGaze, motionAllowed, className, title, decorative }: Props) {
  const look = LOOKS[state]
  const gazeRef = useRef<SVGGElement>(null)
  const gestureRef = useRef<SVGGElement>(null)
  const bodyRef = useRef<SVGGElement>(null)
  const allowed = useRef(motionAllowed)
  allowed.current = motionAllowed

  useEffect(() => {
    if (!gazeRoot || !gazeRef.current) return
    return installGaze(gazeRoot, gazeRef.current, () => allowed.current?.() ?? true, onGaze)
  }, [gazeRoot, onGaze])

  // Restart the gesture animation on every new gesture key.
  useEffect(() => {
    const g = gestureRef.current
    if (!g || !gesture) return
    g.classList.remove('wake', 'ack')
    void g.getBoundingClientRect()
    g.classList.add(gesture)
  }, [gesture, gestureKey])

  // Restart body/effect animations on each state change (prototype: animation='none' + reflow).
  // The layer is not remounted, so the gaze listener stays bound.
  useEffect(() => {
    const body = bodyRef.current
    if (!body) return
    const layers = [body, ...Array.from(body.querySelectorAll<SVGElement>('.spec-fx > g, .scan, .gaze-auto'))]
    layers.forEach((el) => (el.style.animation = 'none'))
    void body.getBoundingClientRect()
    layers.forEach((el) => (el.style.animation = ''))
  }, [state])


  return (
    <svg
      className={`robot${className ? ` ${className}` : ''}`}
      viewBox="0 0 160 150"
      data-mascot="Dias"
      data-state={state}
      style={{ ['--led' as string]: look.led, ['--eye' as string]: look.eye }}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : (title ?? `Dias: ${look.label}`)}
    >
      <g
        ref={gestureRef}
        className="spec-gesture"
        onAnimationEnd={(e) => {
          if (e.animationName === 'spec-activate' || e.animationName === 'spec-ack') {
            e.currentTarget.classList.remove('wake', 'ack')
            onGestureEnd?.()
          }
        }}
      >
        <g className="spec-body" ref={bodyRef}>
          <g className="gaze" ref={gazeRef}>
            <g className="gaze-auto">
              <image href={__DIAS_PROOF_FRAMES__[state] ?? `/assets/dias/${state}.png`} x="5" y="0" width="150" height="150" />
            </g>
          </g>
          <path className="scan" d="M44 76H116" stroke="#67e8f9" strokeWidth="2" />
          {/* State effects */}
          <g className="spec-fx">
            <g className="alert">
              <path d="M133 4L155 39H111Z" fill="var(--led)" stroke="#17152d" strokeWidth="3" />
              <path d="M133 15V25M133 29V33" stroke="#fff" strokeWidth="4" />
            </g>
            <g className="paper">
              <path d="M118 4H143L153 14V45H118Z" fill="#fff" stroke="#29224a" strokeWidth="3" />
              <path d="M143 4V15H153M124 24H146M124 31H146M124 38H139" stroke="#8a78c5" strokeWidth="2" fill="none" />
            </g>
            <g className="paper2">
              <path d="M4 7H28L36 15V44H4Z" fill="#fff" stroke="#29224a" strokeWidth="3" />
              <path d="M10 23H29M10 30H29M10 37H24" stroke="#8a78c5" strokeWidth="2" />
            </g>
            <g className="glass">
              <circle cx="132" cy="24" r="15" fill="#c6f8ff" stroke="#18203c" strokeWidth="4" />
              <path d="M143 35L155 47" stroke="#18203c" strokeWidth="6" />
            </g>
            <g className="dots" fill="#a78bfa">
              <rect x="116" y="12" width="7" height="7" />
              <rect x="130" y="12" width="7" height="7" />
              <rect x="144" y="12" width="7" height="7" />
            </g>
            <g className="spark" fill="#22c55e">
              <path d="M13 20H19V27H26V33H19V40H13V33H6V27H13Z" />
              <path d="M134 7H140V14H147V20H140V27H134V20H127V14H134Z" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  )
}
