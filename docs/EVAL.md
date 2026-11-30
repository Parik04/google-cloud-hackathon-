# Categorization eval

Run: `npm run dev` → `http://localhost:5173/smoke.html` → **Eval**. Compares `categorize()` (rules + cache + on-device
Gemini Nano, never cloud) against `public/samples/labels.json` for the three synthetic statements.

## Baseline: no on-device model (rules only), 30 Nov 2026

| Sample | Rows | Merchants | Merchant accuracy | Row accuracy |
| --- | --- | --- | --- | --- |
| india | 145 | 33 | 24.2% | 38.6% |
| us | 141 | 33 | 27.3% | 30.5% |
| uk | 142 | 28 | 25.0% | 36.6% |
| **all** | 428 | 94 | **25.5%** | 35.3% |

- Rules: 24/24 merchants correct (100%). Remaining 70 merchants stay `uncategorized` (left for the on-device model).
- Cloud calls during eval: **0**.

## With Gemini Nano on-device

_TODO: run on a machine with the model (needs ~22 GB free disk). Target ≥ 85% on-device, < 60 s per sample, 0 cloud calls._
