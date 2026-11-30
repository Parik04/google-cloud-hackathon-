import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CATEGORIES } from '../types'
import type { summarizeDashboard } from '../services/dashboard'

type Summary = ReturnType<typeof summarizeDashboard>
type Props = { summary: Summary; money: Intl.NumberFormat; axisMoney: Intl.NumberFormat }
const colors = ['#6754c4', '#187c82', '#bc684b', '#457cc7', '#a65695', '#56753c', '#805eac', '#a47322', '#3d839e', '#ac5574', '#5568ab', '#687b41', '#8a5a49', '#43846b', '#8d6390', '#647288', '#8776a0']
const categoryColors = new Map([...CATEGORIES, 'uncategorized'].map((key, index) => [key, colors[index]]))
const percents = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 })
const monthNames = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' })
const monthLabel = (month: string) => monthNames.format(new Date(`${month}-01T00:00:00Z`))

export function DashboardCharts({ summary, money, axisMoney }: Props) {
  const categoryData = summary.categories.map((category) => ({ ...category, fill: categoryColors.get(category.key) }))
  return (
    <div className="dashboard__charts">
      <section className="statement-import__panel dashboard__glass" aria-labelledby="dashboard-breakdown">
        <h2 id="dashboard-breakdown">Category breakdown</h2>
        {categoryData.length ? (
          <>
            <div className="dashboard__donut">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart accessibilityLayer aria-label="Outflow by category">
                  <Pie data={categoryData} dataKey="amount" nameKey="name" innerRadius="68%" outerRadius="93%"
                    stroke="var(--artha-surface)" isAnimationActive={false}>
                    {categoryData.map(({ key, fill }) => <Cell key={key} fill={fill} />)}
                  </Pie>
                  <Tooltip formatter={(value) => money.format(Number(value))} contentStyle={{ background: 'var(--artha-surface)' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="dashboard__donut-total" aria-hidden="true">
                <span className="text-muted">Total outflow</span>
                <strong className="financial-data">{money.format(summary.outflow)}</strong>
              </div>
            </div>
            <ul className="dashboard__category-legend">
              {categoryData.map(({ key, name, amount, share, fill }) => (
                <li key={key}>
                  <span><i className="dashboard__swatch" style={{ background: fill }} />{name}</span>
                  <span className="financial-data">{money.format(amount)} <small className="text-muted">{percents.format(share)}</small></span>
                </li>
              ))}
            </ul>
          </>
        ) : <p className="dashboard__empty text-muted">No outflow in the selected dates.</p>}
      </section>

      <section className="statement-import__panel dashboard__glass" aria-labelledby="dashboard-activity">
        <h2 id="dashboard-activity">Monthly activity</h2>
        {summary.months.length ? (
          <>
            <ul className="dashboard__bar-legend text-muted" aria-label="Chart series">
              <li><i className="dashboard__swatch dashboard__swatch--inflow" />Inflow</li>
              <li><i className="dashboard__swatch dashboard__swatch--outflow" />Outflow</li>
            </ul>
            <div className="dashboard__bar-scroll" role="region" aria-label="Monthly activity chart" tabIndex={0}>
              <div className="dashboard__bars" style={{ minWidth: summary.months.length * 61 + 82 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.months} accessibilityLayer aria-label="Monthly inflow and outflow" margin={{ top: 8, right: 8, bottom: 6, left: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--dashboard-line)" />
                    <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fill: 'var(--artha-text-secondary)', fontSize: 11 }}
                      tickLine={false} axisLine={false} interval={0} />
                    <YAxis tickFormatter={(value: number) => axisMoney.format(value)} width={68}
                      tick={{ fill: 'var(--artha-text-secondary)', fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: 'var(--dashboard-line)' }} labelFormatter={(month) => {
                      const recorded = summary.months.find((entry) => entry.month === month)?.count
                      return `${monthLabel(String(month))}${recorded === 0 ? ' · No recorded transactions' : ''}`
                    }}
                      formatter={(value, name) => [money.format(Number(value)), name]}
                      contentStyle={{ background: 'var(--artha-surface)' }} />
                    <Bar dataKey="inflow" name="Inflow" fill="var(--dashboard-inflow)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="outflow" name="Outflow" fill="var(--dashboard-outflow)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <p className="dashboard__coverage text-muted">Based on recorded transactions. A month with no recorded activity may be missing from the statement.</p>
          </>
        ) : <p className="dashboard__empty text-muted">No monthly activity in the selected dates.</p>}
      </section>
    </div>
  )
}
