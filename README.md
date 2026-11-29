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
