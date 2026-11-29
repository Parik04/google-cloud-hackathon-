import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { StatementReviewLayout } from '../components/StatementReviewLayout'
import { useStatementFlow } from '../hooks/useStatementFlow'
import type { StatementDraft } from '../hooks/useStatementFlow'
import { api } from '../services/api'
import { matchingMockHeaders, parseMockDate } from '../services/mockCsv'
import { activeColumns, assessStatement, currencyCodes } from '../services/statementReview'
import type { ColumnField, ReviewField, ReviewSelection } from '../services/statementReview'
import type { ColumnMapping } from '../types'

const columnLabels: Record<ColumnField, string> = {
  date: 'Transaction date',
  description: 'Description',
  amount: 'Transaction amount',
  debit: 'Money spent',
  credit: 'Money received',
  currencyColumn: 'Currency column',
}

const dateFormatLabels: Record<ColumnMapping['dateFormat'], string> = {
  DMY: '01/11/2026 — Day / Month / Year',
  MDY: '11/01/2026 — Month / Day / Year',
  YMD: '2026-11-01 — Year / Month / Day',
}
const dateExampleFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' })
const currencyNames = new Intl.DisplayNames('en', { type: 'currency' })
const currencyOptions = currencyCodes.map((code) => {
  const symbol = new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' })
    .formatToParts(0).find((part) => part.type === 'currency')?.value
  return { code, label: `${code} — ${currencyNames.of(code)}${symbol && symbol !== code ? ` (${symbol})` : ''}` }
})

type MappingSelectProps = {
  field: ReviewField
  label: string
  value: string
  onChange: (value: string) => void
  options: ReactNode
  example?: string
  error?: string
  uncertain?: boolean
  onConfirm: () => void
}

function MappingSelect({ field, label, value, onChange, options, example, error, uncertain, onConfirm }: MappingSelectProps) {
  const id = `mapping-${field}`
  const description = [
    example !== undefined && `${id}-example`,
    (error || uncertain) && `${id}-feedback`,
  ].filter(Boolean).join(' ')

  return (
    <div className="statement-mapping__control">
      <div className="statement-mapping__select">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          aria-describedby={description || undefined}
          aria-invalid={Boolean(error)}
          data-attention={error ? 'error' : uncertain ? 'confirm' : undefined}
        >
          {options}
        </select>
        <ChevronDown size={17} aria-hidden="true" />
      </div>
      {(error || uncertain) && (
        <div className={`statement-mapping__field-feedback ${error ? 'is-error' : ''}`}>
          <span id={`${id}-feedback`}>{error || 'Needs confirmation'}</span>
          {!error && value && (
            <button type="button" className="statement-mapping__confirm" aria-label={`Confirm ${label.toLowerCase()}`} onClick={onConfirm}>
              Confirm
            </button>
          )}
        </div>
      )}
      {example !== undefined && (
        <p id={`${id}-example`} className="statement-mapping__example" aria-live={field === 'dateFormat' ? 'polite' : undefined}>
          Example: {example}
        </p>
      )}
    </div>
  )
}

export function StatementMappingPage() {
  const { draft } = useStatementFlow()
  return draft ? <MappingForm draft={draft} /> : <Navigate to="/import" replace />
}

function MappingForm({ draft }: { draft: StatementDraft }) {
  const { setDraft, setResult, categorization } = useStatementFlow()
  const navigate = useNavigate()
  const { preview, csv, selection, file } = draft
  const assessment = useMemo(() => assessStatement(csv, preview, selection), [csv, preview, selection])
  const columns = activeColumns(selection)
  const [attempted, setAttempted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [apiError, setApiError] = useState(draft.message ?? '')
  const hasLikelyCurrencyColumn = matchingMockHeaders(preview.headers, 'currency').length > 0
  const showCurrencyColumn = Boolean(selection.currencyColumn) || (draft.currencyColumnOpen ?? hasLikelyCurrencyColumn)
  const focusCurrencyColumn = useRef(false)
  const inProgress = useRef(false)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!showCurrencyColumn || !focusCurrencyColumn.current) return
    focusCurrencyColumn.current = false
    document.getElementById('mapping-currencyColumn')?.focus()
  }, [showCurrencyColumn])

  function toggleCurrencyColumn() {
    focusCurrencyColumn.current = !showCurrencyColumn
    setDraft((current) => current && { ...current, currencyColumnOpen: !showCurrencyColumn })
  }

  function update(field: ReviewField, value: string) {
    setMessage('')
    setApiError('')
    setResult(null)
    setDraft((current) => {
      if (!current) return current
      const confirmed = { ...current.selection.confirmed, [field]: true as const }
      if (field === 'date') delete confirmed.dateFormat
      if (field === 'currencyColumn' || ['amount', 'amountMode', 'debit', 'credit'].includes(field)) {
        delete confirmed.currency
      }
      if (field === 'currency' && current.selection.currencyColumn) {
        // Choosing a currency manually means using the statement setting instead of a column.
        return { ...current, message: undefined, selection: { ...current.selection, currency: value, currencyColumn: '', confirmed } }
      }
      const next: ReviewSelection = { ...current.selection, [field]: value, confirmed }
      return {
        ...current, message: undefined, selection: next,
        currencyColumnOpen: field === 'currencyColumn' && !value ? true : current.currencyColumnOpen,
      }
    })
  }

  function confirm(field: ReviewField) {
    setMessage('')
    setDraft((current) => current && {
      ...current,
      selection: { ...current.selection, confirmed: { ...current.selection.confirmed, [field]: true } },
    })
    document.getElementById(`mapping-${field}`)?.focus()
  }

  function feedback(field: ReviewField) {
    const error = assessment.errors[field]
    return {
      error: error && (attempted || Boolean(selection[field])) ? error : undefined,
      uncertain: assessment.uncertain.has(field),
      onConfirm: () => confirm(field),
    }
  }

  function sampleValue(column: string) {
    const index = preview.headers.indexOf(column)
    return index < 0 ? undefined : preview.sampleRows.find((row) => row[index]?.trim())?.[index] ?? preview.sampleRows[0]?.[index]
  }

  function columnSelect(field: ColumnField) {
    const value = selection[field]
    const optional = field === 'currencyColumn' || field === 'debit' || field === 'credit'
    return (
      <MappingSelect
        field={field}
        label={columnLabels[field]}
        value={value}
        onChange={(next) => update(field, next)}
        example={sampleValue(value)}
        {...feedback(field)}
        options={
          <>
            <option value="">{optional ? 'No column' : 'Choose a column'}</option>
            {preview.headers.map((header) => (
              <option key={header} value={header} disabled={header !== value && columns.some((other) => other !== field && selection[other] === header)}>
                {header}
              </option>
            ))}
          </>
        }
      />
    )
  }

  const columnRow = (field: ColumnField) => (
    <div className="statement-mapping__row" key={field}>
      <label className="statement-mapping__interpretation" htmlFor={`mapping-${field}`}>{columnLabels[field]}</label>
      {columnSelect(field)}
    </div>
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inProgress.current) return
    setAttempted(true)
    setApiError('')
    const firstError = Object.keys(assessment.errors)[0]
    if (firstError) {
      setMessage('Correct the highlighted fields before importing.')
      document.getElementById(`mapping-${firstError}`)?.focus()
      return
    }
    const [firstUncertain] = assessment.uncertain
    if (firstUncertain) {
      setMessage('Confirm the highlighted fields before importing.')
      document.getElementById(`mapping-${firstUncertain}`)?.focus()
      return
    }

    setMessage('')
    setBusy(true)
    inProgress.current = true
    try {
      const transactions = await categorization.afterPendingWork(() => api.importWithMapping(file, assessment.mapping))
      if (mounted.current) {
        setResult({ source: draft.source, mapping: assessment.mapping, transactions })
        void navigate('/categorize')
      }
    } catch (error) {
      if (mounted.current) setApiError(error instanceof Error && error.message ? error.message : 'Could not import the statement. Try again.')
    } finally {
      inProgress.current = false
      if (mounted.current) setBusy(false)
    }
  }

  const activeMoneyColumns: ColumnField[] = selection.amountMode === 'amount' ? ['amount'] : ['debit', 'credit']
  const dateSample = sampleValue(selection.date)
  const parsedDate = dateSample ? parseMockDate(dateSample, selection.dateFormat) : undefined
  const dateExample = parsedDate ? dateExampleFormat.format(new Date(`${parsedDate}T00:00:00Z`)) : undefined
  return (
    <StatementReviewLayout
      title="Column mapping"
      heading="One last check."
      intro="We've identified these details for you. Change anything if needed."
    >
      <form onSubmit={(event) => { void submit(event) }}>
        <fieldset className="statement-import__panel statement-review__panel statement-mapping__panel" disabled={busy}>
          <legend className="sr-only">Statement column mapping</legend>
          <div className="statement-mapping__columns">
            <h2>What Artha understands</h2>
            <h2>Your bank statement</h2>
            {(['date', 'description'] as const).map(columnRow)}
            <label className="statement-mapping__interpretation" htmlFor="mapping-amountMode">Amount columns</label>
            <MappingSelect
              field="amountMode"
              label="Amount columns"
              value={selection.amountMode}
              onChange={(value) => update('amountMode', value)}
              {...feedback('amountMode')}
              options={<><option value="amount">Single amount</option><option value="split">Debit and credit</option></>}
            />
            {activeMoneyColumns.map(columnRow)}
          </div>
          <div className="statement-mapping__settings">
            <div>
              <label htmlFor="mapping-dateFormat">Date format</label>
              <MappingSelect
                field="dateFormat"
                label="Date format"
                value={selection.dateFormat}
                onChange={(value) => update('dateFormat', value as ColumnMapping['dateFormat'])}
                example={dateExample}
                {...feedback('dateFormat')}
                options={Object.entries(dateFormatLabels).map(([format, label]) => <option key={format} value={format}>{label}</option>)}
              />
            </div>
            <div>
              <label htmlFor="mapping-currency">Currency</label>
              <MappingSelect
                field="currency"
                label="Currency"
                value={assessment.mapping.currency}
                onChange={(value) => update('currency', value)}
                {...feedback('currency')}
                options={<><option value="">Choose a currency</option>{currencyOptions.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}</>}
              />
              <div id="mapping-currency-column-options" hidden={!showCurrencyColumn}>
                {showCurrencyColumn && (
                  <>
                    <label className="statement-mapping__currency-column" htmlFor="mapping-currencyColumn">Currency column (optional)</label>
                    {columnSelect('currencyColumn')}
                  </>
                )}
              </div>
              {!selection.currencyColumn && (
                <button
                  type="button"
                  className="statement-mapping__currency-trigger"
                  aria-controls="mapping-currency-column-options"
                  aria-expanded={showCurrencyColumn}
                  onClick={toggleCurrencyColumn}
                >
                  {showCurrencyColumn ? 'Hide currency column' : 'Use a currency column'}
                </button>
              )}
            </div>
          </div>
        </fieldset>
        <div className="statement-review__actions">
          <Link to="/preview" className="statement-review__back" aria-disabled={busy} onClick={(event) => { if (busy) event.preventDefault() }}>
            ← Back to preview
          </Link>
          <Button type="submit" className="statement-review__primary" disabled={busy}>
            Analyze my spending →
          </Button>
        </div>
        <p className="statement-review__feedback text-muted" role="status">
          {busy ? 'Importing statement…' : message}
        </p>
        <p className="statement-review__feedback is-error" role="alert">{apiError}</p>
      </form>
    </StatementReviewLayout>
  )
}
