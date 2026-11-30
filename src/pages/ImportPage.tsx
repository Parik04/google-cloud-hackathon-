import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent as ReactDragEvent } from 'react'
import { Lock } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { GlassSquares } from '../components/GlassSquares'
import { ImportPreviewIndicator } from '../components/ImportPreviewIndicator'
import { ThemeToggle } from '../components/ThemeToggle'
import { Wordmark } from '../components/Wordmark'
import { SAMPLE_NAMES, useImportPreview, type SampleName } from '../hooks/useImportPreview'
import { OnDeviceStatus } from '../components/OnDeviceStatus'
import { useStatementFlow } from '../hooks/useStatementFlow'
import './ImportPage.css'

function isFileDrag(event: DragEvent | ReactDragEvent) {
  return event.dataTransfer?.types.includes('Files')
}

export function ImportPage() {
  const heading = useRef<HTMLHeadingElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const [dragging, setDragging] = useState(false)
  const autoSampleKey = useRef<string | null>(null)
  const { key, search } = useLocation()
  const navigate = useNavigate()
  const { clear, setDraft, setResult, categorization } = useStatementFlow()
  const { state, previewFiles, previewSample } = useImportPreview(clear, categorization.afterPendingWork)
  const busy = state.status === 'loading'
  const successMessage = state.status === 'ready' && state.result ? 'Statement ready for analysis' : 'Preview ready'

  useEffect(() => { clear() }, [clear])

  const finishPreview = useCallback(() => {
    if (state.status !== 'ready') return
    if (state.result) {
      setResult(state.result)
      void navigate('/categorize', { replace: true })
      return
    }
    setDraft(state.draft)
    void navigate('/preview', { replace: state.source === 'sample' })
  }, [navigate, setDraft, setResult, state])

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Import bank statement | Artha'
    if (key !== 'default') heading.current?.focus()
    return () => {
      document.title = previousTitle
    }
  }, [key])

  useEffect(() => {
    const sample = new URLSearchParams(search).get('sample')
    if (!sample || autoSampleKey.current === key) return
    autoSampleKey.current = key
    void previewSample(SAMPLE_NAMES.includes(sample as SampleName) ? sample as SampleName : 'india')
  }, [key, search, previewSample])

  useEffect(() => {
    function keepFilesOnPage(event: DragEvent) {
      if (!isFileDrag(event)) return
      if (!event.defaultPrevented && event.dataTransfer) event.dataTransfer.dropEffect = 'none'
      event.preventDefault()
      if (event.type === 'drop') {
        dragDepth.current = 0
        setDragging(false)
      }
    }

    window.addEventListener('dragover', keepFilesOnPage)
    window.addEventListener('drop', keepFilesOnPage)
    return () => {
      window.removeEventListener('dragover', keepFilesOnPage)
      window.removeEventListener('drop', keepFilesOnPage)
    }
  }, [])

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const files = Array.from(input.files ?? [])
    input.value = ''
    void previewFiles(files)
  }

  function enterPanel(event: ReactDragEvent<HTMLElement>) {
    if (!isFileDrag(event)) return
    event.preventDefault()
    dragDepth.current += 1
    setDragging(true)
  }

  function leavePanel() {
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }

  function dragOverPanel(event: ReactDragEvent<HTMLElement>) {
    if (!isFileDrag(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
  }

  function dropOnPanel(event: ReactDragEvent<HTMLElement>) {
    if (!isFileDrag(event)) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    void previewFiles(Array.from(event.dataTransfer.files))
  }

  return (
    <div className="statement-import">
      <header className="statement-import__header">
        <Link to="/" aria-label="Artha home" className="rounded-control">
          <Wordmark className="statement-import__wordmark" />
        </Link>
        <ThemeToggle className="statement-import__theme-toggle" />
      </header>

      <main className="statement-import__main">
        <h1 ref={heading} tabIndex={-1} className="statement-import__heading">
          Clarity begins here.
        </h1>
        <p className="statement-import__intro text-muted">
          Understand where your money goes.
        </p>

        <section
          className="statement-import__panel"
          aria-labelledby="statement-upload-heading"
          aria-busy={busy}
          data-file-drag={dragging && !busy}
          onDragEnter={enterPanel}
          onDragLeave={leavePanel}
          onDragOver={dragOverPanel}
          onDrop={dropOnPanel}
        >
          <GlassSquares className="statement-import__glass" />
          <h2 id="statement-upload-heading" className="statement-import__panel-heading">
            Choose a bank statement to begin
          </h2>
          <p id="statement-file-hint" className="statement-import__file-hint text-muted">
            Drag and drop or browse
            <span className="statement-import__file-type">(CSV files supported)</span>
          </p>
          <input ref={fileInput} type="file" accept=".csv,text/csv" hidden disabled={busy} onChange={selectFiles} />
          <Button
            className="statement-import__browse"
            aria-describedby="statement-file-hint"
            aria-disabled={busy}
            onClick={() => { if (!busy) fileInput.current?.click() }}
          >
            Browse files
          </Button>
        </section>

        <button
          type="button"
          className="statement-import__sample text-accent"
          aria-disabled={busy}
          onClick={() => { if (!busy) void previewSample() }}
        >
          Try with sample data <span aria-hidden="true">→</span>
        </button>
        {import.meta.env.VITE_USE_MOCK === 'false' && (
          <p className="statement-import__privacy text-muted">
            <span>Sample statement:</span>
            {SAMPLE_NAMES.map((name) => (
              <button key={name} type="button" className="text-accent" aria-disabled={busy}
                onClick={() => { if (!busy) void previewSample(name) }}>
                {{ india: 'India (INR)', us: 'US (USD)', uk: 'UK (GBP)' }[name]}
              </button>
            ))}
          </p>
        )}

        <p className="statement-import__privacy text-muted">
          <Lock size={14} aria-hidden="true" />
          <span>Your finances stay yours.</span>
        </p>
        <OnDeviceStatus />

        <p role="status" className="statement-import__feedback text-muted">
          {(busy || state.status === 'ready') && (
            <ImportPreviewIndicator
              key={state.requestId}
              phase={state.status}
              successMessage={successMessage}
              onComplete={finishPreview}
            />
          )}
        </p>
        <p role="alert" className="statement-import__feedback statement-import__feedback--error">
          {state.status === 'error' ? state.message : ''}
        </p>
      </main>
    </div>
  )
}
