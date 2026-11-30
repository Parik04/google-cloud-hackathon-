# UI ↔ real pipeline: mismatches found (for Phase 7 / Rohan)

Tested 30 Nov 2026 with `VITE_USE_MOCK=false`, no on-device model, sample flow → plan. The full flow works
end to end (import → categorize → dashboard → insights → goal → Privacy Receipt → cloud plan → local
personalization). The issues below are in UI files (teammate-owned); not fixed yet.

1. **"Try with sample data" uses the mock CSV** (`createMockSampleFile`, 120 rows) instead of
   `public/samples/{india,us,uk}.csv`, and skips the column-mapping screen. The demo should use the real samples
   (ideally a picker for India / US / UK) so the mapping step and eval numbers match.
2. **No live "Cloud calls: 0" counter** on the categorization screen. `CategorizeProgress.cloudCalls` is
   provided on every progress event; AGENTS.md makes it a visual hero.
3. **No source badges.** `Insight.source` and `generatePlan(...).source` (`on_device` / `in_cloud`) are not shown.
4. **On-device model status is never shown or downloaded.** `api.onDeviceStatus()` /
   `api.startOnDeviceDownload()` are not called anywhere. Needed: a status chip, and a "Download model" button
   (must be called from a click) when status is `downloadable`.
5. **Copy says "Processing securely on your device" even when no model is available**: in that case only rules ran and
   most rows are `uncategorized`. Show a note like "On-device AI unavailable in this browser; N transactions left
   uncategorized" when `bySource.uncategorized > 0`.
6. Plan page: "The generated monthly target exceeds the amount needed over this period" appears on a normal plan;
   wording is confusing for judges.

Pipeline-side fixes made during this test: salary/payroll money-in is now categorized as income by a built-in rule
(inflow was ₹0 without a model); subscriptions only count merchants categorized `subscriptions`;
`amazon prime` / `prime video` rules → subscriptions.
7. **Plan error message is generic** ("Your plan couldn't be generated"). When the cloud call fails twice the
   pipeline throws `CloudUnavailableError` (name + friendly `message`: "The cloud AI service is unreachable right
   now. Check your connection and try again."). Show that message when `error.name === 'CloudUnavailableError'`.

Offline test (30 Nov, hosted, Wi-Fi off): import, categorization and dashboard work; plan shows the error + retry. ✔
