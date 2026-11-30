// Turns a raw bank description into a short, stable merchant key. Runs locally only.

const CHANNEL = /^(UPI|IMPS|NEFT|RTGS|NACH|ACH)\b/i;
// Channel-only segments in dash-separated Indian narrations, e.g. "UPI", "NEFT CR", "IMPS P2A".
const CHANNEL_SEGMENT = /^(UPI|IMPS|NEFT|RTGS|NACH|ACH)(\s+(CR|DR|P2A|P2P|IN|OUT))?$/i;

const PREFIXES: RegExp[] = [
  /^zelle\s+(payment|transfer)\s+(to|from)\s+/i,
  /^(venmo|paypal)\s+(payment|transfer)\s+(to|from)\s+/i,
  /^(online\s+)?(transfer|payment)\s+(to|from)\s+/i,
  /^(pos|ecom|card|debit card|visa|mastercard)\s+(purchase\s+)?/i,
  /^(sq|tst|pp|paypal)\s*\*\s*/i, // card processor prefixes
];

const NOISE: RegExp[] = [
  /\b[\w.]+@[\w]+\b/g, // UPI handles / emails (no hyphen, so the merchant before it survives)
  /\b\d{4}[x*]{4,}\d{0,4}\b/gi, // masked card numbers
  /\.(com|co\.uk|co\.in|in|net|org)\b/gi,
  /\b(UPI|IMPS|NEFT|RTGS|NACH|ACH|POS|ECOM|DEBIT|CREDIT|CARD|VISA|MASTERCARD|PURCHASE|PAYMENT|TXN|REF|PPD|WEB|ID|DD|SO|FPI|FPO|BGC|DEB|CR|DR|PVT|LTD|LIMITED|INC|LLC|PLC|CORP)\b/gi,
  /\d{3,}/g, // refs, card and phone fragments
  /[^\p{L}\p{N}\s&']/gu, // punctuation -> space
];

export function merchantKey(raw: string): string {
  let s = raw.trim();

  // "UPI-SWIGGY-swiggy@icici-412345678901-Payment" -> "SWIGGY"
  if (CHANNEL.test(s) && s.includes('-')) {
    const segs = s.split('-').map((x) => x.trim()).filter(Boolean);
    const firstReal = segs.find((seg) => !CHANNEL_SEGMENT.test(seg));
    if (firstReal) s = firstReal;
  }
  for (const p of PREFIXES) s = s.replace(p, '');
  s = s.replace(/\*/g, ' ');
  for (const r of NOISE) s = s.replace(r, ' ');
  s = s.toLowerCase().replace(/\s+/g, ' ').trim();
  // Drop stray one-letter / digit tokens left behind by noise removal.
  const words = s.split(' ').filter((w) => w.length > 1);
  return words.slice(0, 3).join(' ') || 'unknown';
}

export const displayName = (key: string) => key.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
