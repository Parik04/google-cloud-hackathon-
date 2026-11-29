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
