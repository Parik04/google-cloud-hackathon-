// Pure plan logic: prompts, validation/clamping of cloud output, and LOCAL personalization.
import { CATEGORIES, type Aggregates, type Category, type CloudPayload, type Plan, type PlanAction, type PersonalizedAction, type Transaction } from '../types';
import { averageSpend } from './aggregate';

/** Months from today until the target date, from the day count (so 30 Nov → 28 Feb is 3 months). At least 1. */
export function monthsUntil(targetDate: string, today = new Date()): number {
  const t = Date.parse(`${targetDate}T00:00:00Z`);
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.max(1, Math.round((t - now) / 864e5 / 30.4375));
}

/** Computed locally (deterministic) instead of trusting the model's arithmetic. */
export function monthlySavingsNeeded(p: CloudPayload, today = new Date()): number {
  // Rounded up to the cent so months × monthly always covers the target.
  return Math.ceil((p.goal.targetAmount * 100) / monthsUntil(p.goal.targetDate, today)) / 100;
}

/** Average monthly income minus average monthly spending (excluding investments), from the payload. */
export function monthlySurplus(p: CloudPayload): number {
  const a = p.aggregates;
  const n = Math.max(1, a.months.length);
  const inc = a.income.reduce((x, y) => x + y, 0) / n;
  const out = Object.entries(a.spendByCategory)
    .filter(([c]) => c !== 'investments_savings')
    .reduce((x, [, v]) => x + (v ?? []).reduce((s, y) => s + y, 0), 0) / n;
  return Math.round(inc - out);
}

export function planPrompt(p: CloudPayload, now = new Date()): string {
  const today = now.toISOString().slice(0, 10);
  return `You are a practical budgeting coach. You receive ONLY monthly category totals, never transactions,
so never name merchants, shops, apps, people or brands, and never guess them. All amounts are in ${p.aggregates.currency}.
Goal: ${JSON.stringify(p.goal)}. Today is ${today}.
Already computed (use these exact numbers, do not recalculate): ${monthsUntil(p.goal.targetDate, now)} months left,
monthlySavingsNeeded = ${monthlySavingsNeeded(p, now)}, current average monthly surplus (income minus spending) = ${monthlySurplus(p)}.
Judge feasibility: "on_track" if the surplus already covers monthlySavingsNeeded, "stretch" if realistic cuts can close
the gap, "unrealistic" otherwise. Propose 3 to 5 actions. Each action is tied to ONE spending category from this list:
${CATEGORIES.filter((c) => c !== 'income').join(', ')}.
Each action's monthlySaving must be realistic and never more than that category's average monthly spend.
Prefer cutting discretionary categories (dining_delivery, shopping, entertainment, subscriptions, travel) before
housing, health or education. Budgeting guidance only: never recommend specific stocks, funds, banks, cards or
other financial products. Give each action a short id like "a1". Write summary, titles and details in language
"${p.outputLanguage}". Keep the summary to 2 sentences and each detail to 1–2 sentences.
Data (amounts rounded to the nearest 10):
${JSON.stringify(p.aggregates)}`;
}

/** Validates the cloud reply and enforces the caps the prompt asked for. Throws if unusable. */
export function parsePlan(text: string, p: CloudPayload, now = new Date()): Plan {
  const m = text.match(/\{[\s\S]*\}/);
  const raw = JSON.parse(m ? m[0] : text) as Partial<Plan>;
  const caps = averageSpend(p.aggregates);
  const seen = new Set<string>();
  const actions: PlanAction[] = (Array.isArray(raw.actions) ? raw.actions : [])
    .filter((a): a is PlanAction => !!a && CATEGORIES.includes(a.category as Category) && a.category !== 'income')
    .map((a, i) => {
      let id = String(a.id || `a${i + 1}`);
      if (seen.has(id)) id = `${id}-${i}`;
      seen.add(id);
      const cap = Math.max(0, caps[a.category] ?? 0);
      const saving = Math.max(0, Number(a.monthlySaving) || 0);
      return {
        id,
        category: a.category,
        title: String(a.title ?? '').trim(),
        detail: String(a.detail ?? '').trim(),
        monthlySaving: Math.round(Math.min(saving, cap)),
        difficulty: (['easy', 'medium', 'hard'] as const).includes(a.difficulty) ? a.difficulty : 'medium',
      };
    })
    .filter((a) => a.title);
  if (!actions.length) throw new Error('The plan had no usable actions.');
  return {
    summary: String(raw.summary ?? '').trim(),
    feasibility: (['on_track', 'stretch', 'unrealistic'] as const).includes(raw.feasibility!) ? raw.feasibility! : 'stretch',
    monthlySavingsNeeded: monthlySavingsNeeded(p, now),
    actions,
  };
}

export function insightsPrompt(a: Aggregates): string {
  return `You write short, friendly budgeting observations. You receive ONLY monthly totals per spending category
(amounts in ${a.currency}, rounded). Write exactly 3 one-sentence insights (max 20 words each) about trends,
the biggest categories, subscriptions or the savings rate. Write amounts as digits with the currency code
(e.g. "28,000 INR"). Do not give investment advice. Do not invent merchants.
Reply with JSON only: {"insights": ["...", "...", "..."]}
Data: ${JSON.stringify(a)}`;
}

export function parseInsights(text: string): string[] {
  const m = text.match(/\{[\s\S]*\}/);
  const raw = JSON.parse(m ? m[0] : text) as { insights?: unknown };
  const list = Array.isArray(raw.insights) ? raw.insights.map((s) => String(s).trim()).filter(Boolean) : [];
  if (!list.length) throw new Error('No insights returned.');
  return list.slice(0, 3);
}

/** Runs locally: re-attaches the user's own merchants to each cloud action. Never sent anywhere. */
export function personalize(plan: Plan, txns: Transaction[]): PersonalizedAction[] {
  const nMonths = new Set(txns.map((t) => t.date.slice(0, 7))).size || 1;
  return plan.actions.map((a) => {
    const totals = new Map<string, number>();
    for (const t of txns) {
      if ((t.category ?? 'other') === a.category && t.amount < 0) totals.set(t.displayName, (totals.get(t.displayName) ?? 0) - t.amount);
    }
    const topMerchants = [...totals.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, 3)
      .map(([displayName, sum]) => ({ displayName, monthlyAverage: Math.round(sum / nMonths) }));
    return { ...a, topMerchants };
  });
}
