# Devpost submission: field-by-field answers

Copy each answer into the matching Devpost field. Everything marked **YOU** is a personal fact or legal confirmation that
only you (and Rohan) can give.

---

## 1. Project overview

**Project name**
```
Artha
```

**Elevator pitch** (≤ 200 characters)
```
A budgeting app where Gemini Nano reads your whole bank statement on your device, and the cloud only ever sees 48 rounded numbers you approve. Hybrid AI with Firebase AI Logic.
```

---

## 2. Project details

**About the project**: paste everything in [`DEVPOST.md`](DEVPOST.md) from `## Inspiration` down to (and including)
`## What's next for Artha` and its bullets. It is already Markdown. Optionally add the diagram right after
"How we built it" with:
```
![Architecture](https://raw.githubusercontent.com/Parik04/google-cloud-hackathon-/main/docs/images/architecture.png)
```

**Built with** (one tag at a time)
```
firebase-ai-logic, gemini-nano, gemini, chrome-prompt-api, firebase-hosting, cloud-firestore, firebase-authentication, firebase-remote-config, firebase-app-check, react, typescript, vite, tailwindcss, recharts, dexie, papaparse, indexeddb
```

**"Try it out" links** (add both)
```
https://hybrid-ai-hackathon-61738.web.app
https://github.com/Parik04/google-cloud-hackathon-
```

**Image gallery** (JPG/PNG, 3:2 ratio looks best): upload in this order. Download them from the repo's `docs/images/` folder
(open file → "Download raw file").
1. `architecture.png`: the architecture diagram
2. Rohan's categorization screenshot (spiral, Cloud calls 0, on-device count): **also use as the thumbnail**
3. `privacy-receipt.jpg`
4. `plan-personalized.jpg`
5. Rohan's dashboard screenshot

**Demo video URL**: the YouTube link (Public or Unlisted, ≤ 3:00).

---

## 3. Additional info (judges)

**Submitter type**: **YOU**: Team (Parik + Rohan).

**Country of residence**: **YOU** (e.g. India).

**Organization name**: leave empty (unless you're submitting for an organization).

**Start date (MM-DD-YY)**
```
11-28-26
```
(first commit of the frontend: 28 Nov 2026; pipeline started 29 Nov 2026)

**New or existed before Nov 11, 2026?**: **New**. Built entirely during the submission period.

**Platform(s)**: **Web (Chrome)**

**Explain how your project meets the main technology requirement**
```
Artha uses Firebase AI Logic's hybrid inference (firebase/ai: getAI with GoogleAIBackend and getGenerativeModel with mode, onDeviceParams and inCloudParams), called at runtime from src/services/ai.ts, and picks the inference mode per step:

- Column mapping for unknown bank formats: ONLY_ON_DEVICE (header + 3 rows)
- Transaction categorization: ONLY_ON_DEVICE with no cloud fallback (Gemini Nano in Chrome, structured output via responseConstraint)
- Insight one-liners: PREFER_ON_DEVICE (rounded aggregates only)
- Savings plan: ONLY_IN_CLOUD (Gemini, structured output via responseSchema), receiving only the user-approved "Privacy Receipt" (48 rounded numbers + goal)

Raw transactions never reach a cloud model. We verified this with an automated privacy test (no merchant, name, description, date or id in any cloud payload or prompt) and with a live readout of requests to other servers during analysis (0), measured by the browser's own Resource Timing log. In our eval, rules + Gemini Nano categorized 91.1% of 428 transactions correctly with 0 cloud calls. We also found and guarded against an SDK edge case: without window.LanguageModel, ONLY_ON_DEVICE requests were routed to the cloud; Artha checks availability itself and asserts inferenceSource === 'on_device'.

Other Firebase products: Hosting, Anonymous Auth, Cloud Firestore (owner-only rules), Remote Config, App Check support.
```

**URL to a working demo**
```
https://hybrid-ai-hackathon-61738.web.app
```

**Testing instructions**
```
No login or credentials needed.
1. Use desktop Chrome. On-device features need Gemini Nano (the import page shows its status and a Download button; see chrome://on-device-internals; Chrome needs ~22 GB free disk). Without Nano the app still works: known merchants are categorized by rules and the rest stay "uncategorized", never sent to the cloud.
2. Open the app → "Try with sample data", or choose India / US / UK (synthetic statements with fictional people and companies). Or upload any bank CSV; it never leaves the browser.
3. India/US: confirm the detected columns and currency → "Analyze my spending". Watch "Cloud calls: 0" and "Requests to other servers during analysis: 0". You can turn Wi-Fi off here.
4. Explore the dashboard (fix a category on the Transactions tab; see Insights) → "Create my financial plan" → choose a goal → review the Privacy Receipt ("View exact data to be shared") → "Approve & generate plan" (needs internet; the only cloud step).
5. Developer page with the accuracy eval and raw API tests: https://hybrid-ai-hackathon-61738.web.app/smoke.html
```

**URL to your open-source license**
```
https://github.com/Parik04/google-cloud-hackathon-/blob/main/LICENSE
```
(GitHub already detects it as Apache-2.0.)

**Three eligibility checkboxes**: **YOU and Rohan must confirm these yourselves** (age of majority, eligible
jurisdiction, not affiliated with the sponsors). Only tick them if they're true.

---

## 4. Before you click Submit

- [ ] GitHub repo page → ⚙️ next to **About** → Description:
      `Budgeting with Gemini Nano on-device + Firebase AI Logic. The cloud sees only 48 rounded numbers.`
      Website: `https://hybrid-ai-hackathon-61738.web.app` → Save.
- [ ] Add Rohan as a team member on the Devpost project (Devpost → project → "Manage team").
- [ ] Video link added in Devpost (and send it to Claude for the README).
- [ ] Submit before **Tue 1 Dec 2026, 03:30 IST**. You can still edit after submitting until the deadline.
