import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Category, CategorizeProgress, OnDeviceStatus, Transaction } from '../../types';
import { categorizeWith, matchRule, parseReply, type CategorizeDeps } from '../categorizeCore';
import type { CacheEntry } from '../store';
import { importWithMapping, previewImport } from '../importer';

const RULES: Record<string, Category> = { swiggy: 'dining_delivery', uber: 'transport', 'uber eats': 'dining_delivery', netflix: 'subscriptions' };

const tx = (merchantKey: string, amount = -10, i = 0): Transaction =>
  ({ id: `${merchantKey}-${i}`, date: '2026-08-01', rawDescription: merchantKey.toUpperCase(), merchantKey, displayName: merchantKey, amount, categorySource: 'uncategorized' });

/** Fake on-device model: answers from a lookup, records every prompt it saw. */
function deps(over: Partial<CategorizeDeps> & { answers?: Record<string, Category>; status?: () => Promise<OnDeviceStatus> } = {}) {
  const store: CacheEntry[] = [];
  const prompts: string[] = [];
  const answers = over.answers ?? {};
  const d: CategorizeDeps = {
    rules: RULES,
    batchSize: 2,
    status: async () => 'available',
    classify: async (prompt) => {
      prompts.push(prompt);
      const lines = prompt.split('\n').filter((l) => /^\d+ \| /.test(l));
      return JSON.stringify({ items: lines.map((l) => { const [i, key] = l.split(' | '); return { i: Number(i), c: answers[key] ?? 'other' }; }) });
    },
    cacheGet: async () => store,
    cachePut: async (e) => { store.push(...e); },
    cloudCalls: () => 0,
    ...over,
  };
  return { d, store, prompts };
}

describe('categorizeWith', () => {
  it('uses rules first, model for the rest, one prompt per unique merchant batch', async () => {
    const { d, prompts, store } = deps({ answers: { 'priya nair': 'transfers_people', 'dmart avenue': 'groceries', 'acme tech': 'income' } });
    const input = [tx('swiggy'), tx('swiggy', -20, 1), tx('uber eats'), tx('priya nair'), tx('dmart avenue'), tx('acme tech', 5000)];
    const out = await categorizeWith(d, input, () => {});
    expect(out.map((t) => [t.merchantKey, t.category, t.categorySource])).toEqual([
      ['swiggy', 'dining_delivery', 'rule'], ['swiggy', 'dining_delivery', 'rule'], ['uber eats', 'dining_delivery', 'rule'],
      ['priya nair', 'transfers_people', 'on_device'], ['dmart avenue', 'groceries', 'on_device'], ['acme tech', 'income', 'on_device'],
    ]);
    expect(prompts).toHaveLength(2); // 3 unknown merchants, batch size 2
    expect(prompts[1]).toContain('0 | acme tech | in');
    expect(store.map((s) => s.key).sort()).toEqual(['acme tech', 'dmart avenue', 'priya nair']);
  });

  it('cache beats rules, user corrections are reported as user', async () => {
    const { d, prompts } = deps({ cacheGet: async () => [{ key: 'swiggy', category: 'groceries', source: 'user' }, { key: 'zz cafe', category: 'dining_delivery', source: 'on_device' }] });
    const out = await categorizeWith(d, [tx('swiggy'), tx('zz cafe')], () => {});
    expect(out.map((t) => [t.category, t.categorySource])).toEqual([['groceries', 'user'], ['dining_delivery', 'cache']]);
    expect(prompts).toHaveLength(0);
  });

  it('model unavailable: rules only, the rest stays uncategorized, model never called', async () => {
    const { d, prompts } = deps({ status: async () => 'unavailable' });
    const progress: CategorizeProgress[] = [];
    const out = await categorizeWith(d, [tx('swiggy'), tx('mystery shop')], (p) => progress.push(p));
    expect(out[1]).toMatchObject({ category: undefined, categorySource: 'uncategorized' });
    expect(prompts).toHaveLength(0);
    const last = progress.at(-1)!;
    expect(last).toMatchObject({ done: 2, total: 2, cloudCalls: 0 });
    expect(last.bySource).toMatchObject({ rule: 1, uncategorized: 1 });
  });

  it('retries a bad batch once, then leaves it uncategorized and does not cache it', async () => {
    let calls = 0;
    const { d, store } = deps({ classify: async () => { calls++; return 'not json'; } });
    const out = await categorizeWith(d, [tx('mystery shop')], () => {});
    expect(calls).toBe(2);
    expect(out[0].categorySource).toBe('uncategorized');
    expect(store).toHaveLength(0);
  });

  it('rejects categories outside CATEGORIES', async () => {
    const { d } = deps({ classify: async () => '{"items":[{"i":0,"c":"food"}]}' });
    const out = await categorizeWith(d, [tx('mystery shop')], () => {});
    expect(out[0].categorySource).toBe('uncategorized');
  });

  it('stops calling the model once it reports unavailable mid-run', async () => {
    let calls = 0;
    const err = Object.assign(new Error('gone'), { name: 'OnDeviceUnavailableError' });
    const { d } = deps({ batchSize: 1, classify: async () => { calls++; throw err; } });
    await categorizeWith(d, [tx('a shop'), tx('b shop'), tx('c shop')], () => {});
    expect(calls).toBe(1);
  });

  it('progress reaches total and reports latest rows per batch', async () => {
    const { d } = deps();
    const progress: CategorizeProgress[] = [];
    await categorizeWith(d, [tx('a shop'), tx('b shop'), tx('c shop'), tx('a shop', -5, 1)], (p) => progress.push(p));
    expect(progress.map((p) => p.done)).toEqual([0, 3, 4]);
    expect(progress[2].latest.map((t) => t.merchantKey)).toEqual(['c shop']);
  });
});

describe('built-in income rule', () => {
  it('marks salary/payroll money-in as income without the model', async () => {
    const { d, prompts } = deps({ status: async () => 'unavailable' });
    const salary = { ...tx('acme tech', 95000), rawDescription: 'NEFT CR-ACME TECH PVT LTD-SALARY AUG' };
    const refund = { ...tx('acme tech refund', 500), rawDescription: 'REFUND ACME TECH' };
    const out = await categorizeWith(d, [salary, refund], () => {});
    expect(out.map((t) => [t.category, t.categorySource])).toEqual([['income', 'rule'], [undefined, 'uncategorized']]);
    expect(prompts).toHaveLength(0);
  });
});

describe('helpers', () => {
  it('matchRule prefers the longest whole-word rule', () => {
    expect(matchRule('uber eats', RULES)).toBe('dining_delivery');
    expect(matchRule('uber trip', RULES)).toBe('transport');
    expect(matchRule('suberb', RULES)).toBeUndefined();
  });
  it('parseReply tolerates fences and drops invalid items', () => {
    const m = parseReply('```json\n{"items":[{"i":0,"c":"groceries"},{"i":5,"c":"health"},{"i":1,"c":"nope"}]}\n```', 2)!;
    expect([...m]).toEqual([[0, 'groceries']]);
    expect(parseReply('garbage', 1)).toBeNull();
  });
});

describe('samples with default rules and no model', () => {
  it('leaves the non-rule merchants for the model (>= 40%)', async () => {
    const rules: Record<string, Category> = { swiggy: 'dining_delivery', zomato: 'dining_delivery', 'uber eats': 'dining_delivery', doordash: 'dining_delivery', deliveroo: 'dining_delivery', netflix: 'subscriptions', spotify: 'subscriptions', uber: 'transport', lyft: 'transport', tfl: 'transport', amazon: 'shopping', tesco: 'groceries', walmart: 'groceries', bigbasket: 'groceries', blinkit: 'groceries' };
    const labels: Record<string, Category> = JSON.parse(readFileSync(resolve(__dirname, '../../../public/samples/labels.json'), 'utf8'));
    for (const f of ['india', 'us', 'uk']) {
      const csv = readFileSync(resolve(__dirname, `../../../public/samples/${f}.csv`), 'utf8');
      const txns = await importWithMapping(csv, (await previewImport(csv)).mapping);
      const { d } = deps({ rules, status: async () => 'unavailable' });
      const out = await categorizeWith(d, txns, () => {});
      const keys = [...new Set(out.map((t) => t.merchantKey))];
      const ruled = out.filter((t) => t.categorySource === 'rule');
      for (const t of ruled) expect(t.category, t.merchantKey).toBe(labels[t.merchantKey]); // default rules are correct
      const unresolved = keys.filter((k) => out.find((t) => t.merchantKey === k)!.categorySource === 'uncategorized');
      expect(unresolved.length / keys.length).toBeGreaterThanOrEqual(0.4);
    }
  });
});
