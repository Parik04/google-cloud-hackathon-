import type { Dispatch, SetStateAction } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { Categorization } from '../services/categorization'
import type { DateRange } from '../services/dashboard'
import type { Csv } from '../services/mockCsv'
import type { ReviewSelection } from '../services/statementReview'
import type { ColumnMapping, ImportPreview, Transaction } from '../types'

export type StatementSource = 'file' | 'sample'

export type StatementDraft = {
  source: StatementSource
  file: File
  csv: Csv
  preview: ImportPreview
  selection: ReviewSelection
  currencyColumnOpen?: boolean
  message?: string
}

export type StatementResult = {
  source: StatementSource
  mapping: ColumnMapping
  transactions: Transaction[]
}

export type StatementFlow = {
  draft: StatementDraft | null
  setDraft: Dispatch<SetStateAction<StatementDraft | null>>
  result: StatementResult | null
  setResult: Dispatch<SetStateAction<StatementResult | null>>
  clear: () => void
  categorization: Categorization
  dashboardRange: DateRange
  setDashboardRange: Dispatch<SetStateAction<DateRange>>
}

export function useStatementFlow() {
  return useOutletContext<StatementFlow>()
}
