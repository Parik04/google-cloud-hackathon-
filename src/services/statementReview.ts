import type { ColumnMapping, ImportPreview } from '../types.ts'
import {
  dateFormats, mapMockCsv, matchingMockHeaders, MockMappingError, mockMoneyCurrencies, parseMockDate,
} from './mockCsv.ts'
import type { Csv } from './mockCsv.ts'

const transactionColumns = ['date', 'description', 'amount', 'debit', 'credit'] as const
export type TransactionColumn = typeof transactionColumns[number]
export type ColumnField = TransactionColumn | 'currencyColumn'
export type ReviewField = ColumnField | 'amountMode' | 'dateFormat' | 'currency'

export type ReviewSelection = Record<ColumnField, string> & {
  amountMode: 'amount' | 'split'
  dateFormat: ColumnMapping['dateFormat']
  currency: string
  confirmed: Partial<Record<ReviewField, true>>
}

export const currencyCodes = Intl.supportedValuesOf('currency')
const supportedCurrencies = new Set(currencyCodes)

export function createReviewSelection(preview: ImportPreview): ReviewSelection {
  const { mapping, headers } = preview
  return {
    date: mapping.date,
    description: mapping.description,
    amount: mapping.amount ?? matchingMockHeaders(headers, 'amount')[0] ?? '',
    debit: mapping.debit ?? matchingMockHeaders(headers, 'debit')[0] ?? '',
    credit: mapping.credit ?? matchingMockHeaders(headers, 'credit')[0] ?? '',
    amountMode: !mapping.amount && (mapping.debit || mapping.credit) ? 'split' : 'amount',
    dateFormat: mapping.dateFormat,
    currency: mapping.currency,
    currencyColumn: matchingMockHeaders(headers, 'currency')[0] ?? '',
    confirmed: {},
  }
}

export function activeColumns(selection: ReviewSelection): ColumnField[] {
  return [
    'date', 'description', ...(selection.amountMode === 'amount' ? ['amount'] as const : ['debit', 'credit'] as const),
    'currencyColumn',
  ]
}

function currencyValues(csv: Csv, header: string) {
  const index = csv.headers.indexOf(header)
  return index < 0
    ? new Set<string>()
    : new Set(csv.rows.map((row) => row[index].trim().toUpperCase()).filter(Boolean))
}

export function assessStatement(csv: Csv, preview: ImportPreview, selection: ReviewSelection) {
  const { headers, rows } = csv
  const errors: Partial<Record<ReviewField, string>> = {}
  const uncertain = new Set<ReviewField>()
  const columns = activeColumns(selection)
  const confirm = (field: ReviewField) => {
    if (!selection.confirmed[field]) uncertain.add(field)
  }
  const requireColumn = (field: TransactionColumn, message: string) => {
    if (!selection[field]) {
      errors[field] = message
      confirm(field)
    }
  }

  requireColumn('date', 'Choose a transaction date column.')
  requireColumn('description', 'Choose a description column.')
  if (selection.amountMode === 'amount') {
    requireColumn('amount', 'Choose an amount column.')
  } else if (!selection.debit && !selection.credit) {
    requireColumn('debit', 'Choose a money spent or money received column.')
  }

  for (const field of columns) {
    const current = selection[field]
    if (current && !headers.includes(current)) errors[field] = 'Choose a column from this statement.'
    if (current && columns.some((other) => other !== field && selection[other] === current)) {
      errors[field] = 'This column is already used for another field.'
    }
    const role = field === 'currencyColumn' ? 'currency' : field
    if ((field !== 'currencyColumn' || current) && matchingMockHeaders(headers, role).length > 1) confirm(field)
  }
  if (matchingMockHeaders(headers, 'amount').length > 0
    && (matchingMockHeaders(headers, 'debit').length > 0 || matchingMockHeaders(headers, 'credit').length > 0)) {
    confirm('amountMode')
  }

  const dateIndex = headers.indexOf(selection.date)
  if (dateIndex >= 0) {
    const validFormats = dateFormats.filter((format) => rows.every((row) => parseMockDate(row[dateIndex], format)))
    if (!validFormats.includes(selection.dateFormat)) {
      errors.dateFormat = 'Some dates do not match this format. Choose a matching format or check the CSV.'
    } else if (!validFormats.includes('YMD') && validFormats.length > 1) {
      confirm('dateFormat')
    }
  }

  const moneyColumns = selection.amountMode === 'amount' ? [selection.amount] : [selection.debit, selection.credit]
  const symbols = mockMoneyCurrencies(csv, moneyColumns)
  const knownCurrencyColumns = matchingMockHeaders(headers, 'currency')
  const selectedCodes = currencyValues(csv, selection.currencyColumn)
  const explicitCodes = new Set(
    [...knownCurrencyColumns, selection.currencyColumn].flatMap((header) => (
      [...currencyValues(csv, header)].filter((code) => /^[A-Z]{3}$/.test(code))
    )),
  )
  if (selection.currencyColumn && (!selectedCodes.size || [...selectedCodes].some((code) => !supportedCurrencies.has(code)))) {
    errors.currencyColumn ??= 'Choose a column containing supported three-letter currency codes.'
  }
  const resolvedCurrency = selection.currencyColumn && selectedCodes.size === 1
    ? [...selectedCodes][0]
    : selection.currency
  if (explicitCodes.size > 1 || symbols.size > 1 || (
    explicitCodes.size === 1 && [...symbols].some((code) => code !== 'USD' && !explicitCodes.has(code))
  )) {
    errors.currency = 'This statement contains multiple currencies. Upload a single-currency CSV.'
  } else if (!supportedCurrencies.has(resolvedCurrency)) {
    errors.currency = 'Choose a supported statement currency.'
  } else if (!selection.currencyColumn && (
    preview.warnings.some((warning) => warning.startsWith('No currency was detected'))
    || !explicitCodes.size && (!symbols.size || symbols.has('USD'))
    || explicitCodes.size === 1 && !explicitCodes.has(resolvedCurrency)
  )) {
    confirm('currency')
  }

  const mapping: ColumnMapping = {
    date: selection.date,
    description: selection.description,
    ...(selection.amountMode === 'amount'
      ? { amount: selection.amount }
      : { debit: selection.debit || undefined, credit: selection.credit || undefined }),
    dateFormat: selection.dateFormat,
    currency: resolvedCurrency,
    source: Object.keys(selection.confirmed).length ? 'user' : preview.mapping.source,
  }

  if (!Object.keys(errors).length) {
    try {
      // Apply the same full-file rules as import without updating service state.
      mapMockCsv(csv, mapping, 0)
    } catch (error) {
      if (!(error instanceof MockMappingError)) throw error
      errors[error.field] = error.message
    }
  }
  return { errors, uncertain, mapping }
}
