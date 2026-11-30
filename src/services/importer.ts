// CSV statement importer. Everything here runs locally; the only model call is the ONLY_ON_DEVICE
// column-mapping fallback (header + 3 sample rows), loaded lazily so tests stay in Node.
import Papa from 'papaparse';
import type { ColumnMapping, ImportPreview, Transaction } from '../types';
import { merchantKey, displayName } from './normalize';

export type Source = File | string;
const readText = async (src: Source) => (typeof src === 'string' ? src : await src.text());

// ---------- low-level parsing ----------
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

/** Parse an amount like "1,234.50", "£12.00", "(45.00)", "12.00 DR". Returns null if not a number. */
export function parseAmount(raw: string | undefined): number | null {
  if (raw == null) return null;
  let s = raw.trim();
  if (!s) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1); }
  if (/\bdr\.?$/i.test(s)) { sign = -1; s = s.replace(/\bdr\.?$/i, ''); }
  s = s.replace(/\bcr\.?$/i, '');
  s = s.replace(/[\s,₹$£€¥]|INR|USD|GBP|EUR/gi, '');
  if (s.endsWith('-')) { sign = -sign; s = s.slice(0, -1); }
  if (!/^[-+]?\d*\.?\d+$/.test(s)) return null;
  return sign * parseFloat(s);
}

type DateFormat = ColumnMapping['dateFormat'];

/** Parse a date string under a given format. Returns ISO yyyy-mm-dd or null. */
export function parseDate(raw: string, fmt: DateFormat): string | null {
  const s = raw.trim().replace(/,/g, ' ');
  const parts = s.split(/[\s/\-.]+/).filter(Boolean).slice(0, 3);
  if (parts.length < 3) return null;
  let y: number, m: number, d: number;
  const mi = parts.findIndex((p) => MONTHS[p.toLowerCase().slice(0, 4)] || MONTHS[p.toLowerCase().slice(0, 3)]);
  if (mi >= 0) {
    // Month name present ("01 Aug 2026", "Aug 01 2026"): format-independent.
    m = MONTHS[parts[mi].toLowerCase().slice(0, 4)] || MONTHS[parts[mi].toLowerCase().slice(0, 3)];
    const rest = parts.filter((_, i) => i !== mi).map(Number);
    if (rest.some(Number.isNaN)) return null;
    [d, y] = rest[0] > 31 ? [rest[1], rest[0]] : [rest[0], rest[1]];
  } else {
    if (!parts.every((p) => /^\d+$/.test(p))) return null;
    const n = parts.map(Number);
    if (parts[0].length === 4) [y, m, d] = n;
    else if (fmt === 'DMY') [d, m, y] = n;
    else if (fmt === 'MDY') [m, d, y] = n;
    else return null;
  }
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // e.g. 31/02
  return dt.toISOString().slice(0, 10);
}

const looksLikeDate = (s: string) => parseDate(s, 'DMY') !== null || parseDate(s, 'MDY') !== null;
const looksLikeNumber = (s: string) => parseAmount(s) !== null && /\d/.test(s);
const nonEmpty = (r: string[]) => r.filter((c) => c.trim() !== '');

function isDataRow(r: string[] | undefined) {
  if (!r || nonEmpty(r).length < 3) return false;
  const di = r.findIndex(looksLikeDate);
  return di >= 0 && r.some((c, i) => i !== di && !looksLikeDate(c) && looksLikeNumber(c));
}
const isHeaderRow = (r: string[] | undefined) => !!r && nonEmpty(r).length >= 3 && !r.some(looksLikeDate) && !r.some(looksLikeNumber);

interface Table { preamble: string[][]; headers: string[]; rows: string[][] }

function parseTable(text: string): Table {
  const all = (Papa.parse<string[]>(text.replace(/^﻿/, ''), { header: false, skipEmptyLines: true }).data)
    .map((r) => r.map((c) => (c ?? '').trim()));
  let h = -1;
  for (let i = 0; i < Math.min(all.length - 1, 60); i++) {
    // header = a header-like row followed (possibly after a separator line) by a data row
    if (isHeaderRow(all[i]) && (isDataRow(all[i + 1]) || isDataRow(all[i + 2]))) { h = i; break; }
  }
  if (h < 0) {
    // No header: synthesize column names from the first data row.
    const first = all.findIndex(isDataRow);
    if (first < 0) throw new Error('Could not find any transactions in this file.');
    return { preamble: all.slice(0, first), headers: all[first].map((_, i) => `Column ${i + 1}`), rows: all.slice(first) };
  }
  return { preamble: all.slice(0, h), headers: all[h], rows: all.slice(h + 1) };
}

// ---------- column mapping ----------
const ROLE_PATTERNS: Record<'date' | 'description' | 'amount' | 'debit' | 'credit', RegExp[]> = {
  date: [/^(txn |transaction |trans\.? |posting |booking )?date$/i, /^(date|dt)\b/i, /date/i],
  description: [/description/i, /narration/i, /particulars/i, /payee|merchant|memo/i, /^(transaction )?details$/i, /reference|remarks/i],
  amount: [/^(transaction )?amount( \(.*\))?$/i, /^amt\.?$/i, /amount/i],
  debit: [/withdrawal|debit|paid out|money out|^dr\.?$|spent|out$/i],
  credit: [/deposit|credit|paid in|money in|^cr\.?$|received|in$/i],
};
const EXCLUDE = /balance|value d|ref|chq|cheque|slip|type|category|status/i;

function findCol(headers: string[], role: keyof typeof ROLE_PATTERNS, taken: Set<number>, rows: string[][]) {
  for (const re of ROLE_PATTERNS[role]) {
    const i = headers.findIndex((h, idx) => !taken.has(idx) && re.test(h) && !(role !== 'description' && role !== 'date' && EXCLUDE.test(h))
      && !(role === 'date' && /value/i.test(h)) && !(role === 'description' && distinct(rows, idx) < 3));
    if (i >= 0) return i;
  }
  return -1;
}
const distinct = (rows: string[][], i: number) => new Set(rows.slice(0, 50).map((r) => r[i])).size;

function guessDateFormat(dates: string[]): { fmt: DateFormat; warning?: string } {
  const today = new Date().toISOString().slice(0, 10);
  const ok = (fmt: DateFormat) => dates.every((d) => { const p = parseDate(d, fmt); return p !== null && p <= today; });
  if (dates.length && dates.every((d) => /^\d{4}/.test(d.trim()))) return { fmt: 'YMD' };
  const dmy = ok('DMY'), mdy = ok('MDY');
  if (dmy && !mdy) return { fmt: 'DMY' };
  if (mdy && !dmy) return { fmt: 'MDY' };
  const preferMdy = typeof navigator !== 'undefined' && /^en-US/i.test(navigator.language);
  const fmt: DateFormat = preferMdy ? 'MDY' : 'DMY';
  if (dmy && mdy) return { fmt, warning: `Dates are ambiguous (every day is 12 or less). Assumed ${fmt}; please confirm.` };
  return { fmt, warning: 'Some dates could not be parsed; please check the date column and format.' };
}

function guessCurrency(t: Table, mapping: Partial<ColumnMapping>): string {
  const hay = [...t.preamble.flat(), ...t.headers, ...t.rows.slice(0, 30).flatMap((r) => [
    r[t.headers.indexOf(mapping.amount ?? '')], r[t.headers.indexOf(mapping.debit ?? '')], r[t.headers.indexOf(mapping.credit ?? '')]])].join(' ');
  if (/₹|\bINR\b|\bRs\.?\s?\d/i.test(hay)) return 'INR';
  if (/£|\bGBP\b/.test(hay)) return 'GBP';
  if (/€|\bEUR\b/.test(hay)) return 'EUR';
  if (/\bUSD\b|US\$|\$/.test(hay)) return 'USD';
  const code = hay.match(/\b(AUD|CAD|SGD|AED|JPY|CHF|NZD|ZAR)\b/);
  if (code) return code[1];
  if (mapping.dateFormat === 'MDY') return 'USD';
  const loc = typeof navigator !== 'undefined' ? navigator.language : 'en-US';
  const region = loc.split('-')[1]?.toUpperCase();
  return ({ IN: 'INR', GB: 'GBP', US: 'USD', IE: 'EUR', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', AU: 'AUD', CA: 'CAD', SG: 'SGD' } as Record<string, string>)[region ?? ''] ?? 'USD';
}

/** Ask the on-device model to name the columns. Never falls back to cloud. */
async function deviceMapping(headers: string[], sample: string[][]): Promise<Partial<ColumnMapping> | null> {
  try {
    const { generate } = await import('./ai');
    const { Schema } = await import('firebase/ai');
    const col = Schema.enumString({ enum: [...headers, 'none'] });
    const schema = Schema.object({ properties: { date: col, description: col, amount: col, debit: col, credit: col } });
    const prompt = `This is the header and 3 rows of a bank statement CSV. Which column holds each role?
Use "amount" for a single signed amount column, or "debit"/"credit" for separate money-out/money-in columns; use "none" when absent.
Reply with JSON {"date","description","amount","debit","credit"} using the exact column names.
${[headers, ...sample.slice(0, 3)].map((r) => r.join(' | ')).join('\n')}`;
    const { text } = await generate('device', prompt, schema);
    const j = JSON.parse(text) as Record<string, string>;
    const valid = (k: string) => (j[k] && j[k] !== 'none' && headers.includes(j[k]) ? j[k] : undefined);
    return { date: valid('date'), description: valid('description'), amount: valid('amount'), debit: valid('debit'), credit: valid('credit') };
  } catch {
    return null;
  }
}

const isComplete = (m: Partial<ColumnMapping>) => !!(m.date && m.description && (m.amount || (m.debit && m.credit)));

// ---------- public API ----------
/** Header + transaction rows (preamble and separator lines removed), each row padded/trimmed to the header. */
export async function readTable(src: Source): Promise<{ headers: string[]; rows: string[][] }> {
  const t = parseTable(await readText(src));
  const n = t.headers.length;
  const rows = t.rows.filter(isDataRow).map((r) => Array.from({ length: n }, (_, i) => r[i] ?? ''));
  return { headers: t.headers, rows };
}

export async function previewImport(src: Source): Promise<ImportPreview> {
  const t = parseTable(await readText(src));
  const warnings: string[] = [];
  const dataRows = t.rows.filter(isDataRow);
  const taken = new Set<number>();
  const pickCol = (role: keyof typeof ROLE_PATTERNS) => {
    const i = findCol(t.headers, role, taken, dataRows);
    if (i >= 0) taken.add(i);
    return i >= 0 ? t.headers[i] : undefined;
  };
  let m: Partial<ColumnMapping> = { date: pickCol('date'), description: pickCol('description'), amount: pickCol('amount') };
  if (!m.amount) { m.debit = pickCol('debit'); m.credit = pickCol('credit'); }
  m.source = 'heuristic';

  if (!isComplete(m)) {
    const dev = await deviceMapping(t.headers, dataRows);
    if (dev && isComplete(dev)) m = { ...dev, source: 'on_device' };
    else {
      warnings.push('Could not detect every column automatically. Please choose them below.');
      m.date ??= t.headers[dataRows[0]?.findIndex(looksLikeDate) ?? 0];
      m.description ??= t.headers.find((h) => h !== m.date) ?? t.headers[0];
      if (!m.amount && !(m.debit && m.credit)) m.amount = t.headers[dataRows[0]?.findIndex((c, i) => looksLikeNumber(c) && t.headers[i] !== m.date) ?? 0];
    }
  }

  const dIdx = t.headers.indexOf(m.date!);
  const { fmt, warning } = guessDateFormat(dataRows.map((r) => r[dIdx]).filter(Boolean));
  if (warning) warnings.push(warning);
  m.dateFormat = fmt;
  m.currency = guessCurrency(t, m);

  return { headers: t.headers, sampleRows: dataRows.slice(0, 5), mapping: m as ColumnMapping, warnings };
}

/** FNV-1a, hex. Stable across runs. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export async function importWithMapping(src: Source, mapping: ColumnMapping): Promise<Transaction[]> {
  const t = parseTable(await readText(src));
  const col = (name?: string) => (name ? t.headers.indexOf(name) : -1);
  const [di, si, ai, dbi, cri] = [col(mapping.date), col(mapping.description), col(mapping.amount), col(mapping.debit), col(mapping.credit)];
  if (di < 0 || si < 0 || (ai < 0 && dbi < 0 && cri < 0)) throw new Error('Mapping does not match the file columns.');

  const out: Transaction[] = [];
  t.rows.forEach((r, index) => {
    const date = parseDate(r[di] ?? '', mapping.dateFormat);
    const desc = (r[si] ?? '').replace(/\s+/g, ' ').trim();
    let amount: number | null;
    if (ai >= 0) amount = parseAmount(r[ai]);
    else {
      const debit = Math.abs(parseAmount(r[dbi]) ?? 0), credit = Math.abs(parseAmount(r[cri]) ?? 0);
      amount = debit || credit ? credit - debit : null;
    }
    if (!date || !desc || amount === null || amount === 0) return;
    amount = Math.round(amount * 100) / 100;
    const key = merchantKey(desc);
    out.push({
      id: hash(`${date}|${desc}|${amount}|${index}`),
      date, rawDescription: desc, merchantKey: key, displayName: displayName(key), amount,
      categorySource: 'uncategorized',
    });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
