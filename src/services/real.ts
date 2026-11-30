// The real pipeline behind PaisaApi. Raw transactions stay in this browser (memory + IndexedDB);
// only buildPayload()'s CloudPayload is passed to the cloud plan call.
import type { PaisaApi } from './api';
import type { ColumnMapping, Transaction } from '../types';
import { onDeviceStatus, startDownload } from './ai';
import { previewImport, importWithMapping } from './importer';
import { categorize, correctCategory } from './categorize';
import { aggregate, buildPayload } from './aggregate';
import { generatePlan, insights } from './plan';
import { personalize } from './planCore';
import { clearAll } from './store';

const CURRENCY_KEY = 'artha.currency';
let currency = (typeof localStorage !== 'undefined' && localStorage.getItem(CURRENCY_KEY)) || 'USD';

function rememberCurrency(m: ColumnMapping) {
  currency = m.currency || currency;
  try { localStorage.setItem(CURRENCY_KEY, currency); } catch { /* private mode */ }
}

export const realApi: PaisaApi = {
  onDeviceStatus,
  startOnDeviceDownload: startDownload,
  previewImport,
  async importWithMapping(file, mapping): Promise<Transaction[]> {
    rememberCurrency(mapping);
    return importWithMapping(file, mapping);
  },
  categorize,
  correctCategory,
  aggregate: (txns) => aggregate(txns, currency),
  insights,
  buildPayload,
  generatePlan,
  personalize,
  async savePlan() {
    // Phase 5: Firestore users/{uid}/plans.
  },
  async deleteAllLocalData() {
    await clearAll();
    try { localStorage.removeItem(CURRENCY_KEY); } catch { /* ignore */ }
  },
};
