# Firebase AI Logic SDK notes (verified against installed types)

Installed: `firebase@13.4.0` → `@firebase/ai` (types: `node_modules/@firebase/ai/dist/ai-public.d.ts`,
runtime: `node_modules/@firebase/ai/dist/esm/index.esm.js`).

## Real names

| Concept | Real API (import from `firebase/ai`) |
| --- | --- |
| Get AI instance | `getAI(app, { backend: new GoogleAIBackend() })` |
| Backend class | `GoogleAIBackend` (Gemini Developer API). Also `AgentPlatformBackend`. |
| Model | `getGenerativeModel(ai, HybridParams)` |
| Hybrid options | `HybridParams { mode: InferenceMode; onDeviceParams?: OnDeviceParams; inCloudParams?: ModelParams }` |
| Mode enum | `InferenceMode.PREFER_ON_DEVICE = 'prefer_on_device'`, `ONLY_ON_DEVICE = 'only_on_device'`, `ONLY_IN_CLOUD = 'only_in_cloud'`, `PREFER_IN_CLOUD = 'prefer_in_cloud'` |
| In-cloud params | `ModelParams { model: string (required); generationConfig?; safetySettings?; tools?; systemInstruction? }`. If `inCloudParams` omitted, model defaults to `'gemini-3.5-flash-lite'`. |
| On-device params | `OnDeviceParams { createOptions?: LanguageModelCreateOptions; promptOptions?: { responseConstraint?: object } }` |
| Structured output, cloud | `generationConfig: { responseMimeType: 'application/json', responseSchema: Schema }` (or `responseJsonSchema`) |
| Structured output, device | `onDeviceParams.promptOptions.responseConstraint` — passed **as-is** to Chrome `session.prompt()`; it expects a plain JSON Schema object |
| Schema builder | `Schema.object({ properties, optionalProperties? })`, `Schema.array({ items })`, `Schema.string()`, `Schema.enumString({ enum })`, `Schema.integer()`, `Schema.number()`, `Schema.boolean()`, `Schema.anyOf()` |
| Where it ran | **Yes:** `result.response.inferenceSource` is `'on_device' \| 'in_cloud'` (`InferenceSource` const) |
| Model download | `model.initializeDeviceModel(onProgress)` (progress 0..1, needs user gesture), or `LanguageModel.create({ monitor })` directly |

## Where the Appendix B draft was wrong / incomplete

1. Names `InferenceMode`, `inCloudParams`, `onDeviceParams`, `promptOptions.responseConstraint`,
   `Schema.enumString`, `GoogleAIBackend`: **all correct.**
2. Default cloud model `gemini-2.5-flash` is stale; SDK default is `gemini-3.5-flash-lite`. Remote Config
   default now uses that.
3. Draft guessed the source (`willUseCloud`). The SDK reports it: use `response.inferenceSource`.
4. **Privacy hazard not in the draft:** `chromeAdapterFactory` returns `undefined` when `window.LanguageModel`
   doesn't exist, and `callCloudOrDevice` then sends the request **to the cloud even in `ONLY_ON_DEVICE`
   mode**. `ai.ts` therefore checks `LanguageModel.availability()` === `'available'` itself and refuses to call
   the SDK otherwise. It also asserts `inferenceSource === 'on_device'` afterwards.
5. In `ONLY_ON_DEVICE` with status `downloadable`, the SDK does not wait for a download (no `downloadPromise`)
   and `create()` triggers one implicitly. We require `'available'` for device calls instead.
6. Passing a `Schema` instance as `responseConstraint` relies on Chrome serialising it; `ai.ts` converts it to
   plain JSON Schema (`toJSON`, strip `format: 'enum'` / `nullable`) for the device.
7. Default on-device `expectedInputs` include `image`; we pass text-only `['en']` create options so
   `availability()` checks match what we actually use.
8. Download progress `e.loaded` is 0..1 (draft multiplied by 100 — that part was right).
9. Vite 8: multi-page input goes under `build.rolldownOptions.input` (`rollupOptions` is deprecated).

## App Check finding (29 Nov, tested)

- Every cloud call returned `401 UNAUTHENTICATED: Firebase App Check token is invalid`, **with or without** the
  App Check SDK initialized (also reproduced with a bare curl). So App Check **is enforced** for the
  Firebase AI Logic API on this project, despite the runbook's assumption.
- With the app NOT registered in App Check, the debug-token exchange returns 403, so debug tokens cannot work
  until the app is registered with a provider (reCAPTCHA Enterprise or v3).
- `firebase.ts` therefore only initializes App Check when `VITE_APPCHECK=true` or `VITE_RECAPTCHA_KEY` is set.
- Fix (console): App Check → APIs → Firebase AI Logic → **Unenforce**. Later, optionally register the app
  and switch `VITE_APPCHECK=true` with a debug token for judging.
