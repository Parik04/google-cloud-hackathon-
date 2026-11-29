import { useCallback, useRef, useState } from 'react'
import { api } from '../services/api'
import { createMockSampleFile } from '../services/mockSample'
import type { ImportPreview } from '../types'

type PreviewSource = 'file' | 'sample'
type PreviewState =
  | { status: 'idle' }
  | { status: 'loading'; requestId: number }
  | { status: 'error'; message: string }
  | { status: 'ready'; requestId: number; file: File; source: PreviewSource; preview: ImportPreview }

export function useImportPreview() {
  const [state, setState] = useState<PreviewState>({ status: 'idle' })
  const pending = useRef(false)
  const nextRequestId = useRef(0)

  const previewFiles = useCallback(async (files: File[], source: PreviewSource = 'file') => {
    if (pending.current || files.length === 0) return

    if (files.length !== 1) {
      setState({ status: 'error', message: 'Choose one CSV file at a time.' })
      return
    }

    const [file] = files
    if (!/\.csv$/i.test(file.name)) {
      setState({ status: 'error', message: 'Choose a CSV file ending in .csv.' })
      return
    }
    if (file.size === 0) {
      setState({ status: 'error', message: 'This file is empty. Choose a CSV with at least one transaction.' })
      return
    }

    pending.current = true
    const requestId = ++nextRequestId.current
    setState({ status: 'loading', requestId })
    try {
      const preview = await api.previewImport(file)
      setState({ status: 'ready', requestId, file, source, preview })
    } catch (error) {
      setState({
        status: 'error',
        message: error instanceof Error && error.message ? error.message : 'Could not preview this CSV. Try again.',
      })
    } finally {
      pending.current = false
    }
  }, [])

  const previewSample = useCallback(() => previewFiles([createMockSampleFile()], 'sample'), [previewFiles])

  return { state, previewFiles, previewSample }
}
