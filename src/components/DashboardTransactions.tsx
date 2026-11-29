import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react'
import { Button } from './Button'
import { categoryLabel, searchAndSort } from '../services/dashboard'
import type { SortField } from '../services/dashboard'
import { CATEGORIES } from '../types'
import type { Category, Transaction } from '../types'

const columns: { field: SortField; label: string }[] = [
  { field: 'date', label: 'Date' }, { field: 'description', label: 'Transaction description' },
  { field: 'category', label: 'Category' }, { field: 'amount', label: 'Amount' },
]
const pageSize = 25
type Correction = { row: Transaction; category: Category }

function ConfirmCorrection({ change, close, apply }: { change: Correction; close: () => void; apply: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const modal = dialog.current
    modal?.showModal()
    cancel.current?.focus()
    return () => { modal?.close() }
  }, [])
  return (
    <dialog ref={dialog} className="statement-import__panel dashboard__dialog" aria-labelledby="dashboard-correction-title"
      aria-describedby="dashboard-correction-description" onCancel={(event) => { event.preventDefault(); close() }}>
      <h2 id="dashboard-correction-title">Change category to {categoryLabel(change.category)}?</h2>
      <p id="dashboard-correction-description" className="text-muted">This also updates matching transactions with the same normalized merchant and amount direction, including matches outside the selected dates.</p>
      <div className="dashboard__dialog-actions">
        <Button ref={cancel} variant="secondary" onClick={close}>Cancel</Button>
        <Button className="statement-review__primary" onClick={apply}>Apply category</Button>
      </div>
    </dialog>
  )
}

export function DashboardTransactions({ rows, money, formatDate, busy, feedback, correct }: {
  rows: Transaction[]; money: Intl.NumberFormat; formatDate: (date: string) => string; busy: boolean
  feedback: { message: string; error: boolean }; correct: (id: string, category: Category) => void
}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ field: SortField; ascending: boolean }>({ field: 'date', ascending: false })
  const [page, setPage] = useState(0)
  const [change, setChange] = useState<Correction | null>(null)
  const matching = useMemo(() => searchAndSort(rows, query, sort.field, sort.ascending), [rows, query, sort])
  const lastPage = Math.max(0, Math.ceil(matching.length / pageSize) - 1)
  const currentPage = Math.min(page, lastPage)
  const paged = matching.slice(currentPage * pageSize, (currentPage + 1) * pageSize)

  return (
    <section className="statement-import__panel dashboard__glass dashboard__transaction-panel" aria-labelledby="dashboard-table-heading">
      <div className="dashboard__table-header">
        <h2 id="dashboard-table-heading">Transactions</h2>
        <label className="dashboard__search"><Search size={17} aria-hidden="true" /><span className="sr-only">Search transactions</span>
          <input type="search" placeholder="Search transactions" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} />
        </label>
      </div>
      <p className="dashboard__feedback text-muted" role="status">{busy ? 'Updating categories…' : feedback.error ? '' : feedback.message}</p>
      {feedback.error && <p className="statement-review__feedback is-error" role="alert">{feedback.message}</p>}
      {paged.length ? (
        <>
          <div className="dashboard__table-scroll" role="region" aria-label="Transaction table" tabIndex={0}>
            <table className="dashboard__table">
              <thead><tr>{columns.map(({ field, label }) => {
                const direction = sort.field === field ? (sort.ascending ? 'ascending' : 'descending') : undefined
                const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown
                return <th key={field} scope="col" aria-sort={direction}>
                  <button type="button" onClick={() => { setSort({ field, ascending: sort.field === field ? !sort.ascending : field !== 'date' }); setPage(0) }}>
                    {label}<Icon size={14} aria-hidden="true" />
                  </button>
                </th>
              })}</tr></thead>
              <tbody>{paged.map((row) => (
                <tr key={row.id}>
                  <td className="financial-data"><time dateTime={row.date}>{formatDate(row.date)}</time></td>
                  <td>{row.rawDescription}</td>
                  <td><select aria-label={`Category for ${row.displayName}, ${formatDate(row.date)}`} value={row.category ?? ''} aria-disabled={busy}
                    onChange={(event) => {
                      const category = event.target.value as Category
                      if (!busy && category && category !== row.category) setChange({ row, category })
                    }}>
                    {!row.category && <option value="" disabled>Uncategorized</option>}
                    {CATEGORIES.map((category) => <option key={category} value={category}>{categoryLabel(category)}</option>)}
                  </select></td>
                  <td className="financial-data">{money.format(row.amount)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="dashboard__pagination">
            <p className="text-muted financial-data" aria-live="polite">{currentPage * pageSize + 1}–{currentPage * pageSize + paged.length} of {matching.length.toLocaleString()} transactions</p>
            <div><Button variant="secondary" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
              <Button variant="secondary" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</Button></div>
          </div>
        </>
      ) : <p className="dashboard__empty text-muted">{query.trim() ? 'No matching transactions.' : 'No transactions in the selected dates.'}</p>}
      {change && <ConfirmCorrection change={change} close={() => setChange(null)} apply={() => { setChange(null); correct(change.row.id, change.category) }} />}
    </section>
  )
}
