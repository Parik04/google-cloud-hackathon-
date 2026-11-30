import { useEffect, useRef } from 'react'
import './ImportPreviewIndicator.css'

export function ImportPreviewIndicator({
  phase,
  successMessage,
  onComplete,
}: { phase: 'loading' | 'ready'; successMessage: 'Preview ready' | 'Statement ready for analysis'; onComplete: () => void }) {
  const tick = useRef<SVGPathElement>(null)

  useEffect(() => {
    if (phase !== 'ready') return
    let active = true
    const animations = tick.current?.getAnimations() ?? []
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (active) onComplete()
    })
    return () => { active = false }
  }, [phase, onComplete])

  return (
    <span className="preview-indicator" data-phase={phase} data-imported={successMessage === 'Statement ready for analysis'}>
      <span className="preview-indicator__label">
        <span className="preview-indicator__loading" aria-hidden={phase === 'ready'}>Loading</span>
        <span className="preview-indicator__ready">{phase === 'ready' ? successMessage : ''}</span>
      </span>
      <svg className="preview-indicator__icon" width="16" height="16" viewBox="0 0 16 16" focusable="false" aria-hidden="true">
        <g className="preview-indicator__brake">
          <g className="preview-indicator__spin">
            <circle className="preview-indicator__ring" cx="8" cy="8" r="6.5" pathLength="100" />
          </g>
        </g>
        <path ref={tick} className="preview-indicator__tick" d="m 5 8 2 2 4 -4" pathLength="100" />
      </svg>
    </span>
  )
}
