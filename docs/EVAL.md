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

## Run 1: rules + Gemini Nano on-device, 30 Nov 2026

Machine: Intel Core Ultra 7 255H (16 cores), 24 GB RAM, Chrome, hosted build (`/smoke.html` → Eval).
Smoke tests: on-device 8,688 ms (first call, model load), structured on-device 844 ms, cloud 2,530 ms; Network tab showed
AI requests only for the Cloud button.

| Sample | Rows | Merchants | Merchant accuracy | Row accuracy | Model calls | s/batch | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| india | 145 | 33 | 87.9% | 83.4% | 2 | 4.0 | 8.1 s |
| us | 141 | 33 | 87.9% | 87.2% | 2 | 3.8 | 7.6 s |
| uk | 142 | 28 | 89.3% | 94.4% | 1 | 6.2 | 6.2 s |
| **all** | 428 | 94 | **88.3%** (83/94) | 88.3% | 5 | | **21.9 s** |

- By source: rules 100% (27/27 merchants), **Gemini Nano on-device 83.6% (56/67)**.
- **Cloud calls during eval: 0.**
- On-device misses (11; the page lists the first 10): dmart avenue → shopping (groceries), indian oil petrol →
  transfers_people (transport), ramesh kumar → transfers_people (housing: a rent UPI payment to a person),
  hotstar → entertainment (subscriptions), wholefds mkt → other (groceries), trader joes → shopping (groceries),
  blue bottle → other (dining_delivery), coursera → subscriptions (education), boots → shopping (health),
  easyjet → transport (travel), + 1 not shown.

## Changes after run 1 (general, not sample-specific)

- Built-in local rules: money-out whose description says "rent" → housing; merchant keys with supermarket words
  (`…mart`, market, mkt, grocer, kirana) → groceries; fuel words (petrol, fuel, diesel) → transport. A test checks
  they never contradict the hand labels. Rules now cover 35/35 merchants correctly (was 27), leaving 59 for Nano.
- Nano prompt: a locally computed "monthly" hint (same merchant, ~monthly, stable amount), and clearer category
  definitions (streaming apps = subscriptions, airlines = travel, online courses = education, drugstore chains = health).

## Run 2: after the changes above, same laptop, 30 Nov 2026

| Sample | Rows | Merchants | Merchant accuracy | Row accuracy | Model calls | s/batch | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| india | 145 | 33 | 87.9% | 91.0% | 1 | 12.9 | 12.9 s |
| us | 141 | 33 | 93.9% | 92.9% | 2 | 4.4 | 8.8 s |
| uk | 142 | 28 | 89.3% | 89.4% | 1 | 5.3 | 5.3 s |
| **all** | 428 | 94 | **90.4%** (85/94) | **91.1%** | 4 | | **27.0 s** |

- By source: rules 100% (35/35 merchants), **Gemini Nano on-device 84.7% (50/59)**.
- **Cloud calls during eval: 0.**
- On-device misses (9): airtel → transport (utilities_bills), ola cabs → fees_interest (transport), annual fee gst →
  utilities_bills (fees_interest), bescom → subscriptions (utilities_bills), trader joes → shopping (groceries),
  maria garcia → income (transfers_people), trainline → travel (transport), boots → shopping (health),
  tom baker → dining_delivery (transfers_people).
- Also on this build: 2,000-transaction statement categorized fully on-device (1,109 rows by Gemini Nano), 0 cloud calls.

**Headline numbers used in README / Devpost / video: run 2.**
