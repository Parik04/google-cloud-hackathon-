# Demo video script (≤ 3:00, English, public YouTube)

**One claim to prove: the AI read everything, and the cloud saw almost nothing.**

Record on a machine where Gemini Nano is **available** (see [`ROHAN_LAPTOP.md`](ROHAN_LAPTOP.md)), in Chrome at
1440px wide, cursor highlighting on, dark or light theme consistently. Use the **India** sample (it shows the
preview + mapping screens and has recognizable merchants). Do one full rehearsal first so the merchant cache is
warm only if you want a fast take: for the categorization shot, **clear site data first** (DevTools → Application →
Storage → Clear site data) so Nano visibly does the work.

Before recording, have ready: the live URL, the repo URL, and the architecture slide (last section).

| Time | On screen | Voiceover (say roughly this) |
| --- | --- | --- |
| 0:00–0:15 | Landing page "Your money. Your privacy.", then click **Privacy** in the nav: "Stays on your device / Shared for your plan" | "Every budgeting app wants your bank statement. Artha reads all of it with AI, and the cloud never sees a single transaction." |
| 0:15–0:30 | Import page "Clarity begins here.": point at the on-device status line ("Gemini Nano is ready"), click **India (INR)** | "Gemini Nano runs right here in Chrome. Let's load a bank statement." |
| 0:30–0:45 | "Here's your statement." → **Continue** → "One last check.": columns, DMY and INR already filled in; click **Confirm currency**, **Analyze my spending** | "Any bank, any country: it skips the bank's header lines and works out the columns, date format and currency, locally." |
| 0:45–1:15 | "Making sense of your spending.": progress, **Cloud calls: 0**, on-device count rising. **Turn Wi-Fi off halfway** (show the menu-bar icon); it keeps going | "Gemini Nano is categorizing 145 transactions on this laptop. Cloud calls: zero. I'll even turn the Wi-Fi off: still running." |
| 1:15–1:35 | "Your money, in focus.": category breakdown; **Transactions** tab, change one merchant's category, show the confirmation | "It learns from my corrections, and those stay on this device too." Turn Wi-Fi back on. |
| 1:35–2:00 | "What's your next goal?": Emergency fund, ₹1,00,000, 6 months → "Your data. Your decision.": the rounded totals, then **View exact data to be shared** | "Only now do we use the cloud, and this is exactly what it gets: 48 rounded numbers and my goal. Zero merchants, zero names, zero dates." |
| 2:00–2:25 | **Approve & generate plan** → "Your path forward.": the note "Written by cloud Gemini from your Privacy Receipt only…", then an action card with **Swiggy / Zomato** under "Personalized on your device" | "Cloud Gemini says: cut food delivery. My device knows that means Swiggy and Zomato. The cloud never will." |
| 2:25–2:50 | Architecture slide (below) | "Firebase AI Logic hybrid inference, chosen per step: on-device only for raw data, cloud only for the plan, prefer on-device for safe insights. Over 90% of transactions categorized correctly, with zero cloud calls. And the same SDK runs on Android next." |
| 2:50–3:00 | Live URL + repo URL on screen | "Try it with our sample statements at hybrid-ai-hackathon-61738.web.app." |

## Architecture slide (one static frame)

```
 Bank CSV ──► [ON-DEVICE · Gemini Nano in Chrome]
               ├─ column mapping        ONLY_ON_DEVICE   (header + 3 rows)
               ├─ categorization        ONLY_ON_DEVICE   (merchant keys, never cloud)
               └─ insights              PREFER_ON_DEVICE (rounded totals only)
                        │
                Privacy Receipt: 48 rounded numbers + goal   ← user approves
                        ▼
              [CLOUD · Gemini]  savings plan   ONLY_IN_CLOUD
                        │
                        ▼
   [ON-DEVICE] personalize(): attaches your own merchants to each step
```

## Checklist

- [ ] Nano status shows "ready" on the import page before you start.
- [ ] No real personal data on screen (sample statement only; close other tabs, hide bookmarks bar).
- [ ] Under 3:00. English. Upload to YouTube as **Public** (or Unlisted only if the rules allow; Public is safest).
- [ ] Paste the link into `README.md` ("Demo video") and `docs/DEVPOST.md`.
