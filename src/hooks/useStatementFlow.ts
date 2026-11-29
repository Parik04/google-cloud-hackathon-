import type { Dispatch, SetStateAction } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { Categorization } from '../services/categorization'
import type { DateRange } from '../services/dashboard'
import type { GoalDraft, PreparedReceipt } from '../services/financialGoal'
import type { Csv } from '../services/mockCsv'
import type { PlanConsent } from '../services/planConsent'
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
  setDashboardRange: (range: DateRange) => void
  goalDraft: GoalDraft
  setGoalDraft: Dispatch<SetStateAction<GoalDraft>>
  receipt: PreparedReceipt | null
  setReceipt: Dispatch<SetStateAction<PreparedReceipt | null>>
  planConsent: PlanConsent
}

export function useStatementFlow() {
  return useOutletContext<StatementFlow>()
}
