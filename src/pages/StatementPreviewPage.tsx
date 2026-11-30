import { Link, Navigate } from 'react-router-dom'
import { ButtonLink } from '../components/Button'
import { StatementReviewLayout } from '../components/StatementReviewLayout'
import { useStatementFlow } from '../hooks/useStatementFlow'

export function StatementPreviewPage() {
  const { draft, clear } = useStatementFlow()
  if (!draft) return <Navigate to="/import" replace />

  const { headers, sampleRows } = draft.preview
  return (
    <StatementReviewLayout
      title="Statement preview"
      heading="Here's your statement."
      intro="Take a moment to check that everything looks right."
    >
      <div className="statement-import__panel statement-review__panel statement-review__table-panel">
        <div className="statement-review__scroll" role="region" aria-label="Bank statement preview" tabIndex={0}>
          <table className="statement-review__table">
            <thead>
              <tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr>
            </thead>
            <tbody>
              {sampleRows.slice(0, 5).map((row, index) => (
                <tr key={index}>{headers.map((header, column) => <td key={header}>{row[column]}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="statement-review__actions">
        <Link to="/import" onClick={clear} className="statement-review__back">← Back to upload</Link>
        <ButtonLink to="/mapping" className="statement-review__primary">Continue →</ButtonLink>
      </div>
    </StatementReviewLayout>
  )
}
