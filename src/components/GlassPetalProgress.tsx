import { useEffect, useId, useRef } from 'react'
import type { CSSProperties } from 'react'

type Props = {
  percentage: number
  /** Optional 0..1 position of the spiral itself (defaults to percentage / 100). */
  visualProgress?: number
  complete: boolean
  settled: boolean
  onSettled: () => void
}

export function GlassPetalProgress({ percentage, visualProgress, complete, settled, onSettled }: Props) {
  const gradient = useId()
  const tick = useRef<SVGPathElement>(null)
  const celebrating = complete && !settled

  useEffect(() => {
    if (!celebrating) return
    let active = true
    void Promise.allSettled((tick.current?.getAnimations() ?? []).map((animation) => animation.finished)).then(() => {
      if (active) onSettled()
    })
    return () => { active = false }
  }, [celebrating, onSettled])

  return (
    <div
      className="glass-petal-progress"
      data-complete={complete}
      data-celebrating={celebrating}
      data-settled={settled}
      style={{ '--petal-progress': complete ? 1 : (visualProgress ?? percentage / 100) * 0.92 } as CSSProperties}
      role="progressbar"
      aria-label="Transactions processed"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percentage}
    >
      <svg viewBox="0 0 256 256" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradient} x2="0.85" y2="1">
            <stop offset="0" className="glass-petal-progress__highlight" />
            <stop offset="1" className="glass-petal-progress__shade" />
          </linearGradient>
        </defs>
        <g className="glass-petal-progress__spiral" fill={`url(#${gradient})`}>
          {[0, 72, 144, 216, 288].map((angle) => (
            <g key={angle} transform={`rotate(${angle} 128 128)`}>
              <ellipse cx="128" cy="87" rx="36" ry="69" className="glass-petal-progress__petal" />
            </g>
          ))}
        </g>
        <circle className="glass-petal-progress__orb" cx="128" cy="128" r="58" fill={`url(#${gradient})`} />
        <path ref={tick} className="glass-petal-progress__tick" pathLength="100" d="m107 128 14 14 28-28" />
      </svg>
      <span className="glass-petal-progress__percentage financial-data" aria-hidden="true">{percentage}%</span>
    </div>
  )
}
