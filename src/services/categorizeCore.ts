// Pure categorization logic (no Firebase / IndexedDB imports) so it can be unit-tested in Node.
// Priority: user correction > cache > rule > on-device model. The model is ONLY on-device; if it is not
// available, unresolved merchants stay 'uncategorized'. Nothing here ever calls the cloud.
import { CATEGORIES, type Category, type CategorizeProgress, type CategorySource, type OnDeviceStatus, type Transaction } from '../types';
import type { CacheEntry } from './store';

export interface CategorizeDeps {
  rules: Record<string, Category>;
  batchSize: number;
  status: () => Promise<OnDeviceStatus>;
  /** Sends the prompt to the ON-DEVICE model and returns its raw text. */
  classify: (prompt: string) => Promise<string>;
  cacheGet: () => Promise<CacheEntry[]>;
  cachePut: (entries: CacheEntry[]) => Promise<void>;
  cloudCalls: () => number;
}

export const GUIDE = `You sort bank transactions into budget categories. Each line is "index | merchant | in/out".
"out" means money left the account, "in" means money arrived.
Categories:
- housing: rent, mortgage, landlord, property management, maintenance/society charges.
- groceries: supermarkets, grocery stores, grocery delivery apps, local kirana stores.
- dining_delivery: restaurants, cafes, coffee shops, fast food, food delivery apps.
- transport: taxis, ride hailing, metro/bus/train fares and top-ups, fuel/petrol, parking, tolls.
- shopping: online marketplaces, clothing, electronics, sports, department and general stores.
- subscriptions: recurring digital services (streaming video/music, software, cloud storage), gym memberships.
- utilities_bills: electricity, water, gas, energy, internet/broadband, mobile phone, council or property tax.
- health: pharmacies, doctors, hospitals, clinics, dental, insurance premiums for health.
- education: schools, courses, tuition, academies, online learning, books for study.
- entertainment: cinemas, movie/event tickets, concerts, games, hobbies.
- travel: airlines, hotels, travel agencies, long-distance train or bus bookings.
- transfers_people: money sent to or received from a person (a personal name, e.g. "priya nair", "john smith").
- income: salary, payroll, wages from an employer (always "in").
- investments_savings: mutual funds, SIP, brokerage, ISA, savings or investment transfers.
- fees_interest: bank fees, charges, annual card fees, interest.
- other: anything that fits none of the above.
If unsure, use "other". Use only these category names.
Reply with JSON only: {"items":[{"i":<index>,"c":"<category>"}, ...]} with one item per line.`;

export const buildPrompt = (batch: { key: string; dir: 'in' | 'out' }[]) =>
  `${GUIDE}\n\n${batch.map((u, i) => `${i} | ${u.key} | ${u.dir}`).join('\n')}`;

/** Parses and validates a model reply. Returns index -> category for valid items only. */
export function parseReply(text: string, n: number): Map<number, Category> | null {
  let obj: unknown;
  try {
    const m = text.match(/\{[\s\S]*\}/); // tolerate prose or ```json fences around the object
    obj = JSON.parse(m ? m[0] : text);
  } catch {
    return null;
  }
  const items = (obj as { items?: unknown })?.items;
  if (!Array.isArray(items)) return null;
  const out = new Map<number, Category>();
  for (const it of items) {
    const i = Number((it as { i?: unknown })?.i);
    const c = String((it as { c?: unknown })?.c ?? '').trim().toLowerCase() as Category;
    if (Number.isInteger(i) && i >= 0 && i < n && CATEGORIES.includes(c) && !out.has(i)) out.set(i, c);
  }
  return out;
}

export function matchRule(key: string, rules: Record<string, Category>): Category | undefined {
  // Longest rule first, so "uber eats" wins over "uber". Whole-word match to avoid "eeuberr" style hits.
  const ks = Object.keys(rules).sort((a, b) => b.length - a.length);
  const hit = ks.find((k) => new RegExp(`(^|\\s)${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(key));
  return hit ? rules[hit] : undefined;
}

type Known = { c: Category; src: CategorySource };

/** Built-in rule (local only): money in whose description says salary/payroll/wages is income. */
export const INCOME_RE = /\b(salary|salaries|payroll|wages?|stipend)\b/i;

export async function categorizeWith(
  deps: CategorizeDeps,
  txns: Transaction[],
  onProgress: (p: CategorizeProgress) => void,
): Promise<Transaction[]> {
  const cache = new Map((await deps.cacheGet()).map((r) => [r.key, r]));
  const known = new Map<string, Known>();
  const attempted = new Set<string>(); // merchants the model tried but could not resolve
  const unknown: { key: string; dir: 'in' | 'out' }[] = [];
  const seen = new Set<string>();

  for (const t of txns) {
    if (seen.has(t.merchantKey)) continue;
    seen.add(t.merchantKey);
    const cached = cache.get(t.merchantKey);
    const rule = matchRule(t.merchantKey, deps.rules);
    if (cached) known.set(t.merchantKey, { c: cached.category, src: cached.source === 'user' ? 'user' : 'cache' });
    else if (rule) known.set(t.merchantKey, { c: rule, src: 'rule' });
    else if (t.amount > 0 && INCOME_RE.test(t.rawDescription)) known.set(t.merchantKey, { c: 'income', src: 'rule' });
    else unknown.push({ key: t.merchantKey, dir: t.amount < 0 ? 'out' : 'in' });
  }

  const apply = (): Transaction[] =>
    txns.map((t) => {
      const k = known.get(t.merchantKey);
      return k ? { ...t, category: k.c, categorySource: k.src } : { ...t, category: undefined, categorySource: 'uncategorized' };
    });
  const report = (latestKeys: Set<string>) => {
    const all = apply();
    const bySource: Record<CategorySource, number> = { rule: 0, cache: 0, on_device: 0, user: 0, uncategorized: 0 };
    let done = 0;
    for (const t of all) {
      const processed = known.has(t.merchantKey) || attempted.has(t.merchantKey);
      if (processed) { done++; bySource[t.categorySource]++; }
    }
    onProgress({ done, total: all.length, bySource, cloudCalls: deps.cloudCalls(), latest: all.filter((t) => latestKeys.has(t.merchantKey)) });
  };
  report(new Set(known.keys()));

  const status = unknown.length ? await deps.status() : 'available';
  if (status !== 'available') {
    // No model: rules + cache only. Remaining merchants stay uncategorized. Never fall back to cloud.
    unknown.forEach((u) => attempted.add(u.key));
    report(new Set());
    return apply();
  }

  const size = Math.max(1, deps.batchSize || 20);
  let modelDead = false;
  for (let s = 0; s < unknown.length; s += size) {
    const batch = unknown.slice(s, s + size);
    let parsed: Map<number, Category> | null = null;
    for (let attempt = 0; attempt < 2 && !parsed && !modelDead; attempt++) {
      try {
        parsed = parseReply(await deps.classify(buildPrompt(batch)), batch.length);
      } catch (e) {
        if ((e as Error)?.name === 'OnDeviceUnavailableError') modelDead = true;
      }
    }
    const fresh: CacheEntry[] = [];
    batch.forEach((u, i) => {
      const c = parsed?.get(i);
      if (c) { known.set(u.key, { c, src: 'on_device' }); fresh.push({ key: u.key, category: c, source: 'on_device' }); }
      else attempted.add(u.key);
    });
    if (fresh.length) await deps.cachePut(fresh);
    report(new Set(batch.map((u) => u.key)));
  }
  return apply();
}
