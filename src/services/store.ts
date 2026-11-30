// Local-only storage (IndexedDB via Dexie). Nothing here is ever sent anywhere.
import Dexie, { type EntityTable } from 'dexie';
import type { Category, Transaction } from '../types';

export interface CacheEntry {
  key: string;                         // merchantKey
  category: Category;
  source: 'on_device' | 'user';
}

export const db = new Dexie('artha') as Dexie & {
  transactions: EntityTable<Transaction, 'id'>;
  merchantCache: EntityTable<CacheEntry, 'key'>;
};
db.version(1).stores({
  transactions: 'id, merchantKey, date',
  merchantCache: 'key',
});

export async function clearAll() {
  await Promise.all([db.transactions.clear(), db.merchantCache.clear()]);
}
