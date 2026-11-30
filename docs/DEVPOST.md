# Devpost submission text: Artha

> Paste each section into the Devpost form. Replace every **[FILL]** before submitting
> (video link).

**Project name:** Artha

**Tagline (≤ 60 chars):** AI reads your bank statement. The cloud never sees it.

**Platform:** Web (Chrome)

**Image gallery (upload in this order):** `docs/images/architecture.svg` (if Devpost rejects SVG: open it on GitHub and take a screenshot, Cmd+Shift+4),
`docs/images/privacy-receipt.jpg`, `docs/images/plan-personalized.jpg`, plus Rohan's categorization screenshot (Nano running,
mid-spiral) and dashboard screenshot. Thumbnail: the categorization screenshot.

**Links:** live app https://hybrid-ai-hackathon-61738.web.app · repo https://github.com/Parik04/google-cloud-hackathon- ·
video **[FILL: YouTube link]**

---

## Inspiration

Every budgeting app asks for the same thing: your full bank statement. That file is the most private document most
people own: who you pay rent to, which friends you split dinners with, where you shop at 2 a.m. Yet the hard part
of budgeting (reading hundreds of messy lines like `UPI-SWIGGY-swiggy@icici-412345678901-Payment`) is exactly the
kind of work a small on-device model can do. We wanted the useful AI without the trade.

## What it does

1. **Import any bank CSV.** Artha skips the bank's preamble lines and detects the date, description and amount
   columns, the date format and the currency. Our samples cover India (HDFC-style), the US (Chase-style) and the UK.
2. **Categorize on-device.** Gemini Nano, running in Chrome, sorts every merchant into 16 budget categories. The
   screen shows **Cloud calls: 0** and **Requests to other servers during analysis: 0**. That second number is read from the
   browser's own network log, not our code, and it keeps working with Wi-Fi off.
3. **Learn locally.** Fix a category once and Artha re-applies it to every transaction from that merchant, stored
   only in the browser.
4. **The Privacy Receipt.** To make a savings plan, Artha shows exactly what will leave the device: for a 145-row
   statement, **48 rounded numbers** (monthly income and per-category spend, savings rate, subscriptions) plus your
   goal. **0 merchants, 0 names, 0 dates.** You approve it before anything is sent.
5. **Cloud plan, local personalization.** Cloud Gemini writes a plan from those totals ("cut dining by 1,500/month").
   Back on your device, Artha attaches *your* merchants to each step ("Swiggy ~2,767/mo, Zomato ~1,710/mo"). The
   cloud never learns them.

## How we built it

Vite + React + TypeScript, with **Firebase AI Logic hybrid inference** (`firebase/ai`, Gemini Developer API backend).
Every model call goes through one wrapper, and each step picks its inference mode on purpose:

| Step | Mode | Input |
| --- | --- | --- |
| Column mapping for unknown formats | `ONLY_ON_DEVICE` | header + 3 sample rows |
| Categorization | `ONLY_ON_DEVICE`, no cloud fallback | batches of cleaned merchant keys |
| Insight one-liners | `PREFER_ON_DEVICE` | rounded aggregates only |
| Savings plan | `ONLY_IN_CLOUD` | the Privacy Receipt only |

- Structured output on both sides: `responseSchema` in the cloud, `responseConstraint` for Chrome's Prompt API,
  built with the SDK's `Schema` builder; every reply is validated against our category list.
- We categorize **unique merchants, not rows**: a 145-row statement has 33 merchants, so after rules and cache it
  takes only a couple of Nano batches.
- The plan's arithmetic (months left, saving needed, current surplus) is computed locally and handed to the model;
  each action's saving is capped at that category's actual average.
- Other Firebase products: **Hosting**, **Anonymous Auth** + **Cloud Firestore** (saved plans contain only the
  Privacy Receipt, protected by owner-only security rules), **Remote Config** (model name, batch size, merchant
  rules), and **App Check** support with debug tokens.

## Challenges we ran into

- **A silent cloud fallback in "on-device only" mode.** Reading the SDK source, we found that when
  `window.LanguageModel` doesn't exist, no on-device adapter is created and even `ONLY_ON_DEVICE` requests go to
  the cloud. For a privacy app that's the one thing that must never happen. Artha now checks the model's availability
  itself, refuses to call the SDK otherwise, and asserts `inferenceSource === 'on_device'` on every response.
- **Bank statements are chaos.** Preamble lines, two-digit years, `£` inside values, debit/credit vs signed amounts,
  ambiguous DD/MM vs MM/DD dates. We built heuristics plus an on-device fallback and a confirmation screen.
- **LLMs and arithmetic.** In our first test, the cloud model was off by 10× on the monthly saving needed. We now
  compute every number locally and let the model do what it's good at: judgement and wording.
- **Hardware reality.** Gemini Nano needs about 22 GB of free disk space, which one of our laptops didn't have, so
  we designed a graceful no-model path (rules + cache, the rest stays "uncategorized", never a cloud workaround).

## Accomplishments that we're proud of

- **91.1%** of transactions (**90.4%** of merchants) categorized correctly by rules + Gemini Nano on-device across three
  synthetic statements (428 transactions, 94 merchants), with **0 cloud calls**, measured by a built-in eval. A
  2,000-transaction statement also runs fully on-device.
- A **privacy test** in CI: for each sample statement it builds the payload and both cloud prompts and asserts that no
  merchant, name, description, date or transaction id appears anywhere, and that every amount is rounded.
- The whole flow works offline up to the moment you ask for a plan.
- 96 automated tests across the pipeline and UI.

## What we learned

Hybrid inference is most powerful when you choose the mode per step, not per app. "Prefer on-device" is a
performance setting; "only on-device" is a privacy promise, and it should be enforced in code, not assumed.

## What's next for Artha

- Android with Gemini Nano through the same Firebase AI Logic SDK: same modes, same Privacy Receipt.
- PDF statements, multiple accounts, recurring-bill reminders and plans in more languages.

## Built with

firebase-ai-logic, gemini-nano, gemini, chrome-prompt-api, firebase-hosting, cloud-firestore, firebase-auth,
firebase-remote-config, firebase-app-check, react, typescript, vite, tailwindcss, recharts, dexie, papaparse

*Budgeting suggestions only, not financial advice.*
