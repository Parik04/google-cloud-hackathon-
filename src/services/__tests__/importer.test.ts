import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { previewImport, importWithMapping, parseAmount, parseDate } from '../importer';

const sample = (name: string) => readFileSync(resolve(__dirname, '../../../public/samples', name), 'utf8');
const labels: Record<string, string> = JSON.parse(sample('labels.json'));
const countRows = (csv: string, skip: number) => csv.trim().split('\n').length - skip;

describe('samples', () => {
  it('india.csv: HDFC-style with preamble, debit/credit, DD/MM/YY, INR', async () => {
    const csv = sample('india.csv');
    const p = await previewImport(csv);
    expect(p.mapping).toMatchObject({ date: 'Date', description: 'Narration', debit: 'Withdrawal Amt.', credit: 'Deposit Amt.', dateFormat: 'DMY', currency: 'INR', source: 'heuristic' });
    expect(p.mapping.amount).toBeUndefined();
    expect(p.warnings).toEqual([]);
    const tx = await importWithMapping(csv, p.mapping);
    expect(tx.length).toBe(countRows(csv, 5));
    const salary = tx.find((t) => t.merchantKey === 'acme tech')!;
    expect(salary.amount).toBeGreaterThan(0);
    expect(tx.find((t) => t.merchantKey === 'swiggy')!.amount).toBeLessThan(0);
  });

  it('us.csv: Chase-style signed amounts, MM/DD/YYYY, USD', async () => {
    const csv = sample('us.csv');
    const p = await previewImport(csv);
    expect(p.mapping).toMatchObject({ date: 'Posting Date', description: 'Description', amount: 'Amount', dateFormat: 'MDY', currency: 'USD' });
    const tx = await importWithMapping(csv, p.mapping);
    expect(tx.length).toBe(countRows(csv, 1));
    expect(tx.find((t) => t.merchantKey === 'acme payroll')!.amount).toBeGreaterThan(0);
    expect(tx.find((t) => t.merchantKey === 'netflix')!.amount).toBeLessThan(0);
    expect(tx.map((t) => t.date)).toEqual([...tx.map((t) => t.date)].sort());
  });

  it('uk.csv: paid out / paid in with £ values, DD/MM/YYYY, GBP', async () => {
    const csv = sample('uk.csv');
    const p = await previewImport(csv);
    expect(p.mapping).toMatchObject({ date: 'Date', description: 'Description', debit: 'Paid out', credit: 'Paid in', dateFormat: 'DMY', currency: 'GBP' });
    const tx = await importWithMapping(csv, p.mapping);
    expect(tx.length).toBe(countRows(csv, 1));
    expect(tx.find((t) => t.merchantKey === 'jane doe rent')!.amount).toBe(-1250);
  });

  it('every merchant in every sample has a label', async () => {
    for (const f of ['india.csv', 'us.csv', 'uk.csv']) {
      const csv = sample(f);
      const tx = await importWithMapping(csv, (await previewImport(csv)).mapping);
      for (const t of tx) expect(labels[t.merchantKey], `${f}: ${t.merchantKey}`).toBeDefined();
    }
  });

  it('ids are stable and unique', async () => {
    const csv = sample('us.csv');
    const m = (await previewImport(csv)).mapping;
    const a = await importWithMapping(csv, m), b = await importWithMapping(csv, m);
    expect(a.map((t) => t.id)).toEqual(b.map((t) => t.id));
    expect(new Set(a.map((t) => t.id)).size).toBe(a.length);
  });
});

describe('parsing helpers', () => {
  it('parseAmount', () => {
    expect(parseAmount('1,234.50')).toBe(1234.5);
    expect(parseAmount('£12.00')).toBe(12);
    expect(parseAmount('(45.00)')).toBe(-45);
    expect(parseAmount('-3.10')).toBe(-3.1);
    expect(parseAmount('12.00 DR')).toBe(-12);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
  it('parseDate', () => {
    expect(parseDate('05/08/26', 'DMY')).toBe('2026-08-05');
    expect(parseDate('08/05/2026', 'MDY')).toBe('2026-08-05');
    expect(parseDate('2026-08-05', 'DMY')).toBe('2026-08-05');
    expect(parseDate('05 Aug 2026', 'MDY')).toBe('2026-08-05');
    expect(parseDate('31/02/2026', 'DMY')).toBeNull();
  });
  it('warns when DMY/MDY is ambiguous', async () => {
    const csv = 'Date,Description,Amount\n01/02/2026,COFFEE SHOP,-3.50\n03/04/2026,BOOK STORE,-12.00\n05/06/2026,ACME PAYROLL,1000.00\n';
    const p = await previewImport(csv);
    expect(p.warnings.join(' ')).toMatch(/ambiguous/i);
  });
});
