import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Category, Goal, Transaction } from '../../types';
import { aggregate, buildPayload, findSubscriptions, r10 } from '../aggregate';
import { importWithMapping, previewImport } from '../importer';
import { parsePlan, personalize, planPrompt, insightsPrompt, monthsUntil, monthlySavingsNeeded } from '../planCore';

let n = 0;
const tx = (date: string, amount: number, merchantKey: string, category?: Category): Transaction =>
  ({ id: String(n++), date, amount, merchantKey, displayName: merchantKey, rawDescription: merchantKey.toUpperCase(), category, categorySource: category ? 'rule' : 'uncategorized' });
const goal: Goal = { kind: 'save_amount', targetAmount: 50003, targetDate: '2027-06-30' };

describe('aggregate', () => {
  const txns = [
    tx('2026-08-01', 1000, 'acme', 'income'),
    tx('2026-08-05', -300, 'landlord', 'housing'),
    tx('2026-08-10', -50, 'cafe', 'dining_delivery'),
    tx('2026-08-11', -100, 'fund', 'investments_savings'),
    tx('2026-08-12', 40, 'friend', 'transfers_people'), // money in, not income: ignored
    tx('2026-09-01', 1000, 'acme', 'income'),
    tx('2026-09-05', -300, 'landlord', 'housing'),
    tx('2026-09-07', -25, 'mystery'), // uncategorized out -> other
  ];
  const a = aggregate(txns, 'EUR');

  it('builds monthly series', () => {
    expect(a.months).toEqual(['2026-08', '2026-09']);
    expect(a.income).toEqual([1000, 1000]);
    expect(a.spendByCategory.housing).toEqual([300, 300]);
    expect(a.spendByCategory.dining_delivery).toEqual([50, 0]);
    expect(a.spendByCategory.other).toEqual([0, 25]);
    expect(a.currency).toBe('EUR');
  });

  it('savings rate counts investments as saving', () => {
    // out (excluding investments) = 300+50+300+25 = 675; in = 2000
    expect(a.savingsRate).toBeCloseTo((2000 - 675) / 2000);
  });

  it('savings rate is 0 with no income', () => {
    expect(aggregate([tx('2026-08-01', -10, 'x', 'other')], 'USD').savingsRate).toBe(0);
  });
});

describe('findSubscriptions', () => {
  it('detects monthly charges with stable amounts', () => {
    const s = findSubscriptions([
      tx('2026-08-08', -649, 'netflix', 'subscriptions'), tx('2026-09-08', -649, 'netflix', 'subscriptions'), tx('2026-10-08', -649, 'netflix', 'subscriptions'),
      tx('2026-08-12', -119, 'spotify', 'subscriptions'), tx('2026-09-12', -125, 'spotify', 'subscriptions'),
    ]);
    expect(s).toEqual({ count: 2, monthlyTotal: 649 + 122 });
  });
  it('ignores irregular gaps, varying amounts and single charges', () => {
    const s = findSubscriptions([
      tx('2026-08-01', -500, 'groceries', 'subscriptions'), tx('2026-08-09', -480, 'groceries', 'subscriptions'), // gap 8 days
      tx('2026-08-03', -100, 'fuel', 'subscriptions'), tx('2026-09-03', -200, 'fuel', 'subscriptions'),           // amount varies
      tx('2026-08-03', -99, 'once'),
    ]);
    expect(s).toEqual({ count: 0, monthlyTotal: 0 });
  });
  it('ignores uncategorized recurring charges', () => {
    expect(findSubscriptions([tx('2026-08-05', -900, 'gym'), tx('2026-09-05', -900, 'gym')]).count).toBe(0);
  });
  it('does not count rent, bills or savings as subscriptions', () => {
    const s = findSubscriptions([
      tx('2026-08-05', -28000, 'landlord', 'housing'), tx('2026-09-05', -28000, 'landlord', 'housing'),
      tx('2026-08-10', -5000, 'sip', 'investments_savings'), tx('2026-09-10', -5000, 'sip', 'investments_savings'),
    ]);
    expect(s.count).toBe(0);
  });
});

describe('buildPayload', () => {
  it('rounds every amount to the nearest 10', () => {
    const a = aggregate([tx('2026-08-01', 1234.56, 'acme', 'income'), tx('2026-08-02', -456.78, 'cafe', 'dining_delivery')], 'USD');
    const p = buildPayload(a, goal, 'en');
    expect(p.aggregates.income).toEqual([1230]);
    expect(p.aggregates.spendByCategory.dining_delivery).toEqual([460]);
    expect(p.goal.targetAmount).toBe(50000);
    expect(p.aggregates.savingsRate).toBe(0.63);
    expect(r10(15)).toBe(20);
  });
});

// The key privacy guarantee: nothing transaction-level ever appears in what the cloud sees.
describe('privacy: CloudPayload contains no transaction data', () => {
  const labels: Record<string, Category> = JSON.parse(readFileSync(resolve(__dirname, '../../../public/samples/labels.json'), 'utf8'));
  for (const f of ['india', 'us', 'uk']) {
    it(`${f}.csv`, async () => {
      const csv = readFileSync(resolve(__dirname, `../../../public/samples/${f}.csv`), 'utf8');
      const preview = await previewImport(csv);
      const txns = (await importWithMapping(csv, preview.mapping)).map((t) => ({ ...t, category: labels[t.merchantKey] }));
      const payload = buildPayload(aggregate(txns, preview.mapping.currency), goal, 'en');
      const json = JSON.stringify(payload).toLowerCase();
      const prompts = (planPrompt(payload) + insightsPrompt(payload.aggregates)).toLowerCase();
      for (const t of txns) {
        for (const s of [t.merchantKey, t.displayName, t.rawDescription]) {
          expect(json, `${f}: "${s}" leaked into payload`).not.toContain(s.toLowerCase());
          expect(prompts, `${f}: "${s}" leaked into a cloud prompt`).not.toContain(s.toLowerCase());
        }
        expect(json).not.toContain(t.date);
        expect(json).not.toContain(t.id);
      }
      // Only rounded numbers.
      const nums = JSON.stringify(payload.aggregates.spendByCategory).match(/-?\d+(\.\d+)?/g)!.map(Number);
      expect(nums.every((x) => x % 10 === 0)).toBe(true);
    });
  }
});

describe('plan parsing and personalization', () => {
  const a = aggregate([
    tx('2026-08-01', 3000, 'acme', 'income'),
    tx('2026-08-03', -200, 'swiggy', 'dining_delivery'), tx('2026-08-09', -100, 'zomato', 'dining_delivery'),
    tx('2026-09-03', -300, 'swiggy', 'dining_delivery'),
    tx('2026-08-05', -1000, 'landlord', 'housing'),
  ], 'INR');
  const p = buildPayload(a, goal, 'en');

  it('clamps monthlySaving to the category average and drops invalid actions', () => {
    const plan = parsePlan(JSON.stringify({
      summary: 'ok', feasibility: 'stretch', monthlySavingsNeeded: 1234.4,
      actions: [
        { id: 'a1', category: 'dining_delivery', title: 'Cook more', detail: 'x', monthlySaving: 9999, difficulty: 'easy' },
        { id: 'a2', category: 'not_a_category', title: 'bad', detail: 'x', monthlySaving: 1, difficulty: 'easy' },
        { id: 'a1', category: 'housing', title: 'Negotiate', detail: 'x', monthlySaving: -5, difficulty: 'weird' },
      ],
    }), p);
    expect(plan.actions).toHaveLength(2);
    expect(plan.actions[0].monthlySaving).toBe(300); // avg of [300, 300] rounded payload
    expect(plan.actions[1]).toMatchObject({ monthlySaving: 0, difficulty: 'medium' });
    expect(new Set(plan.actions.map((x) => x.id)).size).toBe(2);
    expect(plan.monthlySavingsNeeded).toBe(monthlySavingsNeeded(p)); // model's number is ignored
  });

  it('computes monthlySavingsNeeded locally', () => {
    const now = new Date('2026-11-30T00:00:00Z');
    expect(monthsUntil('2027-06-30', now)).toBe(7);
    expect(monthsUntil('2026-12-01', now)).toBe(1);
    expect(monthsUntil('2027-02-28', now)).toBe(3); // month-end: 30 Nov -> 28 Feb
    expect(monthsUntil('2027-05-30', now)).toBe(6);
    expect(monthlySavingsNeeded(p, now)).toBe(7142.86);
  });

  it('rejects a plan with no usable actions', () => {
    expect(() => parsePlan('{"summary":"x","actions":[]}', p)).toThrow();
  });

  it('personalize attaches the top local merchants per category', () => {
    const txns = [tx('2026-08-03', -200, 'swiggy', 'dining_delivery'), tx('2026-09-03', -300, 'swiggy', 'dining_delivery'), tx('2026-08-09', -100, 'zomato', 'dining_delivery')];
    const [act] = personalize({ summary: '', feasibility: 'on_track', monthlySavingsNeeded: 0, actions: [{ id: 'a1', category: 'dining_delivery', title: 't', detail: 'd', monthlySaving: 100, difficulty: 'easy' }] }, txns);
    expect(act.topMerchants).toEqual([{ displayName: 'swiggy', monthlyAverage: 250 }, { displayName: 'zomato', monthlyAverage: 50 }]);
  });
});
