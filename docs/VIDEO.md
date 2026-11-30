# Artha demo video: final recording script (≤ 3:00)

**The one claim to prove:** the AI reads the whole statement on this laptop, and the cloud sees only 48 rounded numbers.

---

## A. Set up before recording (10 min)

1. **Chrome** (not Safari or Edge), window about **1440 px wide**. Close other tabs, hide the bookmarks bar
   (Ctrl/Cmd+Shift+B), turn on Do Not Disturb.
2. Open **https://hybrid-ai-hackathon-61738.web.app** and hard-reload (**Ctrl+Shift+R**).
3. **Clear old data** so Gemini Nano does real work on camera: **F12** → **Application** → **Storage** →
   **Clear site data** → reload.
4. Open DevTools **docked on the right** (⋮ in DevTools → Dock side → right), **Network** tab, filter **Fetch/XHR**.
   Keep it narrow (about ⅓ of the screen).
5. Have a second tab ready with the architecture diagram:
   **https://github.com/Parik04/google-cloud-hackathon-/blob/main/docs/images/architecture.svg**
6. **Rehearse once** end to end. Then repeat step 3 (Clear site data + reload) before the real take.
7. Start the screen recorder with the microphone on. Speak calmly; the lines below are a guide, not a script to read word
   for word.

---

## B. Shot list

| Time | Do this on screen | Say (roughly) |
| --- | --- | --- |
| **0:00–0:12** | Landing page "Your money. Your privacy." Pause 2 s. | "Every budgeting app wants your bank statement. Artha reads all of it with AI, and the cloud never sees a single transaction." |
| **0:12–0:22** | Click **Privacy** in the top nav. It scrolls to "Private by design.": point the cursor at **Stays on your device**, then **Shared for your plan**. | "Here's the deal: your statement, merchants and transactions stay on this device. Only rounded totals are ever shared, and only when you approve." |
| **0:22–0:32** | Scroll up, click **Get started**. On "Clarity begins here.", point at the line **"On-device AI (Gemini Nano) is ready"**. Wait 3 s on this page. | "Gemini Nano runs right here inside Chrome, through Firebase AI Logic." |
| **0:32–0:45** | Click **India (INR)**. On "Here's your statement." click **Continue →**. On "One last check." point at Date / Narration / Withdrawal / Deposit / DMY / INR, then click **Confirm currency**. | "Any bank format: it skips the bank's header lines and works out the columns, date format and currency, on-device." |
| **0:45–0:50** | **Turn Wi-Fi off** (show the Wi-Fi icon going off). In DevTools click the 🚫 **Clear** button so the Network list is empty. | "Now I'll go offline." |
| **0:50–1:15** | Click **Analyze my spending →**. Hold on "Making sense of your spending.": the spiral, **Cloud calls: 0**, the **on-device** count rising, **Requests to other servers during analysis: 0**, and the **empty** Network panel. Wait for the tick. | "Gemini Nano is categorizing 145 transactions on this laptop. No Wi-Fi. Cloud calls: zero. And this second number comes from the browser's own network log: zero requests left this page." |
| **1:15–1:30** | Click **Explore my spending →**. "Your money, in focus.": hover the category breakdown for 2 s. | "Here's where my money actually goes, computed locally." |
| **1:30–1:42** | Click the **Transactions** tab. Pick any row and change its category in the dropdown; show the confirmation message. | "If it gets one wrong, I fix it once and it learns that merchant, stored only on this device." |
| **1:42–1:52** | Click the **Insights** tab. Point at the small **"· on-device"** label after an insight. | "Even these insights were written on-device, from totals only." |
| **1:52–2:08** | Click **Create my financial plan →**. "What's your next goal?": click **Emergency fund**, type **100000**, Time frame **6 months**, click **Continue →**. On "Your data. Your decision.", point at the rounded totals, then click **View exact data to be shared** and scroll through it briefly. | "Now I want a savings plan, and that's the only step that uses the cloud. This is exactly what gets sent: 48 rounded numbers and my goal. No merchants, no names, no dates." |
| **2:08–2:25** | **Turn Wi-Fi back on.** Clear the Network panel again. Click **Approve & generate plan →**. Point at the **one** `generateContent` request that appears in Network. | "I approve it, and that's the single cloud request in this whole session." |
| **2:25–2:42** | "Your path forward.": point at **"Written by cloud Gemini from your Privacy Receipt only…"**. Scroll to **Make it happen.** and point at **Personalized on your device: Swiggy / Zomato** under "Reduce food delivery". | "Cloud Gemini says: cut food delivery. My laptop knows that means Swiggy and Zomato, and adds them locally. The cloud never learns them." |
| **2:42–2:55** | Switch to the architecture diagram tab. | "That's Firebase AI Logic hybrid inference, chosen per step: on-device only for raw data, cloud only for the plan, prefer on-device for insights. Over 90% of transactions categorized correctly, with zero cloud calls." |
| **2:55–3:00** | Back to the app tab; show the address bar **hybrid-ai-hackathon-61738.web.app**. | "Try it yourself with our sample statements. Artha." |

---

## C. If something goes wrong while recording

| Problem | Fix |
| --- | --- |
| Import page says Nano is **not** ready | Stop. Check `chrome://on-device-internals`, reload, wait until it says ready. |
| Categorization finishes instantly with **on-device: 0** | Old cache. Clear site data (step A3), reload, start from the landing page. |
| Network panel shows requests **before** you click Analyze | Normal (page load / sign-in). That's why you clear it right before clicking Analyze. |
| "The cloud AI service is unreachable…" on the receipt page | Wi-Fi is still off. Turn it on and click **Approve & generate plan →** again. |
| Video is over 3:00 | Trim the dashboard hover (1:15–1:30) and the Insights shot first. |

## D. After recording

1. Keep it **under 3:00**, English. Upload to **YouTube**, visibility **Public**.
2. Send Parik the link, plus two screenshots: the categorization screen mid-spiral (Nano running) and the dashboard Overview.
3. Parik puts the link in `README.md` ("Demo video") and the Devpost form.
