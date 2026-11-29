import { useCallback, useRef, useState } from 'react'
import { api } from '../services/api'
import { readMockCsv } from '../services/mockCsv'
import { createMockSampleFile } from '../services/mockSample'
import { assessStatement, createReviewSelection } from '../services/statementReview'
import type { Categorization } from '../services/categorization'
import type { StatementDraft, StatementResult, StatementSource } from './useStatementFlow'

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading'; requestId: number }
  | { status: 'error'; message: string }
  | { status: 'ready'; requestId: number; source: StatementSource; draft: StatementDraft; result?: StatementResult }

export function useImportPreview(onStart: () => void, afterPendingWork: Categorization['afterPendingWork']) {
  const [state, setState] = useState<PreviewState>({ status: 'idle' })
  const pending = useRef(false)
  const nextRequestId = useRef(0)

  const previewFiles = useCallback(async (files: File[], source: StatementSource = 'file') => {
    if (pending.current || files.length === 0) return
    onStart()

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
      const csv = await readMockCsv(file)
      const selection = createReviewSelection(preview)
      const draft: StatementDraft = { source, file, csv, preview, selection }
      let result: StatementResult | undefined
      if (source === 'sample') {
        const assessment = assessStatement(csv, preview, selection)
        if (!preview.warnings.length && !Object.keys(assessment.errors).length && !assessment.uncertain.size) {
          try {
            const transactions = await afterPendingWork(() => api.importWithMapping(file, assessment.mapping))
            result = { source, mapping: assessment.mapping, transactions }
          } catch {
            draft.message = 'Automatic import could not finish. Review the mapping and try again.'
          }
        }
      }
      setState({ status: 'ready', requestId, source, draft, result })
    } catch (error) {
      setState({
        status: 'error',
        message: error instanceof Error && error.message ? error.message : 'Could not preview this CSV. Try again.',
      })
    } finally {
      pending.current = false
    }
  }, [afterPendingWork, onStart])

  const previewSample = useCallback(() => previewFiles([createMockSampleFile()], 'sample'), [previewFiles])

  return { state, previewFiles, previewSample }
}
