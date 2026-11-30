// Deterministic generator for three synthetic bank statements (Aug–Oct 2026).
// Only fictional people, employers and banks. Run: npx tsx scripts/make-samples.ts
import { writeFileSync, mkdirSync } from 'node:fs';
import { merchantKey } from '../src/services/normalize.ts';
import type { Category } from '../src/types.ts';

// ---------- seeded RNG ----------
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rnd = mulberry32(1);
const between = (a: number, b: number) => a + rnd() * (b - a);
const int = (a: number, b: number) => Math.floor(between(a, b + 1));
const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
const money = (a: number, b: number, whole = false) => (whole ? Math.round(between(a, b)) : Math.round(between(a, b) * 100) / 100);
const digits = (n: number) => Array.from({ length: n }, () => int(0, 9)).join('');

// ---------- model ----------
interface Event { date: Date; desc: string; amount: number; category: Category; kind: string }
interface Merchant { desc: () => string; category: Category; min: number; max: number }
const M = (desc: string | (() => string), category: Category, min: number, max: number): Merchant =>
  ({ desc: typeof desc === 'string' ? () => desc : desc, category, min, max });

const MONTHS = [7, 8, 9]; // Aug, Sep, Oct (0-based)
const YEAR = 2026;
const daysIn = (m: number) => new Date(YEAR, m + 1, 0).getDate();
const day = (m: number, d: number) => new Date(YEAR, m, Math.min(d, daysIn(m)));
const randomDay = (m: number) => day(m, int(1, daysIn(m)));
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

interface Region {
  salary: { desc: (m: number) => string; amount: number; day: number };
  rent: { desc: string; amount: number; day: number };
  subs: { m: Merchant; day: number; amount: number }[];
  utilities: Merchant[];
  perMonth: [Merchant[], number, number][]; // merchants, min count, max count per month
  incomingTransfers: Merchant[];
  oneOffs: Merchant[]; // each happens once in the period
  whole: boolean;
}

function generate(r: Region): Event[] {
  const ev: Event[] = [];
  const add = (date: Date, m: Merchant, sign: -1 | 1, kind: string, amount?: number) =>
    ev.push({ date, desc: m.desc(), amount: sign * (amount ?? money(m.min, m.max, r.whole)), category: m.category, kind });
  for (const m of MONTHS) {
    add(day(m, r.salary.day), M(r.salary.desc(m), 'income', 0, 0), 1, 'salary', r.salary.amount);
    add(day(m, r.rent.day), M(r.rent.desc, 'housing', 0, 0), -1, 'rent', r.rent.amount);
    for (const s of r.subs) add(day(m, s.day), s.m, -1, 'sub', s.amount);
    for (const u of r.utilities) add(day(m, int(3, 12)), u, -1, 'utility');
    for (const [list, lo, hi] of r.perMonth) {
      const n = int(lo, hi);
      for (let i = 0; i < n; i++) {
        const mer = pick(list);
        add(randomDay(m), mer, -1, 'spend');
      }
    }
    if (rnd() < 0.7) add(randomDay(m), pick(r.incomingTransfers), 1, 'transfer_in');
  }
  for (const o of r.oneOffs) add(randomDay(pick(MONTHS)), o, o.category === 'income' || o.category === 'fees_interest' && o.min < 0 ? 1 : -1, 'oneoff');
  return ev.sort((a, b) => a.date.getTime() - b.date.getTime() || a.desc.localeCompare(b.desc));
}

// ---------- India (HDFC-style) ----------
const card = '4321XXXXXXXX9876';
const upi = (name: string, handle: string, note: string) => () => `UPI-${name}-${handle}-${'4' + digits(11)}-${note}`;
const india: Region = {
  whole: false,
  salary: { desc: (m) => `NEFT CR-ACME TECH PVT LTD-SALARY ${MON[m]}`, amount: 95000, day: 1 },
  rent: { desc: 'UPI-RAMESH KUMAR-rameshk@okhdfc-412398765432-Rent', amount: 28000, day: 5 },
  subs: [
    { m: M(`POS ${card} NETFLIX.COM`, 'subscriptions', 0, 0), day: 8, amount: 649 },
    { m: M(upi('SPOTIFY INDIA', 'spotify@axisbank', 'Subscription'), 'subscriptions', 0, 0), day: 12, amount: 119 },
    { m: M(`POS ${card} YOUTUBE PREMIUM`, 'subscriptions', 0, 0), day: 15, amount: 129 },
    { m: M(`POS ${card} HOTSTAR`, 'subscriptions', 0, 0), day: 20, amount: 299 },
  ],
  utilities: [
    M(upi('BESCOM', 'bescom@icici', 'Electricity bill'), 'utilities_bills', 900, 2200),
    M(upi('AIRTEL', 'airtel@paytm', 'Mobile recharge'), 'utilities_bills', 299, 599),
    M(upi('ACT FIBERNET', 'actfibernet@ybl', 'Broadband'), 'utilities_bills', 1050, 1180),
  ],
  perMonth: [
    [[M(upi('SWIGGY', 'swiggy@icici', 'Payment'), 'dining_delivery', 180, 750), M(upi('ZOMATO', 'zomato@hdfcbank', 'Payment'), 'dining_delivery', 200, 820)], 8, 11],
    [[M(`POS ${card} BIGBASKET`, 'groceries', 900, 3200), M(upi('BLINKIT', 'blinkit@axis', 'Payment'), 'groceries', 150, 900), M(`POS ${card} DMART AVENUE`, 'groceries', 1200, 4200), M(upi('SHARMA KIRANA STORE', 'sharmakirana@ybl', 'Groceries'), 'groceries', 80, 600)], 6, 8],
    [[M(upi('UBER INDIA', 'uber@axisbank', 'Trip'), 'transport', 120, 650), M(upi('OLA CABS', 'olacabs@ybl', 'Ride'), 'transport', 100, 520), M(`POS ${card} INDIAN OIL PETROL`, 'transport', 1500, 3000), M(upi('NAMMA METRO', 'nammametro@sbi', 'Card topup'), 'transport', 200, 500)], 8, 11],
    [[M(`POS ${card} CHAI POINT`, 'dining_delivery', 90, 320), M(`POS ${card} TRUFFLES CAFE`, 'dining_delivery', 600, 2200)], 2, 3],
    [[M(upi('AMAZON PAY', 'amazonpay@apl', 'Order'), 'shopping', 400, 3500), M(`POS ${card} MYNTRA`, 'shopping', 800, 3000), M(`POS ${card} DECATHLON`, 'shopping', 600, 4000)], 2, 3],
    [[M(upi('PRIYA NAIR', 'priyanair@okaxis', 'Dinner split'), 'transfers_people', 300, 1500), M(upi('ARJUN MEHTA', 'arjunm@oksbi', 'Trip share'), 'transfers_people', 500, 3000)], 2, 3],
    [[M(`POS ${card} APOLLO PHARMACY`, 'health', 150, 1200)], 1, 1],
    [[M(upi('BOOKMYSHOW', 'bookmyshow@hdfcbank', 'Movie'), 'entertainment', 300, 900)], 1, 1],
    [[M(upi('SIP NIVESH MF', 'niveshmf@icici', 'SIP'), 'investments_savings', 5000, 5000)], 1, 1],
  ],
  incomingTransfers: [M(upi('PRIYA NAIR', 'priyanair@okaxis', 'Return'), 'transfers_people', 300, 1500)],
  oneOffs: [
    M(`POS ${card} MAKEMYTRIP`, 'travel', 6500, 14000),
    M(upi('IRCTC', 'irctc@sbi', 'Train ticket'), 'travel', 800, 2400),
    M(upi('BRIGHT MINDS ACADEMY', 'brightminds@icici', 'Course fee'), 'education', 4500, 4500),
    M('ANNUAL FEE DEBIT CARD GST', 'fees_interest', 590, 590),
  ],
};

// ---------- US (Chase-style) ----------
const us: Region = {
  whole: false,
  salary: { desc: () => `ACME CORP PAYROLL PPD ID: 9876543`, amount: 4850, day: 1 },
  rent: { desc: 'OAKWOOD APARTMENTS RENT WEB ID: 4567890', amount: 1950, day: 3 },
  subs: [
    { m: M('NETFLIX.COM', 'subscriptions', 0, 0), day: 9, amount: 15.49 },
    { m: M('SPOTIFY USA', 'subscriptions', 0, 0), day: 14, amount: 11.99 },
    { m: M('HULU 877-8244858', 'subscriptions', 0, 0), day: 18, amount: 17.99 },
    { m: M('ADOBE *CREATIVE CLD', 'subscriptions', 0, 0), day: 22, amount: 59.99 },
    { m: M('APPLE.COM/BILL', 'subscriptions', 0, 0), day: 25, amount: 2.99 },
  ],
  utilities: [
    M('CON ED OF NY CECONY', 'utilities_bills', 70, 140),
    M('VERIZON WIRELESS', 'utilities_bills', 65, 85),
  ],
  perMonth: [
    [[M('DOORDASH*CHIPOTLE', 'dining_delivery', 14, 32), M('DOORDASH*SWEETGREEN', 'dining_delivery', 15, 30), M('UBER   *EATS', 'dining_delivery', 18, 45), M('GRUBHUB*THAIBASIL', 'dining_delivery', 20, 40)], 8, 11],
    [[M('SQ *BLUE BOTTLE', 'dining_delivery', 5, 12), M("TST* JOE'S PIZZA", 'dining_delivery', 9, 28)], 3, 5],
    [[M('WALMART SUPERCENTER #1234', 'groceries', 35, 140), M('TRADER JOES #552', 'groceries', 30, 95), M('WHOLEFDS MKT 10234', 'groceries', 25, 120)], 6, 8],
    [[M('UBER   *TRIP', 'transport', 9, 38), M('LYFT   *RIDE', 'transport', 8, 32), M('SHELL OIL 57444', 'transport', 35, 60), M('MTA*NYCT PAYGO', 'transport', 2.9, 2.9)], 8, 11],
    [[M('AMAZON.COM*MKTPLACE', 'shopping', 12, 120), M('TARGET 00012345', 'shopping', 20, 110), M('BEST BUY 00123', 'shopping', 25, 300)], 2, 3],
    [[M('Zelle payment to JOHN SMITH 123456', 'transfers_people', 20, 150), M('Zelle payment to EMILY CHEN 223344', 'transfers_people', 15, 90)], 2, 3],
    [[M('CVS/PHARMACY #01234', 'health', 8, 45)], 1, 1],
    [[M('AMC THEATRES 1234', 'entertainment', 14, 40)], 1, 1],
    [[M('NORTHSTAR BROKERAGE TRANSFER', 'investments_savings', 300, 300)], 1, 1],
  ],
  incomingTransfers: [M('Zelle payment from MARIA GARCIA 654321', 'transfers_people', 20, 120)],
  oneOffs: [
    M('DELTA AIR 0062345678901', 'travel', 220, 480),
    M('COURSERA.ORG', 'education', 49, 49),
    M('MONTHLY SERVICE FEE', 'fees_interest', 12, 12),
  ],
};

// ---------- UK (Nationwide-style) ----------
const uk: Region = {
  whole: false,
  salary: { desc: () => 'FPI ACME LTD SALARY', amount: 3150, day: 28 },
  rent: { desc: 'SO JANE DOE RENT', amount: 1250, day: 1 },
  subs: [
    { m: M('NETFLIX.COM', 'subscriptions', 0, 0), day: 6, amount: 10.99 },
    { m: M('SPOTIFY P2B4C', 'subscriptions', 0, 0), day: 11, amount: 11.99 },
    { m: M('DISNEY PLUS', 'subscriptions', 0, 0), day: 16, amount: 7.99 },
    { m: M('PUREGYM LTD', 'subscriptions', 0, 0), day: 2, amount: 24.99 },
  ],
  utilities: [
    M('DD OCTOPUS ENERGY', 'utilities_bills', 60, 110),
    M('DD THAMES WATER', 'utilities_bills', 32, 38),
    M('DD NORTHBRIDGE COUNCIL', 'utilities_bills', 142, 142),
  ],
  perMonth: [
    [[M('DELIVEROO', 'dining_delivery', 15, 35), M('JUST EAT', 'dining_delivery', 14, 30)], 7, 10],
    [[M('PRET A MANGER', 'dining_delivery', 4, 11), M('COSTA COFFEE', 'dining_delivery', 3, 8)], 3, 5],
    [[M('TESCO STORES 3021', 'groceries', 12, 85), M('SAINSBURYS S/MKT', 'groceries', 15, 70), M('LIDL GB LONDON', 'groceries', 10, 45)], 6, 8],
    [[M('TFL TRAVEL CH', 'transport', 2.8, 8.5), M('UBER   *TRIP', 'transport', 8, 22), M('TRAINLINE', 'transport', 15, 60)], 8, 11],
    [[M('ARGOS', 'shopping', 10, 90), M('AMAZON.CO.UK*MKTPLACE', 'shopping', 8, 70)], 2, 3],
    [[M('FPO TOM BAKER', 'transfers_people', 10, 80), M('FPO PRIYA SHAH', 'transfers_people', 10, 60)], 2, 3],
    [[M('BOOTS', 'health', 4, 30)], 1, 1],
    [[M('ODEON CINEMAS', 'entertainment', 9, 25)], 1, 1],
    [[M('FPO NORTHSTAR ISA', 'investments_savings', 250, 250)], 1, 1],
  ],
  incomingTransfers: [M('FPI LUCY GREEN', 'transfers_people', 10, 60)],
  oneOffs: [
    M('EASYJET', 'travel', 85, 240),
    M('MONTHLY ACCOUNT FEE', 'fees_interest', 3, 3),
  ],
};

// ---------- formatting ----------
const pad = (n: number) => String(n).padStart(2, '0');
const dmy2 = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`;
const dmy4 = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const mdy4 = (d: Date) => `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
const f2 = (n: number) => n.toFixed(2);
const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const csv = (rows: string[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n';

function withBalances(ev: Event[], start: number) {
  let bal = start;
  return ev.map((e) => ({ ...e, balance: (bal = Math.round((bal + e.amount) * 100) / 100) }));
}

const out = 'public/samples';
mkdirSync(out, { recursive: true });
const labels: Record<string, Category> = {};
function label(ev: Event[]) {
  for (const e of ev) {
    const k = merchantKey(e.desc);
    if (labels[k] && labels[k] !== e.category) throw new Error(`label conflict for "${k}": ${labels[k]} vs ${e.category}`);
    labels[k] = e.category;
  }
}

// India
rnd = mulberry32(101);
{
  const ev = withBalances(generate(india), 85000);
  label(ev);
  const rows: string[][] = [
    ['ACME BANK LTD'],
    ['Account No : XXXXXXXX1234', 'Currency : INR'],
    ['Statement From : 01/08/2026 To : 31/10/2026'],
    ['A/C Holder : SAMPLE CUSTOMER'],
    ['Date', 'Narration', 'Chq./Ref.No.', 'Value Dt', 'Withdrawal Amt.', 'Deposit Amt.', 'Closing Balance'],
    ...ev.map((e) => [dmy2(e.date), e.desc, '0000' + digits(12), dmy2(e.date), e.amount < 0 ? f2(-e.amount) : '', e.amount > 0 ? f2(e.amount) : '', f2(e.balance)]),
  ];
  writeFileSync(`${out}/india.csv`, csv(rows));
  console.log('india.csv', ev.length, 'rows');
}

// US (Chase lists newest first)
rnd = mulberry32(202);
{
  const ev = withBalances(generate(us), 6200);
  label(ev);
  const type = (e: Event) =>
    e.desc.startsWith('Zelle') ? (e.amount < 0 ? 'QUICKPAY_DEBIT' : 'QUICKPAY_CREDIT')
      : e.kind === 'salary' ? 'ACH_CREDIT' : e.kind === 'rent' || e.category === 'investments_savings' ? 'ACH_DEBIT'
      : e.category === 'fees_interest' ? 'FEE_TRANSACTION' : 'DEBIT_CARD';
  const rows: string[][] = [
    ['Details', 'Posting Date', 'Description', 'Amount', 'Type', 'Balance', 'Check or Slip #'],
    ...[...ev].reverse().map((e) => [e.amount < 0 ? 'DEBIT' : 'CREDIT', mdy4(e.date), e.desc, f2(e.amount), type(e), f2(e.balance), '']),
  ];
  writeFileSync(`${out}/us.csv`, csv(rows));
  console.log('us.csv', ev.length, 'rows');
}

// UK
rnd = mulberry32(303);
{
  const ev = withBalances(generate(uk), 2400);
  label(ev);
  const type = (e: Event) => {
    const p = e.desc.split(' ')[0];
    return ['FPI', 'FPO', 'SO', 'DD'].includes(p) ? p : e.amount > 0 ? 'BGC' : e.category === 'fees_interest' ? 'CHG' : 'DEB';
  };
  const gbp = (n: number) => `£${f2(n)}`;
  const rows: string[][] = [
    ['Date', 'Type', 'Description', 'Paid out', 'Paid in', 'Balance'],
    ...ev.map((e) => [dmy4(e.date), type(e), e.desc, e.amount < 0 ? gbp(-e.amount) : '', e.amount > 0 ? gbp(e.amount) : '', gbp(e.balance)]),
  ];
  writeFileSync(`${out}/uk.csv`, csv(rows));
  console.log('uk.csv', ev.length, 'rows');
}

// labels + rule coverage report
const sorted = Object.fromEntries(Object.entries(labels).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(`${out}/labels.json`, JSON.stringify(sorted, null, 2) + '\n');
const RULE_KEYS = ['swiggy', 'zomato', 'uber eats', 'doordash', 'deliveroo', 'netflix', 'spotify', 'uber', 'lyft', 'tfl', 'amazon', 'tesco', 'walmart', 'bigbasket', 'blinkit'];
const keys = Object.keys(sorted);
const unmatched = keys.filter((k) => !RULE_KEYS.some((r) => k.includes(r)));
console.log(`labels.json: ${keys.length} merchants, ${unmatched.length} (${Math.round((100 * unmatched.length) / keys.length)}%) not matched by default rules`);
