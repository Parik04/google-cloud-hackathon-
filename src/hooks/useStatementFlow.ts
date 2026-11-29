import type { Dispatch, SetStateAction } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { Csv } from '../services/mockCsv'
import type { ReviewSelection } from '../services/statementReview'
import type { ColumnMapping, ImportPreview, Transaction } from '../types'

export type StatementDraft = {
  file: File
  csv: Csv
  preview: ImportPreview
  selection: ReviewSelection
  message?: string
}

export type StatementResult = {
  mapping: ColumnMapping
  transactions: Transaction[]
}

export type StatementFlow = {
  draft: StatementDraft | null
  setDraft: Dispatch<SetStateAction<StatementDraft | null>>
  result: StatementResult | null
  setResult: Dispatch<SetStateAction<StatementResult | null>>
  clear: () => void
}

export function useStatementFlow() {
  return useOutletContext<StatementFlow>()
}
