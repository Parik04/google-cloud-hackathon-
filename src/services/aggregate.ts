// Turns local transactions into monthly category totals. buildPayload() makes the Privacy Receipt:
// the ONLY thing that may ever be sent to a cloud model (rounded aggregates + goal + language).
import type { Aggregates, Category, CloudPayload, Goal, Transaction } from '../types';

const month = (d: string) => d.slice(0, 7);
const r2 = (n: number) => Math.round(n * 100) / 100;
export const r10 = (n: number) => Math.round(n / 10) * 10;

/**
 * - income: rows categorized 'income' with money in.
 * - spendByCategory: money out per category per month (positive). Uncategorized money out goes to 'other'
 *   so totals stay honest. Money in that isn't income (refunds, friends paying back) is ignored.
 * - savingsRate: (income - spending) / income, where moving money into investments_savings counts as saving.
 */
export function aggregate(txns: Transaction[], currency: string): Aggregates {
  const months = [...new Set(txns.map((t) => month(t.date)))].sort();
  const idx = (d: string) => months.indexOf(month(d));
  const income = months.map(() => 0);
  const spend: Partial<Record<Category, number[]>> = {};
  for (const t of txns) {
    if (t.amount > 0) {
      if (t.category === 'income') income[idx(t.date)] += t.amount;
      continue;
    }
    const c: Category = t.category ?? 'other';
    (spend[c] ??= months.map(() => 0))[idx(t.date)] += -t.amount;
  }
  for (const k of Object.keys(spend) as Category[]) spend[k] = spend[k]!.map(r2);
  const totalIn = income.reduce((a, b) => a + b, 0);
  const totalOut = (Object.entries(spend) as [Category, number[]][])
    .filter(([c]) => c !== 'investments_savings')
    .reduce((a, [, v]) => a + v.reduce((x, y) => x + y, 0), 0);
  return {
    currency,
    months,
    income: income.map(r2),
    spendByCategory: spend,
    savingsRate: totalIn ? Math.max(-1, Math.min(1, (totalIn - totalOut) / totalIn)) : 0,
    subscriptions: findSubscriptions(txns),
  };
}

// Recurring, but not "subscriptions": rent, bills, savings, people, fees.
const NOT_SUBSCRIPTIONS = new Set<Category>(['housing', 'utilities_bills', 'investments_savings', 'transfers_people', 'fees_interest', 'income']);

/** Same merchant, 2+ charges, every gap 25–35 days, every amount within 10% of the average. */
export function findSubscriptions(txns: Transaction[]): { count: number; monthlyTotal: number } {
  const byKey = new Map<string, Transaction[]>();
  for (const t of txns) {
    if (t.amount < 0 && !(t.category && NOT_SUBSCRIPTIONS.has(t.category))) byKey.set(t.merchantKey, [...(byKey.get(t.merchantKey) ?? []), t]);
  }
  let count = 0, total = 0;
  for (const list of byKey.values()) {
    if (list.length < 2) continue;
    const s = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const gaps = s.slice(1).map((t, i) => (Date.parse(t.date) - Date.parse(s[i].date)) / 864e5);
    const amts = s.map((t) => -t.amount);
    const avg = amts.reduce((a, b) => a + b, 0) / amts.length;
    if (gaps.every((g) => g >= 25 && g <= 35) && amts.every((a) => Math.abs(a - avg) <= 0.1 * avg)) {
      count++;
      total += avg;
    }
  }
  return { count, monthlyTotal: r2(total) };
}

/** Rounds every amount to the nearest 10 (and the savings rate to 2 decimals). */
export function roundAggregates(a: Aggregates): Aggregates {
  const round = (xs: number[]) => xs.map(r10);
  return {
    currency: a.currency,
    months: [...a.months],
    income: round(a.income),
    spendByCategory: Object.fromEntries(
      Object.entries(a.spendByCategory).map(([k, v]) => [k, round(v ?? [])]),
    ) as Partial<Record<Category, number[]>>,
    savingsRate: Math.round(a.savingsRate * 100) / 100,
    subscriptions: { count: a.subscriptions.count, monthlyTotal: r10(a.subscriptions.monthlyTotal) },
  };
}

/** The Privacy Receipt. Every amount rounded to the nearest 10; no merchants, names, dates or rows. */
export function buildPayload(a: Aggregates, goal: Goal, outputLanguage: string): CloudPayload {
  return {
    aggregates: roundAggregates(a),
    goal: { kind: goal.kind, targetAmount: r10(goal.targetAmount), targetDate: goal.targetDate },
    outputLanguage,
  };
}

/** Average monthly spend per category (used to cap plan savings). */
export function averageSpend(a: Aggregates): Partial<Record<Category, number>> {
  const n = Math.max(1, a.months.length);
  return Object.fromEntries(
    Object.entries(a.spendByCategory).map(([k, v]) => [k, (v ?? []).reduce((x, y) => x + y, 0) / n]),
  ) as Partial<Record<Category, number>>;
}
