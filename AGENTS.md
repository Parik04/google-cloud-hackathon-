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
