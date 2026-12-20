import { useCallback, useEffect, useRef, useState } from 'react'
import { DiasFrame, type Gesture } from './DiasFrame'
import type { MascotState } from './states'

interface Props {
  state: MascotState
  motion?: boolean
  compact?: boolean
  decorative?: boolean
  className?: string
  gesture?: Gesture
  gestureKey?: number
  onGestureEnd?: () => void
  gazeRoot?: HTMLElement | null
}

export function Dias({ compact, decorative, ...props }: Props) {
  if (compact) return <DiasFrame {...props} decorative={decorative} />
  return <AnimatedDias {...props} />
}

function AnimatedDias({ state, motion = true, className, gesture, gestureKey, onGestureEnd, gazeRoot }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const eyes = useRef({ x: 0, y: 0 })
  const updateGaze = useCallback((x: number, y: number) => { eyes.current = { x, y } }, [])
  const [renderer, setRenderer] = useState<ReturnType<typeof import('./zecRenderer').createRenderer> | null>(null)
  const [reduce, setReduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const animate = motion && !reduce

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setReduce(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])

  useEffect(() => {
    const node = canvas.current
    if (!node || typeof WebGLRenderingContext === 'undefined') return
    let disposed = false
    let release: (() => void) | undefined
    const fallback = () => {
      disposed = true
      release?.()
      release = undefined
      setRenderer(null)
    }
    node.addEventListener('webglcontextlost', fallback)
    // Keep the matching model render available on machines with disabled graphics,
    // on a failed asset load, and if the GPU context is lost during review.
    void import('./zecRenderer').then(({ createRenderer }) => {
      if (disposed) return
      const gl = node.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false })
      if (!gl) return
      const view = createRenderer(gl)
      release = view.dispose
      setRenderer(view)
    }).catch(() => { if (!disposed) fallback() })
    return () => {
      disposed = true
      node.removeEventListener('webglcontextlost', fallback)
      release?.()
    }
  }, [])

  useEffect(() => {
    const node = canvas.current
    if (!node || !renderer) return
    const entered = performance.now()
    let last = -Infinity
    let frame = 0
    let visible = true
    const draw = (now: number) => {
      if (!visible) return
      if (now - last >= 1000 / 30 - 1) {
        last = now
        const { x, y } = eyes.current
        if (animate) renderer.draw(state, now / 1000, (now - entered) / 1000, x, y)
        else renderer.draw(state, 0, 0, 0, 0)
      }
      if (animate) frame = requestAnimationFrame(draw)
    }
    const resize = () => {
      cancelAnimationFrame(frame)
      const size = Math.min(1024, Math.round(node.clientWidth * Math.min(devicePixelRatio || 1, 2)))
      if (!size) return
      if (node.width !== size || node.height !== size) node.width = node.height = size
      last = -Infinity
      draw(performance.now())
    }
    const sizes = new ResizeObserver(resize)
    sizes.observe(node)
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      resize()
    })
    visibility.observe(node)
    resize()
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      visibility.disconnect()
    }
  }, [animate, state, renderer])

  return (
    <span
      data-mascot="Dias"
      className={`zec-mascot ${className ?? ''}`}
      data-renderer={renderer ? 'webgl' : 'frame'}
      data-motion={animate ? 'on' : 'off'}
      data-state={state}
      aria-hidden="true"
    >
      {/* One gaze driver for both surfaces keeps the 70% bound and cursor position
          through renderer changes. The SVG remains laid out for its viewBox. */}
      <DiasFrame
        decorative
        state={state}
        gesture={gesture}
        gestureKey={gestureKey}
        onGestureEnd={onGestureEnd}
        gazeRoot={animate ? (gazeRoot ?? document.documentElement) : null}
        onGaze={updateGaze}
      />
      <canvas ref={canvas} className={animate ? gesture ?? '' : ''} />
    </span>
  )
}
