# ARTHA — complete build runbook for Claude Code

You are Claude Code on Parik's Mac. **This single file is everything you need.** Starting from an empty
GitHub repo, you will create the project, push it, and build the whole app through submission, working with
Parik (the human). Work through the phases **in order**. Phase 0 creates `CLAUDE.md`; follow it from then on.

**What Parik gives you in his first message:** the GitHub repo HTTPS URL. Everything else you ask for at the
HUMAN CHECKs.

---

## 0. Context you need

**Product.** Artha (formerly "Paisa Private") is a budgeting web app for the #BuildHybridAI hackathon
(Firebase AI Logic hybrid inference, Web/Chrome category). The user uploads a bank statement CSV. Gemini Nano,
running inside Chrome, categorizes every transaction on-device. Only ~40 rounded category totals plus a goal
(the "Privacy Receipt") go to cloud Gemini, which writes a savings plan. The plan is then personalized locally
with the user's own merchants. Pitch: *AI reads your whole statement; the cloud never sees a single transaction.*

**Deadline.** Devpost closes **Tue 1 Dec 2026, 03:30 IST**. Target: submitted by **Mon 30 Nov, 22:00 IST**.
Speed matters more than elegance. Prefer the smallest change that works.

**Team.**
- Parik (you work for him): owns `src/services/` (except `mock.ts`), `src/types.ts`, `smoke.html`, `src/dev/`,
  `scripts/`, Firebase config, `docs/`, README.
- Teammate (Codex, rules in `AGENTS.md`): owns `src/services/mock.ts`, `src/pages/`, `src/components/`,
  routing in `App.tsx`. **Do not edit his files until Phase 7.** He pushes to the same `main` branch.

**Firebase state (already done by hand).**
- Project exists on the free Spark plan. Web app registered as "Artha".
- AI Logic enabled with the **Gemini Developer API** backend.
- Authentication: **Anonymous** enabled.
- Firestore database created (production mode, no rules deployed yet).
- App Check: **NOT registered, no reCAPTCHA key, enforcement OFF.** We use **debug tokens** (explicitly
  accepted by the hackathon rules). The app must work even if App Check fails.
- `.env` in the repo root holds `VITE_FIREBASE_CONFIG` (one-line JSON) and `VITE_USE_MOCK`. You create it in
  Phase 0 from the config Parik pastes. Never commit it.

**The one invariant (never break it).** Raw transaction data — `rawDescription`, `merchantKey`, `displayName`,
individual amounts or dates — must never reach a cloud model call. Only `CloudPayload` goes to the cloud.

**Inference modes.**
| Step | Mode | Input |
| --- | --- | --- |
| Column-mapping fallback | ONLY_ON_DEVICE | header + 3 sample rows |
| Categorization | ONLY_ON_DEVICE, never cloud fallback | batches of cleaned merchant keys |
| Insight one-liners | PREFER_ON_DEVICE | aggregates only |
| Savings plan | ONLY_IN_CLOUD | CloudPayload only |

If the on-device model is unavailable: rules + cache only, unresolved rows stay `'uncategorized'`.

**Known corrections to the drafts in Appendix B.**
1. The SDK names in Appendix B (`InferenceMode`, `inCloudParams`, `onDeviceParams`, `responseConstraint`,
   `Schema.enumString`, `GoogleAIBackend`) are unverified drafts. **The installed type definitions in
   `node_modules/firebase` and `node_modules/@firebase/ai` are the source of truth.** Check them before use.
2. `aggregate()` in Appendix B takes `(txns, currency)` but `PaisaApi.aggregate(txns)` takes one argument:
   `real.ts` stores the currency from the confirmed `ColumnMapping` and passes it.
3. App Check: no reCAPTCHA key. Always enable the debug token; use a placeholder site key when
   `VITE_RECAPTCHA_KEY` is empty.
4. Remote Config: in-code defaults are enough. Do not block on creating console parameters.

---

## How to work

For every phase:
1. `git pull --rebase` first (the teammate pushes too). If there is a conflict in his files, keep his version.
2. Plan briefly, then build. Verify SDK facts in `node_modules` rather than guessing.
3. `npm run build` must pass. `npx vitest run` must pass once tests exist.
4. `git diff --stat`: only files you own changed (until Phase 7).
5. Commit with a clear message, then `git push`.
6. At every **HUMAN CHECK**, stop and print, as a short numbered list, exactly what Parik must do in Chrome
   or the Firebase console and what result to report back. Wait for his answer before continuing.
7. If something is blocked for more than ~20 minutes of attempts, stop and tell Parik the options.
   Do not silently change the architecture.

Keep Parik informed with one or two lines per phase: what's done, what's next, anything that needs him.

---

## Phase 0 — Create the project and push it (do this first; the teammate is blocked until it's pushed)

1. **Ask Parik** (HUMAN CHECK) to paste the Firebase web config: Firebase console, Settings, General,
   Your apps, Artha, the `firebaseConfig` object. It is not secret. Wait for it.
2. Check `git --version`, `node -v` (need 20+), and GitHub push access (`gh auth status`; if `gh` is
   missing or not logged in, ask Parik to run `gh auth login` or make sure his git credentials can push).
3. Clone the repo Parik gave you into `~/artha` (or a folder he names) and `cd` into it.
   - If it already contains `package.json` and `src/types.ts` (the teammate may have pushed the scaffold),
     **reuse it**: pull, verify it matches Appendix A, fix only what differs, and continue at step 8.
4. Scaffold Vite + React + TypeScript into the clone. The clone isn't empty (`.git`), so create in a temp
   folder and copy in:
   ```bash
   npm create vite@latest /tmp/artha-scaffold -- --template react-ts
   cp -R /tmp/artha-scaffold/. .
   rm -rf /tmp/artha-scaffold src/App.css src/assets
   npm install
   npm install react-router-dom recharts papaparse dexie lucide-react firebase
   npm install -D tailwindcss @tailwindcss/vite vitest @types/papaparse tsx
   npm pkg set name=artha scripts.test="vitest run" license=Apache-2.0
   ```
5. Write every file in **Appendix A** exactly as given, creating folders as needed. Also create empty
   `src/pages/.gitkeep`, `src/components/.gitkeep`, `public/samples/.gitkeep`. Append the Appendix A
   `.gitignore` lines to the existing `.gitignore`.
6. License: `curl -fsSL -o LICENSE https://www.apache.org/licenses/LICENSE-2.0.txt` (check it starts with
   "Apache License"). GitHub must detect it as Apache-2.0.
7. Copy this runbook into the repo as `docs/RUNBOOK.md`.
8. Create `.env` (never committed) from Parik's config, as ONE line of JSON:
   ```
   VITE_USE_MOCK=true
   VITE_FIREBASE_CONFIG={"apiKey":"...","authDomain":"...","projectId":"...","storageBucket":"...","messagingSenderId":"...","appId":"..."}
   VITE_RECAPTCHA_KEY=
   ```
9. `npm run build` must pass. Then `git add -A`, check `git status` shows no `.env`, commit
   ("Artha scaffold + shared contract + agent rules"), `git branch -M main`, `git push -u origin main`.
10. Tell Parik: **"Repo is pushed. Message your teammate to clone it and start Prompt 1 of the Frontend Guide."**
    Also remind him to add the teammate as a GitHub collaborator if he hasn't.

---

## Phase 1 — Firebase, AI wrapper, smoke page (GATE: must pass tonight, before Parik sleeps)

1. Read the installed Firebase AI type definitions. Write a short note in `docs/SDK_NOTES.md`: the real
   names for getAI, the backend class, getGenerativeModel's hybrid options (mode enum and values, in-cloud
   params, on-device params), structured output on-device and in-cloud, the Schema builder API, and whether a
   response reports where it ran. List every place the Appendix B draft was wrong.
2. Implement `src/services/firebase.ts` from Appendix B with these changes: always set
   `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true` before `initializeAppCheck`; site key = `VITE_RECAPTCHA_KEY`
   or a placeholder; App Check failure must not break the app; `boot()` signs in anonymously and fetches
   Remote Config, swallowing errors from the latter.
3. Implement `src/services/ai.ts` from Appendix B using the verified API: `onDeviceStatus()`, `startDownload()`,
   `generate(where, prompt, schema?)` returning `{ text, source }`, and `getCloudCalls()`. If the SDK reports
   where a response ran, use that for `source`.
4. Add a dev page that does not touch `src/pages`: `smoke.html` at the project root plus `src/dev/smoke.ts`
   (plain DOM, no React). It shows: on-device status; a "Download model" button with progress; buttons
   **On-device** (`generate('device', 'Reply with one word: ready')`), **Cloud** (same with `'cloud'`),
   **Structured on-device** (a tiny schema with one enum field); for each, the text, source and latency in ms.
   Make sure `smoke.html` is included in the Vite build (multi-page input).
5. Build, commit ("Firebase + AI wrapper + smoke page"), push.

**HUMAN CHECK (gate).** Ask Parik to:
1. Run `npm run dev` and open `http://localhost:5173/smoke.html` in Chrome.
2. Copy the App Check debug token from the DevTools console, then in the Firebase console open App Check, the
   Artha app's ⋮ menu, "Manage debug tokens", Add. (If that menu is unavailable for an unregistered app, skip:
   enforcement is off.)
3. Click all three buttons and report what each prints, plus any red console error.

Pass = **On-device** answers with source on-device (no AI request in the Network tab) AND **Cloud** answers.
If **Structured on-device** fails, note it: Phase 3 then uses prompt-only JSON plus validation.

**If the gate fails** because the installed SDK cannot run on-device inference: present Parik with this fallback
and wait for approval: call Chrome's built-in `LanguageModel` API directly for the two ONLY_ON_DEVICE steps,
and keep Firebase AI Logic for the cloud plan and the PREFER_ON_DEVICE insights. Do not adopt it without a yes.

---

## Phase 2 — Importer and sample statements

1. `scripts/make-samples.ts` (run with `npx tsx scripts/make-samples.ts`): seeded, deterministic generator of
   three synthetic statements for Aug–Oct 2026, ~150 rows each, **only fictional people and companies**:
   - `public/samples/india.csv`, HDFC-style: 4 preamble lines (bank name, masked account XXXXXXXX1234,
     statement period), then header
     `Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance`, `DD/MM/YY` dates,
     narrations like `UPI-SWIGGY-swiggy@icici-412345678901-Payment`, `NEFT CR-ACME TECH PVT LTD-SALARY OCT`,
     `UPI-RAMESH KUMAR-rameshk@okhdfc-412398765432-Rent`, `POS 4321XXXXXXXX9876 BIGBASKET`. INR.
   - `public/samples/us.csv`, Chase-style header
     `Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #`, `MM/DD/YYYY`, signed amounts,
     descriptions like `DOORDASH*CHIPOTLE`, `Zelle payment to JOHN SMITH 123456`,
     `ACME CORP PAYROLL PPD ID: 9876543`, `NETFLIX.COM`, `SQ *BLUE BOTTLE`. USD.
   - `public/samples/uk.csv`, header `Date,Type,Description,Paid out,Paid in,Balance`, `DD/MM/YYYY`,
     descriptions like `TESCO STORES 3021`, `TFL TRAVEL CH`, `DELIVEROO`, `FPI ACME LTD SALARY`,
     `SO JANE DOE RENT`. GBP.
   - Realistic patterns in each: monthly salary, rent, 3–5 subscriptions on fixed days with stable amounts,
     groceries, food delivery, transport, utilities, a few one-off purchases, transfers to friends.
   - At least 40% of merchants must NOT match the default `merchant_rules`, so the on-device model has real work.
   - Also write `public/samples/labels.json`: `{ "<merchantKey>": "<category>" }` for every merchant, with the
     true category from `CATEGORIES` in `src/types.ts`. Keys must equal what `merchantKey()` produces.
2. Implement `src/services/normalize.ts` and `src/services/importer.ts` (functions `previewImport(file)` and
   `importWithMapping(file, mapping)`) following Appendix B: preamble skipping, header heuristics, on-device
   fallback for mapping (`generate('device', …)`, mark `source: 'on_device'`), date-format detection with an
   ambiguity warning, currency guess from symbols/header/locale. Handle both signed-amount and debit/credit
   formats. Transaction ids must be stable (e.g. hash of date+description+amount+index).
3. Vitest tests (`src/services/__tests__/`): each sample parses with the right mapping, date format and row
   count; amounts are signed correctly in both formats; `merchantKey()` maps the example descriptions above to
   `swiggy`, `ramesh kumar`, `doordash chipotle`, `tesco stores`, and so on. Keep tests in Node with no browser
   APIs (wrap `File` reading so tests can pass strings).
4. Add a **Parse sample** section to `smoke.html`: for each sample, print the mapping and the first 5 transactions.
5. Build, test, commit ("Importer + synthetic samples + tests"), push. The teammate's sample buttons depend on
   these CSVs, so push promptly.

**HUMAN CHECK.** Ask Parik to put his real statement at `private/real.csv` (git-ignored) and click Parse sample
for it on the smoke page (add a file input for this). Fix any mapping the heuristics miss.

---

## Phase 3 — Local store, categorization, accuracy eval

1. `src/services/store.ts`: Dexie database `artha` with tables `transactions` (by id) and `merchantCache`
   (key, category, source).
2. `src/services/categorize.ts` from Appendix B, adapted to the verified SDK:
   - Categorize **unique merchant keys**, not rows.
   - Priority: user correction > cache > rule (Remote Config `merchant_rules`, in-code default) > on-device.
   - On-device calls use ONLY_ON_DEVICE and **never** fall back to cloud. If the status is not `available`,
     skip the model and mark remaining rows `'uncategorized'`.
   - Validate every response against `CATEGORIES`; retry a failed batch once, then mark `'uncategorized'`.
   - Report progress after every batch (`CategorizeProgress`, including `cloudCalls` from `getCloudCalls()`).
   - Batch size from Remote Config `batch_size` (default 20).
3. `correctCategory(txnId, category)`: writes a `'user'` cache entry and re-applies it to every row with that merchant.
4. Add an **Eval** section to `smoke.html`: clear the cache, run `categorize` on each sample, compare against
   `labels.json`, and print accuracy overall and by source, number of model calls, cloud calls (must be 0),
   seconds per batch and total seconds.
5. Build, commit ("Categorization + eval"), push.

**HUMAN CHECK.** Ask Parik to run Eval in Chrome and report the numbers.
- Target: on-device accuracy ≥ 85%, a 150-row sample in under ~60 s, cloud calls = 0, no AI requests in Network.
- If accuracy is lower: show the 10 worst misses and improve the category definitions in the prompt or add
  general rules (no over-fitting to sample names).
- If it's too slow: smaller batches, more rules.
- Write the final numbers to `docs/EVAL.md`.

---

## Phase 4 — Aggregates, plan, insights, real API

1. `src/services/aggregate.ts` from Appendix B (`aggregate`, subscription detection, `buildPayload` with
   rounding to the nearest 10).
2. `src/services/plan.ts` from Appendix B: `generatePlan(payload)` with ONLY_IN_CLOUD and a JSON schema;
   `personalize(plan, txns)` runs locally. The prompt forbids naming merchants and recommending specific
   financial products, and caps each action's `monthlySaving` at that category's average spend. After parsing,
   clamp any `monthlySaving` that still exceeds the cap.
3. `insights(agg)`: ONE call with PREFER_ON_DEVICE, input = aggregates only, returning 3 one-line insights as
   JSON, each tagged with the source that actually served it.
4. `src/services/real.ts`: a complete `PaisaApi` wiring importer, categorize, store, aggregate, plan and ai.
   Keep the currency from the confirmed mapping. `savePlan` can be a no-op until Phase 5.
   `deleteAllLocalData` clears Dexie. Call `boot()` once, lazily, before the first Firebase use.
5. Tests: subscription detection (positive and negative), rounding, savings rate, and a **privacy test**: for each
   sample, build a payload and assert that no `merchantKey`, `displayName` or `rawDescription` from the
   transactions appears anywhere in `JSON.stringify(payload)`.
6. Add a **Plan** section to `smoke.html`: full pipeline on a chosen sample with a sample goal; print the
   payload, the plan, its source and the `personalize()` output.
7. Build, test, commit ("Aggregates + cloud plan + real API + privacy test"), push.

**HUMAN CHECK.** Ask Parik to run the Plan section and confirm the plan is sensible. Then ask him to set
`VITE_USE_MOCK=false`, open the app's real screens (whatever the teammate has pushed), and list mismatches.
Don't fix the teammate's files yet; note them for Phase 7.

---

## Phase 5 — Firebase backend and first deploy

1. `savePlan`: write `{ payload, plan, createdAt }` to `users/{uid}/plans/{autoId}` for the anonymous user.
   Failures must not break the UI (log and continue).
2. `firestore.rules`: `users/{uid}/**` readable/writable only when `request.auth.uid == uid`; everything else denied.
3. `firebase.json` + `.firebaserc`: Hosting serves `dist/` with an SPA rewrite to `index.html`; `smoke.html`
   stays reachable; Firestore rules deploy. Add an npm script `deploy` = build + `firebase deploy --only
   hosting,firestore:rules`.
4. **HUMAN CHECK** before deploying: Parik runs `npx firebase-tools login` once (interactive), and tells you
   the project ID if it isn't in `.env`.
5. Deploy. Print the hosted URL.
6. Commit ("Firestore save + rules + hosting"), push.

**HUMAN CHECK.** Ask Parik to open the hosted URL in a fresh Chrome profile, run the full flow on a sample,
and confirm that a saved plan appears in the Firestore console with no merchant names in it.

---

## Phase 6 — Hardening and README

1. `VITE_FORCE_NO_ONDEVICE=true` makes `onDeviceStatus()` return `'unavailable'`, to test the no-model path:
   rules + cache only, rows left `'uncategorized'`, insights fall back to cloud, nothing raw sent.
2. Every cloud call: one retry with backoff, then a typed error the UI can show with a retry button.
3. Remove debug logging outside `smoke.html` / `src/dev/`.
4. `README.md` (the judges read this; it must show Firebase AI Logic is imported and called at runtime):
   - Title "Artha", one-line pitch, live URL, demo video link (placeholders until Monday evening).
   - **How Firebase AI Logic hybrid inference is used**: the inference-mode table above, with links to
     `src/services/ai.ts`, `categorize.ts`, `plan.ts`, `importer.ts`, and why categorization deliberately
     does NOT use automatic cloud fallback.
   - Privacy design: the Privacy Receipt, the privacy test, the local personalization step.
   - Results: numbers from `docs/EVAL.md`.
   - Other Firebase products: App Check (debug tokens for judging, as the rules allow), Anonymous Auth,
     Firestore, Remote Config, Hosting.
   - Run locally: env vars, `npm install`, `npm run dev`, registering an App Check debug token, Chrome
     requirements for the on-device model (`chrome://on-device-internals`).
   - Roadmap: Android with Gemini Nano via the same SDK.
   - "Budgeting suggestions only, not financial advice." Apache-2.0.
5. Build, commit ("Hardening + README"), push.

**HUMAN CHECK.** Ask Parik to: load the hosted app, turn Wi-Fi off, import a sample, categorize, and report
what happens; test the no-model flag locally; and run `git log --all -- '*.real.csv' private/` (must be empty).

---

## Phase 7 — Integration with the UI (after the teammate's Prompt 8 is pushed)

You may now edit `src/pages/` and `src/components/`, **only to fix integration bugs, not to restyle**.
1. `git pull --rebase`. With `VITE_USE_MOCK=false`, trace the full flow in code for each sample: import,
   mapping, categorize, dashboard, correction, goal, Privacy Receipt, plan.
2. List every bug first (wrong data, crashes, never-ending loaders, wrong currency formatting, the cloud-calls
   counter not updating, StrictMode double-calling `categorize`). Then fix them one by one, smallest change
   first, building after each.
3. Deploy, commit ("Integration fixes"), push.

**HUMAN CHECK.** Ask Parik to click through the whole hosted flow with all three samples and his real statement.

---

## Phase 8 — Submission assets

1. `docs/DEVPOST.md`: the Devpost text — inspiration, what it does, how we built it (how Firebase AI Logic is
   used, mode by mode), challenges, accomplishments (eval numbers, privacy test), what's next, built with.
   English, concise.
2. `docs/VIDEO.md`: the 3-minute script from Appendix C, updated with real
   numbers and screen names.
3. Final README pass with the live URL. Confirm `LICENSE` is Apache-2.0 at the repo root so GitHub's About
   section detects it.
4. Commit ("Submission assets"), push.

**HUMAN CHECK.** Remind Parik of the remaining manual steps: record and upload the video (public YouTube,
under 3:00, English), make sure the repo is public, fill the Devpost form (platform: Web), and submit before
Mon 22:00 IST.

---

## Cut list (when behind schedule)

If Phase 4 isn't done by **Mon 12:00 IST**, cut in this order and tell Parik what you cut:
1. Firestore plan saving (keep Firestore rules only if trivial).
2. Insight one-liners.
3. Non-English plan output.
4. Offline polish.

Never cut: on-device categorization, the cloud-calls counter, the Privacy Receipt, the cloud plan, local
personalization, the README section on Firebase AI Logic.

---

## Appendix A — files to create in Phase 0 (exact contents)

### `vite.config.ts`

~~~~ts
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
})
~~~~

### `src/index.css`

~~~~css
@import "tailwindcss";

@theme {
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --color-accent-50: #ecfdf5;
  --color-accent-100: #d1fae5;
  --color-accent-500: #10b981;
  --color-accent-600: #059669;
  --color-accent-700: #047857;
  --color-accent-800: #065f46;
  --color-accent-900: #064e3b;
}

body {
  @apply bg-gray-50 text-gray-900 font-sans antialiased;
}
~~~~

### `index.html`

~~~~html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
    <title>Artha</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
~~~~

### `src/App.tsx`

~~~~tsx
import { Lock } from 'lucide-react'

export default function App() {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="rounded-xl bg-white p-10 shadow-sm border border-gray-200 text-center">
        <div className="flex items-center justify-center gap-2 text-accent-700">
          <Lock size={22} />
          <h1 className="text-2xl font-semibold">Artha</h1>
        </div>
        <p className="mt-2 text-gray-500">Scaffold ready. Screens come next.</p>
      </div>
    </main>
  )
}
~~~~

### `src/vite-env.d.ts`

~~~~ts
/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USE_MOCK?: string;
  readonly VITE_FIREBASE_CONFIG?: string;
  readonly VITE_RECAPTCHA_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
~~~~

### `src/types.ts`

~~~~ts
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
~~~~

### `src/services/api.ts`

~~~~ts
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
~~~~

### `src/services/mock.ts`

~~~~ts
// TEAMMATE: replace this stub with fake data (Prompt 1 in the Frontend Guide).
import type { PaisaApi } from './api';

const notImplemented = (): never => {
  throw new Error('not implemented');
};

export const mockApi: PaisaApi = {
  onDeviceStatus: notImplemented,
  startOnDeviceDownload: notImplemented,
  previewImport: notImplemented,
  importWithMapping: notImplemented,
  categorize: notImplemented,
  correctCategory: notImplemented,
  aggregate: notImplemented,
  insights: notImplemented,
  buildPayload: notImplemented,
  generatePlan: notImplemented,
  personalize: notImplemented,
  savePlan: notImplemented,
  deleteAllLocalData: notImplemented,
};
~~~~

### `src/services/real.ts`

~~~~ts
// PARIK: wires the real pipeline (Step 5 in the playbook).
import type { PaisaApi } from './api';

const notImplemented = (): never => {
  throw new Error('not implemented');
};

export const realApi: PaisaApi = {
  onDeviceStatus: notImplemented,
  startOnDeviceDownload: notImplemented,
  previewImport: notImplemented,
  importWithMapping: notImplemented,
  categorize: notImplemented,
  correctCategory: notImplemented,
  aggregate: notImplemented,
  insights: notImplemented,
  buildPayload: notImplemented,
  generatePlan: notImplemented,
  personalize: notImplemented,
  savePlan: notImplemented,
  deleteAllLocalData: notImplemented,
};
~~~~

### `.env.example`

~~~~bash
# Copy to .env (never commit .env)
VITE_USE_MOCK=true
# Firebase web app config as ONE line of JSON, e.g. {"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}
VITE_FIREBASE_CONFIG=
VITE_RECAPTCHA_KEY=
~~~~

### `AGENTS.md`

~~~~markdown
# AGENTS.md: rules for the coding agent (Codex)

## The product
Artha is a budgeting web app. The user uploads a bank statement (CSV); an AI model running inside
Chrome on their laptop sorts every transaction into categories, and only about 40 rounded totals are sent to a
cloud AI that writes a savings plan. The selling point: the cloud never sees a single transaction, merchant or
name, and every screen should make that obvious.

## What you may edit
- `src/services/mock.ts` (fake data for the UI)
- everything in `src/pages/` and `src/components/`
- `src/App.tsx` and `src/main.tsx` (routing and providers only)
- `package.json` only to add UI libraries

## What you must NOT edit
- `src/types.ts` and `src/services/api.ts`: the shared contract. If something is missing, stop and say so.
- any other file in `src/services/`: the AI pipeline, owned by Parik.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `.env*`, Firebase config files.

## How screens get data
- Import `api` from `src/services/api.ts` and call its methods. Never import from `firebase`, `ai.ts`,
  `categorize.ts` or any other service file directly.
- Types come from `src/types.ts`.
- `VITE_USE_MOCK=true` in `.env` makes `api` use `mock.ts`. Screens must work identically with the real API.
- Format money with `Intl.NumberFormat(undefined, { style: 'currency', currency })` using the statement's
  currency (INR, USD, GBP, EUR, ...). Never hardcode a currency symbol.

## Stack
Vite + React 19 + TypeScript, Tailwind CSS v4 (theme in `src/index.css`), react-router-dom, recharts for charts,
lucide-react for icons. No other UI framework, no animation library (CSS transitions only).

## Design direction
- Calm and trustworthy, like a good banking app, not a crypto dashboard.
- One accent colour: deep green (`accent-*` classes, e.g. `bg-accent-600`, `text-accent-700`). Neutral greys.
- Inter font, generous whitespace, `rounded-xl` cards with a light border (`border-gray-200`), subtle shadows.
- Privacy is the visual hero: the lock icon, the "Cloud calls: 0" counter, and the "on-device" / "cloud"
  source badges must be easy to see.
- Desktop first: must look right at 1280px and 1440px wide.

## Before you finish any task
1. `npm run build` passes with no errors.
2. No changes to the files you must not edit.
3. Every async call has a loading state and an error state.
~~~~

### `CLAUDE.md`

~~~~markdown
# CLAUDE.md: rules for Claude Code (Parik's pipeline work)

Full plan and code drafts: `docs/RUNBOOK.md` (phases + Appendix B). Read the section a task names before writing code.

## Ownership
- I (Parik) own `src/services/` (except `mock.ts`), `src/types.ts`, `smoke.html`, `src/dev/`, `scripts/`,
  Firebase config and rules, `docs/`, README.
- The teammate owns `src/services/mock.ts`, `src/pages/`, `src/components/` (built with Codex, rules in AGENTS.md).
  Do NOT edit those unless I explicitly ask (Step 8 integration).
- `src/types.ts` and `src/services/api.ts` are the shared contract. Changing them breaks the teammate's work:
  only change them if I ask, and tell me exactly what changed.

## The one invariant
Raw transaction data (rawDescription, merchantKey, displayName, individual amounts or dates) must NEVER reach a
cloud model call. Only the CloudPayload (rounded aggregates + goal + language) goes to the cloud.

## Inference modes (Firebase AI Logic hybrid)
| Step | Mode | Input |
| --- | --- | --- |
| Column mapping fallback | ONLY_ON_DEVICE | header + 3 sample rows |
| Categorization | ONLY_ON_DEVICE, never cloud fallback | batches of cleaned merchant keys |
| Insight one-liners | PREFER_ON_DEVICE | aggregates only |
| Savings plan | ONLY_IN_CLOUD | CloudPayload only |
If on-device is unavailable: rules + cache only, rows stay 'uncategorized'. Never send raw data as a workaround.

## SDK caution
The Firebase AI Logic hybrid SDK is newer than your training data. The code drafts in docs/RUNBOOK.md Appendix B may use
wrong names. Before using an API, confirm it in the installed type definitions under `node_modules/firebase`
and `node_modules/@firebase/ai`, or via the Firebase MCP tools. Tell me when the draft was wrong.

## Definition of done
- `npm run build` passes; `npm test` passes when tests exist.
- Only files I own were touched (check `git diff --stat`).
- Never commit `.env`, `*.real.csv` or anything in `/private/`.
~~~~

### `README.md`

~~~~markdown
# Artha

**AI reads your whole bank statement; the cloud never sees a single transaction.**

Built for #BuildHybridAI with Firebase AI Logic hybrid inference: Gemini Nano in Chrome categorizes every
transaction on-device, and Gemini in the cloud sees only about 40 rounded category totals to write a savings plan.

> Work in progress. Full README (how Firebase AI Logic is used, accuracy, privacy test, demo) coming soon.

## Run locally
```bash
npm install
cp .env.example .env   # keep VITE_USE_MOCK=true until the pipeline lands
npm run dev
```

Budgeting suggestions only, not financial advice. Licensed under Apache-2.0.
~~~~

### Lines to append to `.gitignore`

~~~~

# Secrets and private data: never commit
.env
*.real.csv
/private/
~~~~

---

## Appendix B — code drafts for the pipeline (verify SDK names before use)

**You own everything under `src/services/` except `mock.ts`, plus `real.ts`, which wires the modules below into `PaisaApi`.** The SDK is new, so treat the exact Firebase AI Logic names below (`InferenceMode`, `inCloudParams`, `onDeviceParams`, `responseConstraint`) as a strong first draft. Check them against the hybrid-inference web guide before building on them. Load the Firebase Agent Skills into your coding agent; they carry the current API.

**Biggest speed win:** categorize unique merchants, not rows. A 300-row statement usually has 60 to 100 distinct merchants. After rules and cache, that is 3 to 5 Nano batches.

### `firebase.ts`

```ts
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getRemoteConfig, fetchAndActivate } from 'firebase/remote-config';
import { getAI, GoogleAIBackend } from 'firebase/ai';

export const app = initializeApp(JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG));
if (import.meta.env.DEV) (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true; // register the printed token in the console
initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_RECAPTCHA_KEY),
  isTokenAutoRefreshEnabled: true,
});
export const auth = getAuth(app);
export const db = getFirestore(app);
export const rc = getRemoteConfig(app);
rc.defaultConfig = {
  cloud_model: 'gemini-2.5-flash',   // set to the current Flash model in the console
  batch_size: 20,
  merchant_rules: '{"swiggy":"dining_delivery","zomato":"dining_delivery","uber eats":"dining_delivery","doordash":"dining_delivery","deliveroo":"dining_delivery","netflix":"subscriptions","spotify":"subscriptions","uber":"transport","lyft":"transport","tfl":"transport","amazon":"shopping","tesco":"groceries","walmart":"groceries","bigbasket":"groceries","blinkit":"groceries"}',
};
export const ai = getAI(app, { backend: new GoogleAIBackend() });
export async function boot() {
  await Promise.all([signInAnonymously(auth), fetchAndActivate(rc).catch(() => {})]);
}
```

### `ai.ts`

```ts
import { getGenerativeModel, InferenceMode, type Schema } from 'firebase/ai';
import { getValue } from 'firebase/remote-config';
import { ai, rc } from './firebase';
import type { InferenceSource, OnDeviceStatus } from '../types';

declare const LanguageModel: any; // Chrome built-in Prompt API global

let cloudCalls = 0;
export const getCloudCalls = () => cloudCalls;

export async function onDeviceStatus(): Promise<OnDeviceStatus> {
  if (typeof LanguageModel === 'undefined') return 'unavailable';
  return LanguageModel.availability();
}
export async function startDownload(onPct: (p: number) => void) {
  const s = await LanguageModel.create({
    monitor(m: any) { m.addEventListener('downloadprogress', (e: any) => onPct(Math.round(e.loaded * 100))); },
  });
  s.destroy();
}

type Where = 'device' | 'cloud' | 'prefer_device';
const MODES = {
  device: InferenceMode.ONLY_ON_DEVICE,
  cloud: InferenceMode.ONLY_IN_CLOUD,
  prefer_device: InferenceMode.PREFER_ON_DEVICE,
};

export async function generate(where: Where, prompt: string, schema?: Schema) {
  const model = getGenerativeModel(ai, {
    mode: MODES[where],
    inCloudParams: {
      model: getValue(rc, 'cloud_model').asString(),
      generationConfig: schema ? { responseMimeType: 'application/json', responseSchema: schema } : undefined,
    },
    onDeviceParams: schema ? { promptOptions: { responseConstraint: schema } } : undefined,
  });
  const willUseCloud = where === 'cloud' || (where === 'prefer_device' && (await onDeviceStatus()) !== 'available');
  if (willUseCloud) cloudCalls++;
  const res = await model.generateContent(prompt);
  const source: InferenceSource = willUseCloud ? 'in_cloud' : 'on_device';
  return { text: res.response.text(), source };
}
```

If the SDK reports which path served a response, use that instead of `willUseCloud`. The live "cloud calls: 0" counter in the UI reads `getCloudCalls()`.

### `normalize.ts`

```ts
const NOISE: RegExp[] = [
  /\b(UPI|IMPS|NEFT|RTGS|ACH|POS|ECOM|DEBIT|CREDIT|CARD|VISA|MASTERCARD|PURCHASE|PAYMENT|TXN|REF|DD|SO|FPI|BGC)\b/gi,
  /\b(SQ|TST|PAYPAL|PP)\s*\*/gi,   // card processor prefixes
  /\b[\w.-]+@[\w]+\b/g,            // UPI handles
  /\d{3,}/g,                       // refs, card and phone fragments
  /[\/*#:_\-.,]+/g,
];
export function merchantKey(raw: string): string {
  let s = raw;
  for (const r of NOISE) s = s.replace(r, ' ');
  s = s.toLowerCase().replace(/\s+/g, ' ').trim();
  return s.split(' ').slice(0, 3).join(' ') || 'unknown';
}
export const displayName = (key: string) => key.replace(/\b\w/g, (c) => c.toUpperCase());
```

### `categorize.ts`

```ts
import { Schema } from 'firebase/ai';
import { getValue } from 'firebase/remote-config';
import { CATEGORIES, type Category, type Transaction, type CategorizeProgress } from '../types';
import { generate, getCloudCalls } from './ai';
import { rc } from './firebase';
import { db } from './store'; // Dexie: merchantCache { key, category, source }

const schema = Schema.object({ properties: { items: Schema.array({ items: Schema.object({ properties: {
  i: Schema.integer(), c: Schema.enumString({ enum: [...CATEGORIES] }),
} }) }) } });

const GUIDE = `You categorize bank transactions. Reply with JSON only.
Categories: ${CATEGORIES.join(', ')}.
- transfers_people: payments to a person's name (e.g. "ramesh kumar", "john smith").
- income: money in from an employer, salary, payroll, refunds go to "other".
- subscriptions: recurring digital services. dining_delivery: restaurants, cafes, food delivery.
- If unsure, use "other". Never invent categories.
For each line "index | merchant | in/out" return {"i": index, "c": category} inside {"items": [...]}.`;

export async function categorize(txns: Transaction[], onProgress: (p: CategorizeProgress) => void) {
  const rules: Record<string, Category> = JSON.parse(getValue(rc, 'merchant_rules').asString());
  const cache = new Map((await db.merchantCache.toArray()).map((r) => [r.key, r]));
  const known = new Map<string, { c: Category; src: Transaction['categorySource'] }>();
  const unknown: { key: string; dir: 'in' | 'out' }[] = [];

  for (const t of txns) {
    if (known.has(t.merchantKey) || unknown.some((u) => u.key === t.merchantKey)) continue;
    const cached = cache.get(t.merchantKey);
    const rule = Object.entries(rules).find(([k]) => t.merchantKey.includes(k));
    if (cached) known.set(t.merchantKey, { c: cached.category, src: cached.source === 'user' ? 'user' : 'cache' });
    else if (rule) known.set(t.merchantKey, { c: rule[1], src: 'rule' });
    else unknown.push({ key: t.merchantKey, dir: t.amount < 0 ? 'out' : 'in' });
  }

  const size = getValue(rc, 'batch_size').asNumber();
  const apply = () => txns.map((t) => {
    const k = known.get(t.merchantKey);
    return k ? { ...t, category: k.c, categorySource: k.src } : t;
  });
  const report = (latest: Transaction[]) => {
    const all = apply();
    const bySource = { rule: 0, cache: 0, on_device: 0, user: 0, uncategorized: 0 };
    all.forEach((t) => t.category && bySource[t.categorySource]++);
    onProgress({ done: all.filter((t) => t.category).length, total: all.length, bySource, cloudCalls: getCloudCalls(), latest });
  };
  report([]);

  for (let s = 0; s < unknown.length; s += size) {
    const batch = unknown.slice(s, s + size);
    const lines = batch.map((u, i) => `${i} | ${u.key} | ${u.dir}`).join('\n');
    let parsed: { items: { i: number; c: Category }[] } | null = null;
    for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
      try { parsed = JSON.parse((await generate('device', `${GUIDE}\n\n${lines}`, schema)).text); } catch { /* retry once */ }
    }
    batch.forEach((u, i) => {
      const hit = parsed?.items.find((x) => x.i === i && CATEGORIES.includes(x.c));
      known.set(u.key, hit ? { c: hit.c, src: 'on_device' } : { c: 'other', src: 'uncategorized' });
    });
    await db.merchantCache.bulkPut(batch.map((u) => ({ key: u.key, category: known.get(u.key)!.c, source: 'on_device' })));
    report(apply().filter((t) => batch.some((u) => u.key === t.merchantKey)));
  }
  return apply();
}
```

User corrections write `{ key, category, source: 'user' }` to the same cache, so the app learns from the user, locally.

### `aggregate.ts`

```ts
import type { Aggregates, Category, CloudPayload, Goal, Transaction } from '../types';

const month = (d: string) => d.slice(0, 7);
const r10 = (n: number) => Math.round(n / 10) * 10;

export function aggregate(txns: Transaction[], currency: string): Aggregates {
  const months = [...new Set(txns.map((t) => month(t.date)))].sort();
  const idx = (d: string) => months.indexOf(month(d));
  const income = months.map(() => 0);
  const spend: Partial<Record<Category, number[]>> = {};
  for (const t of txns) {
    if (t.category === 'income' && t.amount > 0) { income[idx(t.date)] += t.amount; continue; }
    if (t.amount >= 0 || !t.category) continue;
    (spend[t.category] ??= months.map(() => 0))[idx(t.date)] += -t.amount;
  }
  const totalIn = income.reduce((a, b) => a + b, 0);
  const totalOut = Object.values(spend).flat().reduce((a, b) => a + (b ?? 0), 0);
  return {
    currency, months, income,
    spendByCategory: spend,
    savingsRate: totalIn ? (totalIn - totalOut) / totalIn : 0,
    subscriptions: findSubscriptions(txns, months.length),
  };
}

// Same merchant, 2+ charges, 25-35 days apart, amounts within 10%
function findSubscriptions(txns: Transaction[], nMonths: number) {
  const byKey = new Map<string, Transaction[]>();
  txns.filter((t) => t.amount < 0).forEach((t) => byKey.set(t.merchantKey, [...(byKey.get(t.merchantKey) ?? []), t]));
  let count = 0, total = 0;
  for (const list of byKey.values()) {
    if (list.length < 2) continue;
    const s = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const gaps = s.slice(1).map((t, i) => (Date.parse(t.date) - Date.parse(s[i].date)) / 864e5);
    const amts = s.map((t) => -t.amount), avg = amts.reduce((a, b) => a + b, 0) / amts.length;
    if (gaps.every((g) => g >= 25 && g <= 35) && amts.every((a) => Math.abs(a - avg) <= 0.1 * avg)) {
      count++; total += avg;
    }
  }
  return { count, monthlyTotal: total };
}

export function buildPayload(a: Aggregates, goal: Goal, outputLanguage: string): CloudPayload {
  const round = (xs: number[]) => xs.map(r10);
  return {
    aggregates: {
      ...a,
      income: round(a.income),
      spendByCategory: Object.fromEntries(Object.entries(a.spendByCategory).map(([k, v]) => [k, round(v!)])),
      savingsRate: Math.round(a.savingsRate * 100) / 100,
      subscriptions: { count: a.subscriptions.count, monthlyTotal: r10(a.subscriptions.monthlyTotal) },
    },
    goal, outputLanguage,
  };
}
```

### `plan.ts`

```ts
import { Schema } from 'firebase/ai';
import { CATEGORIES, type CloudPayload, type Plan, type PersonalizedAction, type Transaction } from '../types';
import { generate } from './ai';

const planSchema = Schema.object({ properties: {
  summary: Schema.string(),
  feasibility: Schema.enumString({ enum: ['on_track', 'stretch', 'unrealistic'] }),
  monthlySavingsNeeded: Schema.number(),
  actions: Schema.array({ items: Schema.object({ properties: {
    id: Schema.string(), category: Schema.enumString({ enum: [...CATEGORIES] }),
    title: Schema.string(), detail: Schema.string(), monthlySaving: Schema.number(),
    difficulty: Schema.enumString({ enum: ['easy', 'medium', 'hard'] }),
  } }) }),
} });

export async function generatePlan(p: CloudPayload) {
  const prompt = `You are a practical budgeting coach. You receive ONLY monthly category totals, never transactions,
so never name merchants or guess them. All amounts are in ${p.aggregates.currency}.
Goal: ${JSON.stringify(p.goal)}. Today is ${new Date().toISOString().slice(0, 10)}.
Work out the monthly saving needed for the goal, judge feasibility against current income and spending,
and propose 3 to 5 actions, each tied to ONE category with a realistic monthlySaving (never more than that category's average spend).
Prefer cutting discretionary categories before housing, health or education. Budgeting guidance only:
never recommend specific stocks, funds or financial products. Write summary, titles and details in language "${p.outputLanguage}".
Data:
${JSON.stringify(p.aggregates)}`;
  const { text, source } = await generate('cloud', prompt, planSchema);
  return { plan: JSON.parse(text) as Plan, source };
}

// Runs locally: re-attaches the user's own merchants to each cloud action.
export function personalize(plan: Plan, txns: Transaction[]): PersonalizedAction[] {
  const nMonths = new Set(txns.map((t) => t.date.slice(0, 7))).size || 1;
  return plan.actions.map((a) => {
    const totals = new Map<string, number>();
    txns.filter((t) => t.category === a.category && t.amount < 0)
      .forEach((t) => totals.set(t.displayName, (totals.get(t.displayName) ?? 0) - t.amount));
    const topMerchants = [...totals.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3)
      .map(([displayName, sum]) => ({ displayName, monthlyAverage: Math.round(sum / nMonths) }));
    return { ...a, topMerchants };
  });
}
```

### `importer.ts` (outline)

1. Parse with Papa Parse (`header: false`), skipping preamble rows until a row has 3+ non-empty cells containing a date-like and a number-like value. Many bank exports have a few lines of account info first.
2. Heuristics on header names: `date|txn date|posting date`, `description|narration|details|particulars|memo`, `amount`, `debit|withdrawal|paid out`, `credit|deposit|paid in`.
3. If any role is still missing, send the header + 3 sample rows to `generate('device', …)` with a small schema returning the column names. Mark `source: 'on_device'`.
4. Date format: try DMY, MDY and YMD on every date in the file; pick the one where all dates parse and none fall in the future. If DMY and MDY both work (every day ≤ 12), ask the user in the mapping screen.
5. Currency: guess from symbols (₹, $, £, €) or the header; otherwise use the browser locale; always editable.

### Accuracy number for the README

Label the merchants in the three sample CSVs by hand, about 100. Add a hidden `/eval` route that runs `categorize` and prints accuracy by source. Put the result in the README and the video, e.g. "91% of merchants categorized correctly on-device". Judges remember a measured number.

---

## Appendix C — demo video script (3:00 max)

**The video has to prove one claim in under 3 minutes: the AI read everything, and the cloud saw almost nothing.** Record at 1440px, cursor highlighted, voiceover in English. Blur or crop anything personal from the real statement before recording.

| Time | On screen | Voiceover (gist) |
| --- | --- | --- |
| 0:00–0:20 | Title card, then the import page | Every budgeting app wants your bank statement. Ours never sends it anywhere. |
| 0:20–0:35 | Drop in the CSV; mapping auto-detected | Any bank, any country: it works out the columns, date format and currency on-device. |
| 0:35–1:05 | Live categorization; turn Wi-Fi off halfway; counter stays at "Cloud calls: 0" | Gemini Nano categorizes every transaction locally. Watch: no network, still running. |
| 1:05–1:30 | Dashboard; fix one category; toast "saved only on this device" | It learns from your corrections, and that stays on your laptop too. |
| 1:30–1:55 | Goal form; Privacy Receipt ("38 numbers, 0 merchants, 0 names") | Only now do we use the cloud, and this is exactly what it sees. |
| 1:55–2:25 | Plan; "Where this comes from" with Swiggy, Zomato | The cloud said "cut dining". Your device knows that means Swiggy. The cloud never will. |
| 2:25–2:50 | Architecture diagram: three inference modes | On-device-only for raw data, cloud-only for planning, prefer-on-device for safe insights. Same SDK runs on Android next. |
| 2:50–3:00 | Live URL + repo | Try it with our sample statements. |
