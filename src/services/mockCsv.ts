import type { ColumnMapping, ImportPreview, Transaction } from '../types.ts'

const headerNames = {
  date: /^(?:date|(?:transaction|txn|posting|value|posted|booking) date)$/,
  description: /^(?:description|transaction description|narration|particulars|merchant|details|memo|payee)$/,
  amount: /^(?:(?:transaction|txn|signed|net) )?amount$/,
  debit: /^(?:debit(?: amount)?|withdrawals?(?: amount)?|paid out|money out|dr)$/,
  credit: /^(?:credit(?: amount)?|deposits?(?: amount)?|paid in|money in|cr)$/,
  currency: /^(?:currency|currency code|ccy)$/,
}

export const dateFormats = ['DMY', 'MDY', 'YMD'] as const
const currencySymbols: Record<string, string> = { '₹': 'INR', '$': 'USD', '£': 'GBP', '€': 'EUR' }
type DateFormat = ColumnMapping['dateFormat']
export type Csv = { headers: string[]; rows: string[][] }

export class MockMappingError extends Error {
  readonly field: 'dateFormat' | 'description' | 'amount' | 'debit' | 'credit' | 'currency'

  constructor(field: MockMappingError['field'], message: string) {
    super(message)
    this.field = field
  }
}

function readRows(text: string, delimiter: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closedQuote = false

  function endField() {
    row.push(closedQuote ? field : field.trim())
    field = ''
    closedQuote = false
  }

  function endRow() {
    endField()
    if (row.some((cell) => cell.trim())) rows.push(row)
    row = []
  }

  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"'
        index++
      } else if (character === '"') {
        quoted = false
        closedQuote = true
      } else {
        field += character
      }
    } else if (character === delimiter) {
      endField()
    } else if (character === '\n' || character === '\r') {
      endRow()
      if (character === '\r' && text[index + 1] === '\n') index++
    } else if (closedQuote) {
      if (character !== ' ' && character !== '\t') throw new Error('Unexpected text after a quoted CSV field.')
    } else if (character === '"') {
      if (field.trim()) throw new Error('A CSV quote must start at the beginning of a field.')
      field = ''
      quoted = true
    } else {
      field += character
    }
  }

  if (quoted) throw new Error('The CSV contains an unclosed quote.')
  if (row.length || field.length || closedQuote) endRow()
  return rows
}

function detectDelimiter(text: string) {
  let delimiter = ','
  let cellCount = 0
  const header = text.trimStart().split(/\r?\n|\r/, 1)[0]
  for (const candidate of [',', ';', '\t']) {
    try {
      const count = readRows(header, candidate)[0]?.length ?? 0
      if (count > cellCount) {
        delimiter = candidate
        cellCount = count
      }
    } catch {
      // A quoted field can be invalid when interpreted with the wrong delimiter.
    }
  }
  return delimiter
}

export async function readMockCsv(file: File): Promise<Csv> {
  const text = (await file.text()).replace(/^\uFEFF/, '')
  const [header, ...rows] = readRows(text, detectDelimiter(text))
  if (!header || rows.length === 0) throw new Error('Choose a CSV with a header and at least one transaction.')

  const headers = header.map((name) => name.trim())
  if (headers.some((name) => !name) || new Set(headers.map((name) => name.toLowerCase())).size !== headers.length) {
    throw new Error('CSV column names must be non-empty and unique.')
  }
  const malformed = rows.findIndex((row) => row.length !== headers.length)
  if (malformed >= 0) throw new Error(`CSV data row ${malformed + 1} has a different number of fields than the header.`)
  return { headers, rows }
}

export function matchingMockHeaders(headers: string[], role: keyof typeof headerNames) {
  return headers.filter((header) => headerNames[role].test(header.toLowerCase().replace(/[_-]+/g, ' ')))
}

function findHeader(headers: string[], role: keyof typeof headerNames) {
  return matchingMockHeaders(headers, role)[0]
}

export function parseMockDate(text: string, format: DateFormat) {
  const input = text.trim()
  let year: string
  let month: string
  let day: string
  const yearFirst = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(input)

  if (yearFirst) {
    [, year, month, day] = yearFirst
  } else {
    const dayOrMonthFirst = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(input)
    if (!dayOrMonthFirst || format === 'YMD') return undefined
    const [, first, second, last] = dayOrMonthFirst
    year = last.length === 2 ? `20${last}` : last // two-digit years, e.g. HDFC "01/08/26"
    month = format === 'DMY' ? second : first
    day = format === 'DMY' ? first : second
  }

  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : undefined
}

function detectCurrency({ headers, rows }: Csv, moneyHeaders: (string | undefined)[]) {
  const currencyIndex = headers.indexOf(findHeader(headers, 'currency') ?? '')
  const explicit = new Set(
    rows.map((row) => row[currencyIndex]?.trim().toUpperCase()).filter((code) => /^[A-Z]{3}$/.test(code ?? '')),
  )
  if (explicit.size > 0) return explicit

  return mockMoneyCurrencies({ headers, rows }, moneyHeaders)
}

export function mockMoneyCurrencies({ headers, rows }: Csv, moneyHeaders: (string | undefined)[]) {
  const symbols = new Set<string>()
  for (const header of moneyHeaders) {
    if (!header) continue
    const index = headers.indexOf(header)
    for (const row of rows) {
      const symbol = /[₹$£€]/.exec(row[index])?.[0]
      if (symbol) symbols.add(currencySymbols[symbol])
    }
  }
  return symbols
}

export function previewMockCsv(csv: Csv): ImportPreview {
  const { headers, rows } = csv
  const date = findHeader(headers, 'date') ?? ''
  const description = findHeader(headers, 'description') ?? ''
  const amount = findHeader(headers, 'amount')
  const debit = amount ? undefined : findHeader(headers, 'debit')
  const credit = amount ? undefined : findHeader(headers, 'credit')
  const warnings: string[] = []

  if (!date || !description || (!amount && !debit && !credit)) {
    warnings.push('Select a date, description, and amount or debit/credit column before importing.')
  }

  const dates = date ? rows.map((row) => row[headers.indexOf(date)]) : []
  const formats = dates.length ? dateFormats.filter((format) => dates.every((value) => parseMockDate(value, format))) : []
  const dateFormat = formats.includes('YMD') ? 'YMD' : formats[0] ?? 'DMY'
  if (dates.length && !formats.length) warnings.push('Some dates are invalid or use inconsistent formats.')
  if (dateFormat !== 'YMD' && formats.length > 1) warnings.push('Dates could be day-first or month-first. Check the date format.')

  const currencies = detectCurrency(csv, [amount, debit, credit])
  if (currencies.size > 1) warnings.push('This statement appears to contain multiple currencies.')
  if (!currencies.size) warnings.push('No currency was detected. INR is selected by default.')

  return {
    headers,
    sampleRows: rows.slice(0, 5),
    mapping: {
      date,
      description,
      ...(amount ? { amount } : { ...(debit && { debit }), ...(credit && { credit }) }),
      dateFormat,
      currency: currencies.values().next().value ?? 'INR',
      source: 'heuristic',
    },
    warnings,
  }
}

function parseAmount(text: string) {
  let value = text.trim()
  const direction = /\s*(CR|DR)$/i.exec(value)?.[1].toUpperCase()
  if (direction) value = value.slice(0, -2).trim()
  const parenthesized = value.startsWith('(') && value.endsWith(')')
  if (parenthesized) value = value.slice(1, -1).trim()
  value = value.replace(/^([+-]?)\s*[₹$£€]\s*/, '$1').replace(/\s*[₹$£€]$/, '').trim()
  const match = /^([+-]?)(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.(\d{1,2}))?$/.exec(value)
  if (!match) return undefined
  const [, sign, whole, decimal = ''] = match
  if (((sign || parenthesized) && direction) || (sign && parenthesized)) return undefined
  const minor = Number(whole.replaceAll(',', '')) * 100 + Number(decimal.padEnd(2, '0'))
  if (!Number.isSafeInteger(minor)) return undefined
  return (sign === '-' || parenthesized || direction === 'DR' ? -minor : minor) / 100
}

export function mockMerchantKey(description: string) {
  return description.toLowerCase()
    .replace(/^(?:upi|neft|imps|pos|ach|card|autopay)\b[\s/:-]*/i, '')
    .replace(/\b(?:ref[\s:-]*)?\d{5,}\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ') || 'unknown'
}

export function mapMockCsv(csv: Csv, mapping: ColumnMapping, statementId: number): Transaction[] {
  const { headers, rows } = csv
  const { date, description, amount, debit, credit, dateFormat, currency } = mapping
  if (!date || !description || (!amount && !debit && !credit) || (amount && (debit || credit))) {
    throw new Error('Map date and description and choose either amount or debit/credit columns.')
  }
  const selected = [date, description, amount, debit, credit].filter((header): header is string => Boolean(header))
  if (new Set(selected).size !== selected.length || selected.some((header) => !headers.includes(header))) {
    throw new Error('Map each role to a different, existing CSV column.')
  }
  if (!dateFormats.includes(dateFormat)) throw new Error('Choose a valid date format.')
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Enter a three-letter currency code such as INR.')
  if (detectCurrency(csv, [amount, debit, credit]).size > 1) {
    throw new MockMappingError('currency', 'The mock supports one currency per statement.')
  }

  const dateIndex = headers.indexOf(date)
  const descriptionIndex = headers.indexOf(description)
  const amountIndex = headers.indexOf(amount ?? '')
  const debitIndex = headers.indexOf(debit ?? '')
  const creditIndex = headers.indexOf(credit ?? '')

  return rows.map((row, index) => {
    const rowLabel = `CSV data row ${index + 1}`
    const isoDate = parseMockDate(row[dateIndex], dateFormat)
    const rawDescription = row[descriptionIndex].trim()
    if (!isoDate) throw new MockMappingError('dateFormat', `${rowLabel} has an invalid date for the selected format.`)
    if (!rawDescription) throw new MockMappingError('description', `${rowLabel} is missing a description.`)

    let value: number | undefined
    if (amountIndex >= 0) {
      value = parseAmount(row[amountIndex])
    } else {
      const debitText = row[debitIndex]?.trim()
      const creditText = row[creditIndex]?.trim()
      const out = debitText ? parseAmount(debitText) : 0
      const incoming = creditText ? parseAmount(creditText) : 0
      if ((debitText || creditText) && out !== undefined && incoming !== undefined && out >= 0 && incoming >= 0 && !(out && incoming)) {
        value = incoming - out
      }
    }
    if (value === undefined) {
      throw new MockMappingError(amount ? 'amount' : debit ? 'debit' : 'credit', `${rowLabel} has an invalid amount or debit/credit pair.`)
    }

    return {
      id: `mock-${statementId}-${index + 1}`,
      date: isoDate,
      rawDescription,
      merchantKey: mockMerchantKey(rawDescription),
      displayName: rawDescription.replace(/^(?:upi|neft|imps|pos|ach|card|autopay)\b[\s/:-]*/i, '').trim() || rawDescription,
      amount: value || 0,
      categorySource: 'uncategorized',
    }
  })
}
