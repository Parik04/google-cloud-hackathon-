import { useSyncExternalStore } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { StatementReviewLayout } from '../components/StatementReviewLayout'
import { useStatementFlow } from '../hooks/useStatementFlow'

export function DashboardPlaceholderPage() {
  const { result, categorization } = useStatementFlow()
  const state = useSyncExternalStore(categorization.subscribe, categorization.getSnapshot)
  if (!result) return <Navigate to="/import" replace />
  if (state.status !== 'complete' || state.statement !== result) return <Navigate to="/categorize" replace />

  const count = state.transactions.length
  return (
    <StatementReviewLayout
      title="Dashboard"
      heading="Your statement is ready."
      intro={`${count} processed ${count === 1 ? 'transaction is' : 'transactions are'} available for your dashboard.`}
    >
      <Link to="/categorize" className="statement-review__back mt-6">← Back to categorization</Link>
    </StatementReviewLayout>
  )
}
