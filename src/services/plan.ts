// Cloud savings plan (ONLY_IN_CLOUD, CloudPayload only) and aggregate insights (PREFER_ON_DEVICE).
import { Schema } from 'firebase/ai';
import { CATEGORIES, type Aggregates, type CloudPayload, type Insight, type InferenceSource, type Plan } from '../types';
import { roundAggregates } from './aggregate';
import { generate } from './ai';
import { insightsPrompt, parseInsights, parsePlan, planPrompt } from './planCore';

const planSchema = Schema.object({
  properties: {
    summary: Schema.string(),
    feasibility: Schema.enumString({ enum: ['on_track', 'stretch', 'unrealistic'] }),
    monthlySavingsNeeded: Schema.number(),
    actions: Schema.array({
      items: Schema.object({
        properties: {
          id: Schema.string(),
          category: Schema.enumString({ enum: CATEGORIES.filter((c) => c !== 'income') }),
          title: Schema.string(),
          detail: Schema.string(),
          monthlySaving: Schema.number(),
          difficulty: Schema.enumString({ enum: ['easy', 'medium', 'hard'] }),
        },
      }),
    }),
  },
});

const insightsSchema = Schema.object({ properties: { insights: Schema.array({ items: Schema.string() }) } });

/** Takes ONLY the CloudPayload (the Privacy Receipt). */
export async function generatePlan(payload: CloudPayload): Promise<{ plan: Plan; source: InferenceSource }> {
  const { text, source } = await generate('cloud', planPrompt(payload), planSchema);
  return { plan: parsePlan(text, payload), source };
}

/** One call, rounded aggregates only. Runs on-device when available, otherwise in the cloud. */
export async function insights(agg: Aggregates): Promise<Insight[]> {
  const { text, source } = await generate('prefer_device', insightsPrompt(roundAggregates(agg)), insightsSchema);
  return parseInsights(text).map((t) => ({ text: t, source }));
}
