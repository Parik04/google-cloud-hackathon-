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
const MODES = {
  device: InferenceMode.ONLY_ON_DEVICE,
  cloud: InferenceMode.ONLY_IN_CLOUD,
  prefer_device: InferenceMode.PREFER_ON_DEVICE,
} as const;

/** Firebase Schema -> plain JSON Schema for Chrome's responseConstraint. */
function toJsonSchema(schema: Schema): object {
  return JSON.parse(JSON.stringify(schema), (k, v) => {
    if (k === 'nullable') return undefined;
    if (k === 'format' && v === 'enum') return undefined;
    return v;
  });
}

export async function generate(
  where: Where,
  prompt: string,
  schema?: Schema,
): Promise<{ text: string; source: InferenceSource }> {
  await boot();
  // Privacy guard: without window.LanguageModel the SDK silently routes ONLY_ON_DEVICE to the cloud.
  if (where === 'device') {
    const status = await onDeviceStatus();
    if (status !== 'available') throw new OnDeviceUnavailableError(status);
  }
  const model = getGenerativeModel(ai, {
    mode: MODES[where],
    inCloudParams: {
      model: getValue(rc, 'cloud_model').asString() || 'gemini-3.5-flash-lite',
      generationConfig: schema ? { responseMimeType: 'application/json', responseSchema: schema } : undefined,
    },
    onDeviceParams: {
      createOptions: { ...CREATE_OPTS },
      promptOptions: schema ? { responseConstraint: toJsonSchema(schema) } : undefined,
    },
  });
  if (where === 'cloud') cloudCalls++;
  const res = await model.generateContent(prompt);
  const source: InferenceSource = res.response.inferenceSource ?? (where === 'cloud' ? 'in_cloud' : 'on_device');
  if (where === 'prefer_device' && source === 'in_cloud') cloudCalls++;
  if (where === 'device' && source !== 'on_device') {
    throw new Error('Invariant violated: device-only request was served in the cloud');
  }
  return { text: res.response.text(), source };
}
