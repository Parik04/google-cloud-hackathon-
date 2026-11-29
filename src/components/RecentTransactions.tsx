import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Transaction } from '../types'

function TransactionRow({ transaction }: { transaction: Transaction }) {
  const { displayName, category } = transaction
  const label = category ? category[0].toUpperCase() + category.slice(1).replaceAll('_', ' ') : 'Uncategorized'
  return (
    <>
      <span className="recent-transactions__name" title={displayName}>{displayName}</span>
      <span className="recent-transactions__category" title={label}>{label}</span>
    </>
  )
}

export function RecentTransactions({ transactions }: { transactions: Transaction[] }) {
  const previous = useRef<Transaction[]>([])
  const [exiting, setExiting] = useState<{ transaction: Transaction; slot: number }[]>([])

  useEffect(() => {
    const removed = previous.current
      .map((transaction, slot) => ({ transaction, slot }))
      .filter(({ transaction }) => !transactions.some(({ id }) => transaction.id === id))
    previous.current = transactions
    setExiting(removed)
    if (!removed.length) return
    const timeout = window.setTimeout(() => setExiting([]), 160)
    return () => window.clearTimeout(timeout)
  }, [transactions])

  return (
    <section className="recent-transactions" aria-labelledby="recent-transactions-heading">
      <h2 id="recent-transactions-heading">Recently categorized</h2>
      <div className="recent-transactions__feed">
        {transactions.length === 0 && <p className="recent-transactions__empty text-muted">Recent transactions will appear here.</p>}
        <ul className="recent-transactions__list">
          {transactions.map((transaction) => (
            <li className="recent-transactions__row" key={transaction.id}>
              <TransactionRow transaction={transaction} />
            </li>
          ))}
        </ul>
        {exiting.length > 0 && (
          <ul className="recent-transactions__exit" aria-hidden="true">
            {exiting.map(({ transaction, slot }) => (
              <li className="recent-transactions__row" key={transaction.id} style={{ '--feed-slot': slot } as CSSProperties}>
                <TransactionRow transaction={transaction} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
