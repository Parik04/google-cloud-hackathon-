import type { Category } from '../types.ts'
import { mockMerchantKey } from './mockCsv.ts'

// Fictional transactions. Merchant names make the sample recognizable.
const monthlySample: readonly (readonly [day: number, description: string, amount: number, category: Category])[] = [
  [1, 'NEFT Bright Banyan Labs Payroll', 82500, 'income'],
  [2, 'UPI Lakeview Flat Rent', -23000, 'housing'],
  [2, 'BigBasket', -2380.50, 'groceries'],
  [3, 'Swiggy', -485.25, 'dining_delivery'],
  [3, 'Uber', -342.80, 'transport'],
  [4, 'Airtel Broadband', -999, 'utilities_bills'],
  [4, 'Namma Metro', -300, 'transport'],
  [5, 'Koramangala Vegetable Market', -560, 'groceries'],
  [5, 'Zomato', -392.60, 'dining_delivery'],
  [6, 'JioMart', -784.25, 'groceries'],
  [6, 'Autopay Netflix', -499, 'subscriptions'],
  [7, 'Chaayos', -286, 'dining_delivery'],
  [7, 'Uber', -190.50, 'transport'],
  [8, 'Tata 1mg, Pharmacy', -653.80, 'health'],
  [8, 'BESCOM Electricity', -1370, 'utilities_bills'],
  [9, 'Blinkit', -648, 'groceries'],
  [10, 'IRCTC', -1285, 'travel'],
  [10, 'Third Wave Coffee', -430, 'dining_delivery'],
  [11, 'Autopay Amazon Prime', -299, 'subscriptions'],
  [11, 'Swiggy', -612.90, 'dining_delivery'],
  [12, 'BookMyShow', -620, 'entertainment'],
  [13, "Domino's", -718, 'dining_delivery'],
  [14, 'Ola Cabs', -363.20, 'transport'],
  [14, 'DMart', -1920.40, 'groceries'],
  [15, 'UPI Transfer to Flatmate', -750, 'transfers_people'],
  [16, 'Decathlon', -1499, 'shopping'],
  [16, 'Autopay Spotify', -119, 'subscriptions'],
  [17, 'Uber', -224.15, 'transport'],
  [18, 'Zomato', -534.80, 'dining_delivery'],
  [18, 'Apollo Pharmacy', -267.35, 'health'],
  [19, 'Coursera', -1099, 'education'],
  [20, 'Bank Savings Interest', 260, 'income'],
  [21, 'Swiggy', -476.40, 'dining_delivery'],
  [22, 'MakeMyTrip', -2540, 'travel'],
  [22, 'Namma Metro', -200, 'transport'],
  [23, 'DMart', -853.10, 'groceries'],
  [24, 'Zepto', -570.50, 'groceries'],
  [25, 'PVR INOX', -480, 'entertainment'],
  [26, 'Bank Account Fee', -118, 'fees_interest'],
  [27, 'Groww Index Fund SIP', -3000, 'investments_savings'],
]

export const mockSampleCategories: ReadonlyMap<string, Category> = new Map(
  monthlySample.map(([, description, , category]) => [mockMerchantKey(description), category]),
)

const variableCategories: ReadonlySet<Category> = new Set(['groceries', 'dining_delivery', 'transport', 'utilities_bills'])

export function createMockSampleFile(): File {
  const rows = ['Date,Description,Amount,Currency']
  for (const [index, month] of ['2026-08', '2026-09', '2026-10'].entries()) {
    for (const [day, description, amount, category] of monthlySample) {
      const date = `${month}-${String(day).padStart(2, '0')}`
      const variance = variableCategories.has(category) ? 1 + index * 0.04 : 1
      rows.push(`${date},"${description.replaceAll('"', '""')}",${(amount * variance).toFixed(2)},INR`)
    }
  }
  return new File([rows.join('\r\n')], 'artha-fictional-india.csv', { type: 'text/csv' })
}
