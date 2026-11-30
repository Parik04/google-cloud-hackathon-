// Wires categorizeCore to the real on-device model, Remote Config and the local Dexie cache.
import { Schema } from 'firebase/ai';
import { getValue } from 'firebase/remote-config';
import { CATEGORIES, type Category, type CategorizeProgress, type Transaction } from '../types';
import { generate, getCloudCalls, onDeviceStatus } from './ai';
import { rc, boot } from './firebase';
import { db } from './store';
import { categorizeWith, type CategorizeDeps } from './categorizeCore';

const schema = Schema.object({
  properties: {
    items: Schema.array({
      items: Schema.object({ properties: { i: Schema.integer(), c: Schema.enumString({ enum: [...CATEGORIES] }) } }),
    }),
  },
});

// If the on-device structured output (responseConstraint) turns out to be unsupported, fall back to
// prompt-only JSON + validation. Still ONLY_ON_DEVICE either way.
let useSchema = true;
async function classifyOnDevice(prompt: string): Promise<string> {
  if (useSchema) {
    try {
      return (await generate('device', prompt, schema)).text;
    } catch (e) {
      if ((e as Error)?.name === 'OnDeviceUnavailableError') throw e;
      useSchema = false;
    }
  }
  return (await generate('device', prompt)).text;
}

function readRules(): Record<string, Category> {
  try {
    const raw = JSON.parse(getValue(rc, 'merchant_rules').asString()) as Record<string, string>;
    return Object.fromEntries(
      Object.entries(raw).filter(([, c]) => CATEGORIES.includes(c as Category)).map(([k, c]) => [k.toLowerCase(), c as Category]),
    );
  } catch {
    return {};
  }
}

export async function defaultDeps(): Promise<CategorizeDeps> {
  await boot();
  return {
    rules: readRules(),
    batchSize: getValue(rc, 'batch_size').asNumber() || 20,
    status: onDeviceStatus,
    classify: classifyOnDevice,
    cacheGet: () => db.merchantCache.toArray(),
    cachePut: async (entries) => {
      // Never overwrite a user correction with a model guess.
      const users = new Set((await db.merchantCache.where('key').anyOf(entries.map((e) => e.key)).toArray())
        .filter((e) => e.source === 'user').map((e) => e.key));
      await db.merchantCache.bulkPut(entries.filter((e) => !users.has(e.key)));
    },
    cloudCalls: getCloudCalls,
  };
}

/** Categorizes and stores the result locally. */
export async function categorize(txns: Transaction[], onProgress: (p: CategorizeProgress) => void): Promise<Transaction[]> {
  const out = await categorizeWith(await defaultDeps(), txns, onProgress);
  await db.transaction('rw', db.transactions, async () => {
    await db.transactions.clear();
    await db.transactions.bulkPut(out);
  });
  return out;
}

/** User correction: teaches the merchant rule locally and re-applies it to every row of that merchant. */
export async function correctCategory(txnId: string, category: Category): Promise<Transaction[]> {
  const t = await db.transactions.get(txnId);
  if (!t) throw new Error(`Transaction ${txnId} not found`);
  await db.merchantCache.put({ key: t.merchantKey, category, source: 'user' });
  await db.transactions.where('merchantKey').equals(t.merchantKey).modify({ category, categorySource: 'user' });
  return (await db.transactions.toArray()).sort((a, b) => a.date.localeCompare(b.date));
}
