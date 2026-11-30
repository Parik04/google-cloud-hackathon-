# Running Gemini Nano on Rohan's laptop: eval + demo recording

Parik's Mac doesn't have the ~22 GB of free disk that Chrome needs for Gemini Nano, so the on-device numbers and the
demo video are done on Rohan's laptop. Budget about 45 minutes (most of it is the model download).

## 0. Check the machine (2 min)

- **Chrome** (desktop, up to date: ⋮ → Help → About Google Chrome → relaunch if it offers an update).
- **Free disk ≥ 22 GB** on the drive with your Chrome profile (Chrome deletes the model if it later drops below 10 GB).
- **GPU with > 4 GB VRAM, or 16 GB RAM and 4+ CPU cores.** Most recent laptops are fine.
- **Unmetered network** (not a phone hotspot marked as metered).

## 1. Get the model (10–30 min)

1. Open `https://hybrid-ai-hackathon-61738.web.app/smoke.html` in Chrome.
2. Look at the first line, `status: …`:
   - `available` → skip to step 2.
   - `downloadable` or `downloading` → click **Download model** and wait for 100% (a few GB).
   - `unavailable` → open `chrome://flags`, set **Enables optimization guide on device** to
     **Enabled BypassPerfRequirement** and **Prompt API for Gemini Nano** to **Enabled** (if those flags exist), relaunch
     Chrome and reload the page. Check `chrome://on-device-internals` → *Model status* for the reason.
3. Reload the smoke page; the status must say `available`.

## 2. Smoke test (2 min)

Open DevTools (Cmd+Opt+I or F12) → **Network** tab, then click:

| Button | Expected |
| --- | --- |
| **On-device** | `text: ready…`, `source: on_device`, and **no** request to `firebasevertexai.googleapis.com` |
| **Structured on-device** | `{"status":"ready"}`, `source: on_device` |
| **Cloud** | `source: in_cloud` (this one *should* hit the network) |

Screenshot the page. If **Structured on-device** fails, that's OK (categorization falls back to prompt-only JSON),
but note it.

## 3. Accuracy eval (2–5 min) ← the numbers we need most

1. On the same page, scroll to **Eval** and click **Run eval on all samples**. Keep the tab in front while it runs.
2. When it finishes, screenshot the whole result box. We need:
   - the three per-sample lines (accuracy, model calls, seconds per batch, total seconds),
   - `OVERALL merchant accuracy`, and the `on_device` line under it,
   - `CLOUD CALLS DURING EVAL: 0`,
   - the list of on-device misses.
3. Send the screenshot to Parik. Claude will put the numbers into `docs/EVAL.md`, `README.md`, `docs/DEVPOST.md` and
   the video script, and tune the prompt if accuracy is under 85%.

## 4. Record the demo (30 min)

Follow [`VIDEO.md`](VIDEO.md) shot by shot, at `https://hybrid-ai-hackathon-61738.web.app` in Chrome at 1440px wide.

- Before the categorization shot: DevTools → Application → Storage → **Clear site data**, then reload, so Nano does
  the work on camera (otherwise the cache answers instantly).
- The import page should say **"On-device AI (Gemini Nano) is ready"** and the categorization screen should show
  **Cloud calls: 0** and a rising **on-device** count.
- Turn Wi-Fi off halfway through categorization, and back on before the plan.
- Use only the sample statements. Keep it under 3:00, in English. Upload to YouTube as **Public** and send Parik the link.

## If something goes wrong

| Symptom | Fix |
| --- | --- |
| Status stays `downloadable` after clicking Download | Check `chrome://on-device-internals`; free more disk; relaunch Chrome |
| On-device works on the smoke page but categorization shows 0 on-device | Clear site data (old cached categories), reload |
| Cloud / plan errors | Check the network; the plan needs Wi-Fi on |
| Anything else | Screenshot the page + DevTools Console, send to Parik |
