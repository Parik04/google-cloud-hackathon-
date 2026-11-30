import { useId } from 'react'
import './GlassSquares.css'

export function GlassSquares({ className }: { className?: string }) {
  const id = useId()
  const rearFill = `${id}-rear`
  const frontFill = `${id}-front`
  const edge = `${id}-edge`

  return (
    <svg className={className} viewBox="0 0 144 112" width="144" height="112" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={rearFill} x2="0.85" y2="1">
          <stop stopColor="#D6C7FF" stopOpacity="0.62" />
          <stop offset="1" stopColor="#5D48C8" stopOpacity="0.47" />
        </linearGradient>
        <linearGradient id={frontFill} x2="0.85" y2="1">
          <stop stopColor="#F2EAFF" stopOpacity="0.76" />
          <stop offset="0.52" stopColor="#BAA8F8" stopOpacity="0.51" />
          <stop offset="1" stopColor="#7460DB" stopOpacity="0.54" />
        </linearGradient>
        <linearGradient id={edge} x2="0.85" y2="1">
          <stop stopColor="#F4EEFF" stopOpacity="0.92" />
          <stop offset="1" stopColor="#8D78E4" stopOpacity="0.74" />
        </linearGradient>
      </defs>
      <g className="glass-squares__piece glass-squares__piece--rear">
        <rect x="26" y="23" width="61" height="61" rx="14" transform="rotate(-18 56.5 53.5)"
          fill={`url(#${rearFill})`} stroke={`url(#${edge})`} />
      </g>
      <g className="glass-squares__piece glass-squares__piece--front">
        <rect x="57" y="28" width="61" height="61" rx="14" transform="rotate(18 87.5 58.5)"
          fill={`url(#${frontFill})`} stroke={`url(#${edge})`} />
      </g>
    </svg>
  )
}
