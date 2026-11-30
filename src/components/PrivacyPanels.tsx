import { Cloud, Shield } from 'lucide-react'

/** "Stays on your device" vs "Shared for your plan". Shown on the landing page. */
export function PrivacyPanels() {
  return (
    <div className="receipt__privacy-grid">
      <section className="statement-import__panel statement-review__panel receipt__panel" aria-labelledby="receipt-private">
        <h2 id="receipt-private"><Shield size={19} aria-hidden="true" />Stays on your device</h2>
        <ul>
          <li>Original bank statement</li>
          <li>Merchant names</li>
          <li>Individual transactions</li>
          <li>Individual transaction dates</li>
        </ul>
      </section>
      <section className="statement-import__panel statement-review__panel receipt__panel" aria-labelledby="receipt-shared">
        <h2 id="receipt-shared"><Cloud size={19} aria-hidden="true" />Shared for your plan</h2>
        <ul>
          <li>Rounded financial totals and category summaries</li>
          <li>Aggregate month labels, savings rate, and subscription summary</li>
          <li>Your financial goal, exact target amount, and target date</li>
          <li>Currency and language</li>
        </ul>
      </section>
    </div>
  )
}
