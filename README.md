# Artha

**AI reads your whole bank statement; the cloud never sees a single transaction.**

Artha is a budgeting web app built for **#BuildHybridAI** with **Firebase AI Logic hybrid inference**.
Gemini Nano, running inside Chrome, categorizes every transaction on your device. Only about 40 rounded category
totals plus your goal (the *Privacy Receipt*) go to cloud Gemini, which writes a savings plan. Your device then
personalizes that plan with your own merchants, locally.

- **Live app:** https://hybrid-ai-hackathon-61738.web.app
- **Demo video:** _coming soon_
- **Try it:** open the live app → *Try with sample data*, or pick **India / US / UK** (synthetic statements, fictional
  people and companies). Use desktop Chrome; Gemini Nano status is shown on the import page.

![Artha architecture: on-device Gemini Nano for raw data, cloud Gemini only for the approved Privacy Receipt](docs/images/architecture.svg)

| The Privacy Receipt: exactly what the cloud gets | The plan, personalized on your device |
| --- | --- |
| ![Privacy Receipt](docs/images/privacy-receipt.jpg) | ![Plan with your own merchants added locally](docs/images/plan-personalized.jpg) |

While Gemini Nano categorizes, the screen shows **Cloud calls: 0** and **Requests to other servers during analysis: 0**.
The second number comes from the browser's own network log (Resource Timing), not from Artha's code.

---

## How Firebase AI Logic hybrid inference is used

All model calls go through one wrapper, [`src/services/ai.ts`](src/services/ai.ts), which uses
`getAI(app, { backend: new GoogleAIBackend() })` and `getGenerativeModel(ai, { mode, inCloudParams, onDeviceParams })`
from `firebase/ai` at runtime. Each step picks its inference mode deliberately:

| Step | Inference mode | What the model sees | Code |
| --- | --- | --- | --- |
| Column-mapping fallback (unknown bank formats) | `ONLY_ON_DEVICE` | CSV header + 3 sample rows | [`importer.ts`](src/services/importer.ts) |
| Transaction categorization | `ONLY_ON_DEVICE`, **never** cloud fallback | batches of cleaned merchant keys + in/out | [`categorize.ts`](src/services/categorize.ts), [`categorizeCore.ts`](src/services/categorizeCore.ts) |
| Insight one-liners | `PREFER_ON_DEVICE` | rounded monthly aggregates only | [`plan.ts`](src/services/plan.ts) |
| Savings plan | `ONLY_IN_CLOUD` | the Privacy Receipt (`CloudPayload`) only | [`plan.ts`](src/services/plan.ts) |

**Why categorization deliberately does *not* use automatic cloud fallback.** Categorization is the only step that
touches raw transaction data. `PREFER_ON_DEVICE` would quietly send that data to the cloud whenever the on-device
model is missing, which is exactly what Artha promises never to do. So it runs `ONLY_ON_DEVICE`, and if Gemini Nano
isn't available Artha falls back to rules and the local cache, leaving the rest `uncategorized` (you can fix them by
hand). We also found that when `window.LanguageModel` doesn't exist, the SDK creates no on-device adapter and would
route even `ONLY_ON_DEVICE` requests to the cloud; `ai.ts` therefore checks `LanguageModel.availability()` itself
and refuses to call the SDK unless the model is `available`, and asserts `response.inferenceSource === 'on_device'`
afterwards. Details: [`docs/SDK_NOTES.md`](docs/SDK_NOTES.md).

Other details:
- **Structured output** on both sides: `responseSchema` (cloud) and `promptOptions.responseConstraint` (Chrome),
  built with the SDK's `Schema` builder. Every reply is validated against our category list; a bad batch is retried
  once, then left `uncategorized`.
- **Unique merchants, not rows:** a 150-row statement has ~30 distinct merchants; after rules and cache that is a
  couple of Nano batches.
- **A live "Cloud calls: 0" counter** on the categorization screen (`getCloudCalls()`, reported with every progress
  event), plus "on-device" / "cloud" badges on every insight and on the plan.
- The cloud plan's arithmetic (months left, monthly saving needed, current surplus) is computed locally and given to
  the model; each action's saving is capped at that category's average spend.

## Privacy design

1. **Privacy Receipt.** Before anything goes to the cloud, the user sees exactly what will be sent and approves it:
   monthly income and spending per category (rounded to the nearest 10), savings rate, subscription count and total,
   goal, currency and language. For the 145-row India sample that is **48 rounded numbers** plus the goal; no
   merchants, names, descriptions, dates or individual amounts.
   Built by `buildPayload()` in [`aggregate.ts`](src/services/aggregate.ts).
2. **Privacy test.** [`aggregate.test.ts`](src/services/__tests__/aggregate.test.ts) imports each sample statement,
   builds the payload and both cloud prompts, and asserts that no merchant key, display name, raw description,
   transaction date or id appears anywhere in them, and that every amount is rounded.
3. **Local personalization.** The cloud says "cut dining by 1,500/month"; `personalize()` in
   [`planCore.ts`](src/services/planCore.ts) runs on the device and attaches *your* top merchants in that category
   ("Swiggy ~2,767/mo"). The cloud never learns them.
4. **Local storage only.** Transactions and learned merchant categories live in IndexedDB (Dexie). User corrections
   are cached locally and re-applied to every row of that merchant. Saved plans in Firestore contain only the
   Privacy Receipt and the plan, under the anonymous user's own document path.

## Results

Measured with the eval on [`/smoke.html`](https://hybrid-ai-hackathon-61738.web.app/smoke.html) against hand labels for
90 merchants across three synthetic statements (India / US / UK). Full numbers: [`docs/EVAL.md`](docs/EVAL.md).

| Setup | Merchant accuracy | Cloud calls during categorization |
| --- | --- | --- |
| Rules only (no on-device model) | 25.5% (rules themselves 24/24 correct; 70 merchants left for Nano) | 0 |
| **Rules + Gemini Nano on-device** | **90.4%** of merchants (85/94), **91.1%** of transactions; Nano alone 84.7%; 27 s for all 428 rows | **0** |

## Other Firebase products

- **Firebase AI Logic** (Gemini Developer API backend): hybrid on-device / in-cloud inference, as above.
- **Hosting:** serves the app (`npm run deploy`).
- **Anonymous Authentication:** each browser gets an anonymous user for saving plans.
- **Cloud Firestore:** saves approved plans to `users/{uid}/plans`, with [`firestore.rules`](firestore.rules) allowing
  each user to access only their own documents.
- **Remote Config:** cloud model name, Nano batch size and merchant rules, with in-code defaults.
- **App Check:** supported with debug tokens (allowed by the hackathon rules), enabled with `VITE_APPCHECK=true`
  once the app is registered in App Check.

## Run locally

Requirements: Node 20+, Chrome with the built-in Prompt API (Gemini Nano). Check `chrome://on-device-internals`;
Chrome needs about 22 GB of free disk space to download the model.

```bash
npm install
cp .env.example .env      # then fill in VITE_FIREBASE_CONFIG (one-line JSON) and set VITE_USE_MOCK=false
npm run dev               # app: http://localhost:5173, dev tools: http://localhost:5173/smoke.html
npm test                  # 52 pipeline tests (vitest) + 44 UI tests (node:test)
```

Environment variables (`.env`, never committed):

| Variable | Meaning |
| --- | --- |
| `VITE_FIREBASE_CONFIG` | Firebase web config as one line of JSON |
| `VITE_USE_MOCK` | `false` = real pipeline, `true` = UI mock data |
| `VITE_APPCHECK` | `true` = initialize App Check with a debug token (register it in the console: App Check → app → Manage debug tokens) |
| `VITE_RECAPTCHA_KEY` | optional reCAPTCHA Enterprise site key |
| `VITE_FORCE_NO_ONDEVICE` | `true` = pretend the on-device model is unavailable (tests the rules-only path) |

`/smoke.html` has buttons for the on-device / cloud / structured calls, sample parsing, the accuracy eval and the
full plan pipeline. The three synthetic statements are regenerated with `npx tsx scripts/make-samples.ts`.

## Docs

[`SDK_NOTES.md`](docs/SDK_NOTES.md) (verified Firebase AI Logic API facts) · [`EVAL.md`](docs/EVAL.md) ·
[`INTEGRATION_NOTES.md`](docs/INTEGRATION_NOTES.md) · [`DEVPOST.md`](docs/DEVPOST.md) · [`VIDEO.md`](docs/VIDEO.md) ·
[`ROHAN_LAPTOP.md`](docs/ROHAN_LAPTOP.md) (running Gemini Nano for the eval and demo)

## Roadmap

- Android with Gemini Nano through the same Firebase AI Logic SDK: same modes, same Privacy Receipt.
- PDF statements, multi-account merging, and plans in more output languages.

---

Budgeting suggestions only, not financial advice. Licensed under [Apache-2.0](LICENSE).
