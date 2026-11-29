import './ImportPreviewIndicator.css'

export function ImportPreviewIndicator({ phase }: { phase: 'loading' | 'ready' }) {
  return (
    <span className="preview-indicator" data-phase={phase}>
      <span className="preview-indicator__label">
        <span className="preview-indicator__loading">Loading</span>
        <span className="preview-indicator__ready">Preview ready</span>
      </span>
      <svg className="preview-indicator__icon" width="16" height="16" viewBox="0 0 16 16" focusable="false">
        <g className="preview-indicator__brake">
          <g className="preview-indicator__spin">
            <circle className="preview-indicator__ring" cx="8" cy="8" r="6.5" pathLength="100" />
          </g>
        </g>
        <path className="preview-indicator__tick" d="m 5 8 2 2 4 -4" pathLength="100" />
      </svg>
    </span>
  )
}
