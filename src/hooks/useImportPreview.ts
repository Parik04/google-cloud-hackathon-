import { useCallback, useRef, useState } from 'react'
import { api } from '../services/api'
import { readMockCsv } from '../services/mockCsv'
import { readTable } from '../services/importer'
import { createMockSampleFile } from '../services/mockSample'
import { assessStatement, createReviewSelection } from '../services/statementReview'
import type { Categorization } from '../services/categorization'
import type { StatementDraft, StatementResult, StatementSource } from './useStatementFlow'

export type SampleName = 'india' | 'us' | 'uk'
export const SAMPLE_NAMES: readonly SampleName[] = ['india', 'us', 'uk']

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
      // Real pipeline: use the importer's table (skips bank preamble lines); mock mode keeps the strict parser.
      const csv = import.meta.env.VITE_USE_MOCK === 'false' ? await readTable(file) : await readMockCsv(file)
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

  // Real pipeline: the synthetic statements in public/samples (fictional people and companies).
  const previewSample = useCallback(async (name: SampleName = 'india') => {
    if (import.meta.env.VITE_USE_MOCK !== 'false') return previewFiles([createMockSampleFile()], 'sample')
    try {
      const response = await fetch(`/samples/${name}.csv`)
      if (!response.ok) throw new Error(String(response.status))
      const text = await response.text()
      return previewFiles([new File([text], `${name}.csv`, { type: 'text/csv' })], 'sample')
    } catch {
      setState({ status: 'error', message: 'The sample statement could not be loaded. Try again.' })
    }
  }, [previewFiles])

  return { state, previewFiles, previewSample }
}
