import { useId } from 'react'

/** Angular "Z" brand mark in the gold gradient. */
export function BrandMark({ className = 'logo-mark' }: { className?: string }) {
  const id = `bm-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff2a4" />
          <stop offset=".55" stopColor="#ffc04b" />
          <stop offset="1" stopColor="#d68811" />
        </linearGradient>
      </defs>
      <path d="M6.5 6.5H25.5L6.5 25.5H25.5" fill="none" stroke={`url(#${id})`} strokeWidth="5.2" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M11 16H21" fill="none" stroke={`url(#${id})`} strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}
