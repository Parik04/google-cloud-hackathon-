// The only way the UI talks to the pipeline. Owned by Parik.
import type * as T from '../types';
import { mockApi } from './mock';
import { realApi } from './real';

export interface PaisaApi {
  onDeviceStatus(): Promise<T.OnDeviceStatus>;
  startOnDeviceDownload(onProgress: (pct: number) => void): Promise<void>;
  previewImport(file: File): Promise<T.ImportPreview>;
  importWithMapping(file: File, mapping: T.ColumnMapping): Promise<T.Transaction[]>;
  categorize(txns: T.Transaction[], onProgress: (p: T.CategorizeProgress) => void): Promise<T.Transaction[]>;
  correctCategory(txnId: string, category: T.Category): Promise<T.Transaction[]>; // also teaches the merchant rule
  aggregate(txns: T.Transaction[]): T.Aggregates;
  insights(agg: T.Aggregates): Promise<T.Insight[]>;
  buildPayload(agg: T.Aggregates, goal: T.Goal, outputLanguage: string): T.CloudPayload;
  generatePlan(payload: T.CloudPayload): Promise<{ plan: T.Plan; source: T.InferenceSource }>;
  personalize(plan: T.Plan, txns: T.Transaction[]): T.PersonalizedAction[];
  savePlan(payload: T.CloudPayload, plan: T.Plan): Promise<void>;
  deleteAllLocalData(): Promise<void>;
}

export const api: PaisaApi = import.meta.env.VITE_USE_MOCK === 'false' ? realApi : mockApi;
