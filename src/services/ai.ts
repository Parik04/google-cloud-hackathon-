// Thin wrapper over Firebase AI Logic hybrid inference. See docs/SDK_NOTES.md for verified API facts.
import { getGenerativeModel, InferenceMode, type Schema, type LanguageModelCreateOptions } from 'firebase/ai';
import { getValue } from 'firebase/remote-config';
import { ai, rc, boot } from './firebase';
import type { InferenceSource, OnDeviceStatus } from '../types';

interface ChromeLanguageModel {
  availability(opts?: object): Promise<string>;
  create(opts?: object): Promise<{ destroy(): void }>;
}
const LM = (): ChromeLanguageModel | undefined =>
  (globalThis as unknown as { LanguageModel?: ChromeLanguageModel }).LanguageModel;

// Text-only English in/out, so availability() matches what we actually request.
const CREATE_OPTS: LanguageModelCreateOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

let cloudCalls = 0;
export const getCloudCalls = () => cloudCalls;

export class OnDeviceUnavailableError extends Error {
  constructor(status: OnDeviceStatus) {
    super(`On-device model not available (status: ${status})`);
    this.name = 'OnDeviceUnavailableError';
  }
}

export async function onDeviceStatus(): Promise<OnDeviceStatus> {
  if (import.meta.env.VITE_FORCE_NO_ONDEVICE === 'true') return 'unavailable';
  const lm = LM();
  if (!lm) return 'unavailable';
  try {
    const s = await lm.availability(CREATE_OPTS);
    return s === 'available' || s === 'downloadable' || s === 'downloading' ? s : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Must be called from a user gesture (click). onPct receives 0..100. */
export async function startDownload(onPct: (pct: number) => void): Promise<void> {
  const lm = LM();
  if (!lm) throw new OnDeviceUnavailableError('unavailable');
  const s = await lm.create({
    ...CREATE_OPTS,
    monitor(m: { addEventListener(t: 'downloadprogress', cb: (e: { loaded: number }) => void): void }) {
      m.addEventListener('downloadprogress', (e) => onPct(Math.round(e.loaded * 100)));
    },
  });
  onPct(100);
  s.destroy();
}

export type Where = 'device' | 'cloud' | 'prefer_device';

/** A cloud call failed twice (once + one retry). The UI can show `message` with a retry button. */
export class CloudUnavailableError extends Error {
  readonly causeError: unknown;
  constructor(causeError: unknown) {
    super('The cloud AI service is unreachable right now. Check your connection and try again.');
    this.name = 'CloudUnavailableError';
    this.causeError = causeError;
  }
}

/** Firebase Schema -> plain JSON Schema for Chrome's responseConstraint. */
function toJsonSchema(schema: Schema): object {
  return JSON.parse(JSON.stringify(schema), (k, v) => {
    if (k === 'nullable') return undefined;
    if (k === 'format' && v === 'enum') return undefined;
    return v;
  });
}

function model(mode: (typeof InferenceMode)[keyof typeof InferenceMode], schema?: Schema) {
  return getGenerativeModel(ai, {
    mode,
    inCloudParams: {
      model: getValue(rc, 'cloud_model').asString() || 'gemini-3.5-flash-lite',
      generationConfig: schema ? { responseMimeType: 'application/json', responseSchema: schema } : undefined,
    },
    onDeviceParams: {
      createOptions: { ...CREATE_OPTS },
      promptOptions: schema ? { responseConstraint: toJsonSchema(schema) } : undefined,
    },
  });
}

/** ONLY_ON_DEVICE. Refuses to run unless Chrome reports the model 'available' (privacy guard: without
 *  window.LanguageModel the SDK would silently route ONLY_ON_DEVICE requests to the cloud). */
async function onDevice(prompt: string, schema?: Schema): Promise<string> {
  const status = await onDeviceStatus();
  if (status !== 'available') throw new OnDeviceUnavailableError(status);
  const res = await model(InferenceMode.ONLY_ON_DEVICE, schema).generateContent(prompt);
  if (res.response.inferenceSource && res.response.inferenceSource !== 'on_device') {
    throw new Error('Invariant violated: device-only request was served in the cloud');
  }
  return res.response.text();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ONLY_IN_CLOUD with one retry after a short backoff. */
async function inCloud(prompt: string, schema?: Schema): Promise<string> {
  cloudCalls++;
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await sleep(1200);
    try {
      return (await model(InferenceMode.ONLY_IN_CLOUD, schema).generateContent(prompt)).response.text();
    } catch (e) {
      last = e;
    }
  }
  throw new CloudUnavailableError(last);
}

/**
 * - 'device': ONLY_ON_DEVICE, never the cloud (raw-data steps: mapping fallback, categorization).
 * - 'cloud': ONLY_IN_CLOUD (CloudPayload only).
 * - 'prefer_device': on-device if available and it succeeds, otherwise the cloud (aggregates only).
 */
export async function generate(
  where: Where,
  prompt: string,
  schema?: Schema,
): Promise<{ text: string; source: InferenceSource }> {
  await boot();
  if (where === 'device') return { text: await onDevice(prompt, schema), source: 'on_device' };
  if (where === 'prefer_device' && (await onDeviceStatus()) === 'available') {
    try {
      return { text: await onDevice(prompt, schema), source: 'on_device' };
    } catch {
      /* fall through to the cloud: this mode only ever carries aggregates */
    }
  }
  return { text: await inCloud(prompt, schema), source: 'in_cloud' };
}
