// Shared contract between the UI and the pipeline.
// Owned by Parik. Do not change without telling the whole team.

export const CATEGORIES = [
  'housing', 'groceries', 'dining_delivery', 'transport', 'shopping',
  'subscriptions', 'utilities_bills', 'health', 'education', 'entertainment',
  'travel', 'transfers_people', 'income', 'investments_savings', 'fees_interest', 'other',
] as const;
export type Category = typeof CATEGORIES[number];

export type CategorySource = 'rule' | 'cache' | 'on_device' | 'user' | 'uncategorized';
export type InferenceSource = 'on_device' | 'in_cloud' | 'none';
export type OnDeviceStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export interface Transaction {
  id: string;
  date: string;              // ISO yyyy-mm-dd
  rawDescription: string;    // never leaves the device
  merchantKey: string;       // e.g. 'swiggy'; never leaves the device
  displayName: string;       // e.g. 'Swiggy'
  amount: number;            // negative = money out
  category?: Category;
  categorySource: CategorySource;
}

export interface ColumnMapping {
  date: string;
  description: string;
  amount?: string;           // either amount, or debit + credit
  debit?: string;
  credit?: string;
  dateFormat: 'DMY' | 'MDY' | 'YMD';
  currency: string;          // ISO 4217, e.g. 'INR', 'USD', 'GBP'
  source: 'heuristic' | 'on_device' | 'user';
}

export interface ImportPreview {
  headers: string[];
  sampleRows: string[][];
  mapping: ColumnMapping;
  warnings: string[];
}

export interface CategorizeProgress {
  done: number;
  total: number;
  bySource: Record<CategorySource, number>;
  cloudCalls: number;        // must stay 0; shown live in the UI
  latest: Transaction[];     // rows just categorized, for the live animation
}

export interface Aggregates {
  currency: string;
  months: string[];                                        // ['2026-08', '2026-09', '2026-10']
  income: number[];                                        // per month
  spendByCategory: Partial<Record<Category, number[]>>;   // per month, positive numbers
  savingsRate: number;                                     // 0..1 over the whole period
  subscriptions: { count: number; monthlyTotal: number };
}

export type GoalKind = 'save_amount' | 'emergency_fund' | 'reduce_spending' | 'pay_off_debt';
export interface Goal {
  kind: GoalKind;
  targetAmount: number;
  targetDate: string;        // ISO yyyy-mm-dd
}

// The Privacy Receipt: exactly what the cloud receives.
export interface CloudPayload {
  aggregates: Aggregates;    // amounts rounded to the nearest 10
  goal: Goal;
  outputLanguage: string;    // 'en', 'hi', 'es', ...
}

export interface PlanAction {
  id: string;
  category: Category;
  title: string;
  detail: string;
  monthlySaving: number;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface Plan {
  summary: string;
  feasibility: 'on_track' | 'stretch' | 'unrealistic';
  monthlySavingsNeeded: number;
  actions: PlanAction[];
}

export interface PersonalizedAction extends PlanAction {
  topMerchants: { displayName: string; monthlyAverage: number }[];  // added locally
}

export interface Insight {
  text: string;
  source: InferenceSource;
}
