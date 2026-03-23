import React, { useMemo, useState } from 'react';
import type { CategorizedTransaction } from '../lib/categorizer';
import { getCategoryList } from '../lib/categorizer';
import {
  monthlySummary, businessPulse, getMonth,
  detectRecurringExpenses, calcFixedVsVariable, calcIncomeConcentration,
  calcConsecutiveProfitableMonths, detectExpenseSpikes, calcIncomeTimingPattern,
  calcCashGap, calcDefaultStatus, calcProjectedCash,
} from '../lib/kpi';
import type { BusinessPulse, MonthlyKPI, RecurringItem } from '../lib/kpi';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line, ReferenceLine, PieChart, Pie, Cell,
} from 'recharts';

/* ─── constants ─── */
const COLORS = { income: '#14b8a6', expenses: '#f87171', profit: '#22c55e', loss: '#ef4444', neutral: '#94a3b8', warning: '#f59e0b' };
const PIE_COLORS = ['#14b8a6', '#0d9488', '#0f766e', '#115e59', '#134e4a', '#6b7280'];
type TabName = 'Overview' | 'Founders' | 'CashFlow' | 'Simulator' | 'Investor' | 'Transactions';
const TAB_LABELS: { key: TabName; label: string }[] = [
  { key: 'Overview', label: 'Overview' }, { key: 'Founders', label: "Founder's Metrics" },
  { key: 'CashFlow', label: 'Cash Flow' }, { key: 'Simulator', label: 'Scenario Simulator' },
  { key: 'Investor', label: 'Investor Report' }, { key: 'Transactions', label: 'Transactions' },
];

/* ─── helpers ─── */
const fmt = (n?: number | null) => {
  if (n == null || isNaN(n)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n);
};
const fmtPct = (v?: number | null) => (v == null || isNaN(v) ? '0.0%' : `${v.toFixed(1)}%`);
const fmtMonth = (yyyyMM: string) => {
  const [y, m] = yyyyMM.split('-');
  return new Date(+y, +m - 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

const AlertBadge = ({ level, message }: { level: 'red' | 'yellow' | 'green'; message: string }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
    level === 'red' ? 'bg-red-100 text-red-800' : level === 'yellow' ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'
  }`}>{level === 'red' ? '🔴' : level === 'yellow' ? '🟡' : '🟢'} {message}</span>
);

const KpiCard = ({ title, value, sub, bg, text, badge }: { title: string; value: string; sub?: string; bg: string; text: string; badge?: React.ReactNode }) => (
  <div className={`${bg} p-4 rounded-lg`}>
    <div className={`text-2xl font-bold ${text}`}>{value}</div>
    <div className={`text-sm ${text.replace('600', '800')}`}>{title}</div>
    {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    {badge && <div className="mt-1">{badge}</div>}
  </div>
);

/* ─── props ─── */
interface DashboardPageProps {
  transactions: CategorizedTransaction[];
  onBack: () => void;
  onUpdateTransaction?: (index: number, updates: Partial<CategorizedTransaction>) => void;
}

const DashboardPage: React.FC<DashboardPageProps> = ({ transactions, onBack, onUpdateTransaction }) => {
  const [openingCash, setOpeningCash] = useState(0);
  const [closingCash, setClosingCash] = useState<number | undefined>();
  const [headcount, setHeadcount] = useState<number | undefined>();
  const [activeTab, setActiveTab] = useState<TabName>('Overview');

  /* ── computed data ── */
  const monthlyKPIs = useMemo(() => monthlySummary(transactions, openingCash), [transactions, openingCash]);
  const pulse: BusinessPulse = useMemo(() => businessPulse(transactions, openingCash, closingCash, headcount), [transactions, openingCash, closingCash, headcount]);
  const recurring = useMemo(() => detectRecurringExpenses(transactions), [transactions]);
  const fixedVar = useMemo(() => calcFixedVsVariable(transactions), [transactions]);
  const incomeConc = useMemo(() => calcIncomeConcentration(transactions), [transactions]);
  const consecutiveProfit = useMemo(() => calcConsecutiveProfitableMonths(monthlyKPIs), [monthlyKPIs]);
  const spikes = useMemo(() => detectExpenseSpikes(monthlyKPIs), [monthlyKPIs]);
  const timing = useMemo(() => calcIncomeTimingPattern(transactions), [transactions]);
  const cashGap = useMemo(() => calcCashGap(transactions), [transactions]);

  const currentCash = useMemo(() => {
    if (monthlyKPIs.length === 0) return openingCash;
    return monthlyKPIs[monthlyKPIs.length - 1]['Cumulative Cash Flow'];
  }, [monthlyKPIs, openingCash]);

  const avgNetBurn = useMemo(() => {
    const last3 = monthlyKPIs.slice(-3);
    if (last3.length === 0) return 0;
    return last3.reduce((s, m) => s + Math.max(0, m['Total Expenses'] - m['Total Revenue']), 0) / last3.length;
  }, [monthlyKPIs]);

  const defaultStatus = useMemo(() => calcDefaultStatus(monthlyKPIs, currentCash, avgNetBurn), [monthlyKPIs, currentCash, avgNetBurn]);

  const avgMoMIncomeGrowth = useMemo(() => {
    const last4 = monthlyKPIs.slice(-4);
    if (last4.length < 2) return 0;
    let sum = 0, cnt = 0;
    for (let i = 1; i < last4.length; i++) {
      if (last4[i - 1]['Total Revenue'] > 0) {
        sum += ((last4[i]['Total Revenue'] - last4[i - 1]['Total Revenue']) / last4[i - 1]['Total Revenue']) * 100;
        cnt++;
      }
    }
    return cnt > 0 ? sum / cnt : 0;
  }, [monthlyKPIs]);

  const avgMoMExpGrowth = useMemo(() => {
    const last4 = monthlyKPIs.slice(-4);
    if (last4.length < 2) return 0;
    let sum = 0, cnt = 0;
    for (let i = 1; i < last4.length; i++) {
      if (last4[i - 1]['Total Expenses'] > 0) {
        sum += ((last4[i]['Total Expenses'] - last4[i - 1]['Total Expenses']) / last4[i - 1]['Total Expenses']) * 100;
        cnt++;
      }
    }
    return cnt > 0 ? sum / cnt : 0;
  }, [monthlyKPIs]);

  const projectedCash = useMemo(
    () => calcProjectedCash(currentCash, pulse.avg_monthly_revenue || 0, pulse.avg_monthly_expenses || 0, avgMoMIncomeGrowth, avgMoMExpGrowth),
    [currentCash, pulse, avgMoMIncomeGrowth, avgMoMExpGrowth]
  );

  /* ── derived for Overview ── */
  const curMonth = monthlyKPIs.length > 0 ? monthlyKPIs[monthlyKPIs.length - 1] : null;
  const prevMonth = monthlyKPIs.length > 1 ? monthlyKPIs[monthlyKPIs.length - 2] : null;
  const netCashThisMonth = curMonth ? curMonth['Total Revenue'] - curMonth['Total Expenses'] : 0;
  const momIncomeGrowth = curMonth && prevMonth && prevMonth['Total Revenue'] > 0
    ? ((curMonth['Total Revenue'] - prevMonth['Total Revenue']) / prevMonth['Total Revenue']) * 100 : 0;
  const momExpenseGrowth = curMonth && prevMonth && prevMonth['Total Expenses'] > 0
    ? ((curMonth['Total Expenses'] - prevMonth['Total Expenses']) / prevMonth['Total Expenses']) * 100 : 0;

  const largestExpenseThisMonth = useMemo(() => {
    if (!curMonth) return { desc: 'N/A', amount: 0, pctOfTotal: 0 };
    const ops = transactions.filter(tx => tx.Amount < 0 && getMonth(tx.Date) === curMonth.Month);
    if (ops.length === 0) return { desc: 'N/A', amount: 0, pctOfTotal: 0 };
    const max = ops.reduce((a, b) => Math.abs(b.Amount) > Math.abs(a.Amount) ? b : a);
    return { desc: max.Description, amount: Math.abs(max.Amount), pctOfTotal: curMonth['Total Expenses'] > 0 ? (Math.abs(max.Amount) / curMonth['Total Expenses']) * 100 : 0 };
  }, [transactions, curMonth]);

  /* charts data */
  const last6 = monthlyKPIs.slice(-6);
  const barData = last6.map(m => ({ name: fmtMonth(m.Month), Income: m['Total Revenue'], Expenses: m['Total Expenses'] }));
  const cashBalanceData = last6.map(m => ({ name: fmtMonth(m.Month), balance: m['Cumulative Cash Flow'] }));
  const minSafe = pulse.avg_monthly_expenses || 0;
  const idealSafe = minSafe * 3;
  const cashDeclining = last6.length >= 3 && last6.slice(-3).every((m, i, a) => i === 0 || m['Cumulative Cash Flow'] < a[i - 1]['Cumulative Cash Flow']);

  const pieData = useMemo(() => {
    if (!curMonth) return [];
    const ops = transactions.filter(tx => tx.Amount < 0 && getMonth(tx.Date) === curMonth.Month);
    const byCategory: Record<string, number> = {};
    for (const tx of ops) byCategory[tx.Category] = (byCategory[tx.Category] || 0) + Math.abs(tx.Amount);
    const sorted = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
    const total = sorted.reduce((s, [, v]) => s + v, 0);
    const top5 = sorted.slice(0, 5).map(([name, value]) => ({ name, value, pct: total > 0 ? Math.round((value / total) * 100) : 0 }));
    const other = sorted.slice(5).reduce((s, [, v]) => s + v, 0);
    if (other > 0) top5.push({ name: 'Other', value: other, pct: total > 0 ? Math.round((other / total) * 100) : 0 });
    return top5;
  }, [transactions, curMonth]);

  /* MoM income negative 2 consecutive months? */
  const momIncomeNeg2 = monthlyKPIs.length >= 3 && monthlyKPIs[monthlyKPIs.length - 1]['MoM Revenue Growth %'] < 0 && monthlyKPIs[monthlyKPIs.length - 2]['MoM Revenue Growth %'] < 0;
  const expGrowingFasterThanIncome = momExpenseGrowth > momIncomeGrowth;

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 to-green-50 p-4">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-lg shadow-xl p-6 mb-6">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-bold text-gray-800">Financial Dashboard</h1>
            <button onClick={onBack} className="bg-gray-500 text-white px-4 py-2 rounded-md hover:bg-gray-600">Back to Results</button>
          </div>

          {/* Settings */}
          <div className="bg-gray-50 p-4 rounded-lg mb-6">
            <h2 className="text-lg font-semibold mb-4">Dashboard Settings</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Opening Cash Balance</label>
                <input type="number" value={openingCash} onChange={e => setOpeningCash(Number(e.target.value))} className="border border-gray-300 rounded-md px-3 py-2 w-full" placeholder="0" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Closing Cash Balance</label>
                <input type="number" value={closingCash || ''} onChange={e => setClosingCash(e.target.value ? Number(e.target.value) : undefined)} className="border border-gray-300 rounded-md px-3 py-2 w-full" placeholder="Optional" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Team Headcount</label>
                <input type="number" value={headcount || ''} onChange={e => setHeadcount(e.target.value ? Number(e.target.value) : undefined)} className="border border-gray-300 rounded-md px-3 py-2 w-full" placeholder="Optional" />
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex border-b border-gray-200 mb-6 overflow-x-auto">
            {TAB_LABELS.map(t => (
              <button key={t.key} onClick={() => setActiveTab(t.key)}
                className={`py-2 px-4 font-medium whitespace-nowrap ${activeTab === t.key ? 'border-b-2 border-teal-500 text-teal-600' : 'text-gray-500 hover:text-gray-700'}`}
              >{t.label}</button>
            ))}
          </div>

          {/* ════════ TAB 1: OVERVIEW ════════ */}
          {activeTab === 'Overview' && (
            <>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-4">Business Pulse</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <KpiCard title="Total Revenue" value={fmt(pulse.total_revenue)} bg="bg-blue-50" text="text-blue-600" />
                  <KpiCard title="Total Expenses" value={fmt(pulse.total_expenses)} bg="bg-red-50" text="text-red-600" />
                  <KpiCard title="Net Profit" value={fmt(pulse.total_net_profit)} bg="bg-green-50" text="text-green-600" />
                  <KpiCard title="Cash Runway" value={pulse.cash_runway_months ? `${pulse.cash_runway_months} months` : 'N/A'} bg="bg-purple-50" text="text-purple-600" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                  <KpiCard title="Avg Gross Margin" value={fmtPct(pulse.avg_gross_margin_pct)} bg="bg-teal-50" text="text-teal-600" />
                  <KpiCard title="Avg Net Margin" value={fmtPct(pulse.avg_net_margin_pct)} bg="bg-teal-50" text="text-teal-600" />
                  <KpiCard title="Avg Monthly Burn" value={fmt(pulse.avg_monthly_burn)} bg="bg-orange-50" text="text-orange-600" />
                  <KpiCard title="Income Consistency" value={`${pulse.income_consistency_score}%`} bg="bg-indigo-50" text="text-indigo-600" />
                </div>
              </div>

              {/* Story-row cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                <KpiCard title="Net Cash This Month" value={fmt(netCashThisMonth)} bg={netCashThisMonth >= 0 ? 'bg-green-50' : 'bg-red-50'} text={netCashThisMonth >= 0 ? 'text-green-600' : 'text-red-600'}
                  badge={netCashThisMonth < 0 ? <AlertBadge level="red" message="Negative cash this month" /> : undefined} />
                <KpiCard title="MoM Income Growth" value={fmtPct(momIncomeGrowth)} bg="bg-blue-50" text="text-blue-600"
                  badge={momIncomeNeg2 ? <AlertBadge level="red" message="Negative 2 consecutive months" /> : undefined} />
                <KpiCard title="MoM Expense Growth" value={fmtPct(momExpenseGrowth)} bg="bg-orange-50" text="text-orange-600"
                  badge={expGrowingFasterThanIncome ? <AlertBadge level="yellow" message="Growing faster than income" /> : undefined} />
                <KpiCard title="Largest Expense This Month" value={fmt(largestExpenseThisMonth.amount)} sub={largestExpenseThisMonth.desc} bg="bg-red-50" text="text-red-600"
                  badge={largestExpenseThisMonth.pctOfTotal > 40 ? <AlertBadge level="yellow" message={`${largestExpenseThisMonth.pctOfTotal.toFixed(0)}% of monthly expenses`} /> : undefined} />
              </div>

              {/* Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="text-lg font-semibold mb-3">Income vs Expenses Trend</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={barData}><XAxis dataKey="name" /><YAxis /><Tooltip formatter={(v: number) => fmt(v)} /><Legend />
                      <Bar dataKey="Income" fill={COLORS.income} /><Bar dataKey="Expenses" fill={COLORS.expenses} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="text-lg font-semibold mb-3">Cash Balance Trend {cashDeclining && <AlertBadge level="red" message="Consistently Declining" />}</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={cashBalanceData}><XAxis dataKey="name" /><YAxis /><Tooltip formatter={(v: number) => fmt(v)} />
                      <Line type="monotone" dataKey="balance" stroke={COLORS.income} strokeWidth={2} dot={{ r: 4 }} />
                      <ReferenceLine y={minSafe} stroke={COLORS.loss} strokeDasharray="5 5" label="Min Safe" />
                      <ReferenceLine y={idealSafe} stroke={COLORS.warning} strokeDasharray="5 5" label="Ideal" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-4 mb-8">
                <h3 className="text-lg font-semibold mb-3">Expense Breakdown — {curMonth ? fmtMonth(curMonth.Month) : 'Current Month'}</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart><Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ pct }: any) => `${pct}%`}>
                    {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie><Tooltip formatter={(v: number) => fmt(v)} /><Legend /></PieChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="text-lg font-semibold mb-3">Top Expense Category</h3>
                  <div className="text-2xl font-bold text-red-600">{pulse.top_expense_category}</div>
                  <div className="text-sm text-gray-600">{fmt(pulse.top_expense_amount)}</div>
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="text-lg font-semibold mb-3">Revenue per Employee</h3>
                  <div className="text-2xl font-bold text-green-600">{pulse.revenue_per_employee ? fmt(pulse.revenue_per_employee) : 'N/A'}</div>
                  <div className="text-sm text-gray-600">Monthly average</div>
                </div>
              </div>
            </>
          )}

          {/* ════════ TAB 2: FOUNDER'S METRICS ════════ */}
          {activeTab === 'Founders' && <FoundersTab monthlyKPIs={monthlyKPIs} pulse={pulse} transactions={transactions} recurring={recurring} fixedVar={fixedVar} incomeConc={incomeConc} consecutiveProfit={consecutiveProfit} curMonth={curMonth} />}

          {/* ════════ TAB 3: CASH FLOW ════════ */}
          {activeTab === 'CashFlow' && <CashFlowTab monthlyKPIs={monthlyKPIs} pulse={pulse} transactions={transactions} currentCash={currentCash} avgNetBurn={avgNetBurn} defaultStatus={defaultStatus} spikes={spikes} timing={timing} cashGap={cashGap} projectedCash={projectedCash} consecutiveProfit={consecutiveProfit} curMonth={curMonth} />}

          {/* ════════ TAB 4: SCENARIO SIMULATOR ════════ */}
          {activeTab === 'Simulator' && <SimulatorTab monthlyKPIs={monthlyKPIs} currentCash={currentCash} recurring={recurring} incomeConc={incomeConc} />}

          {/* ════════ TAB 5: INVESTOR REPORT ════════ */}
          {activeTab === 'Investor' && (
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-800 mb-4">Monthly Summary</h2>
              <div className="overflow-x-auto">
                <table className="min-w-full table-auto">
                  <thead className="bg-gray-50"><tr>
                    {['Month','Revenue','Expenses','Gross Profit','Net Profit','Gross Margin','Cash Flow'].map(h => <th key={h} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>)}
                  </tr></thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {monthlyKPIs.map((m, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-sm font-medium text-gray-900">{m.Month}</td>
                        <td className="px-4 py-2 text-sm text-green-600">{fmt(m['Total Revenue'])}</td>
                        <td className="px-4 py-2 text-sm text-red-600">{fmt(m['Total Expenses'])}</td>
                        <td className="px-4 py-2 text-sm text-gray-900">{fmt(m['Gross Profit'])}</td>
                        <td className="px-4 py-2 text-sm"><span className={m['Net Profit / Loss'] >= 0 ? 'text-green-600' : 'text-red-600'}>{fmt(m['Net Profit / Loss'])}</span></td>
                        <td className="px-4 py-2 text-sm text-gray-900">{fmtPct(m['Gross Margin %'])}</td>
                        <td className="px-4 py-2 text-sm text-gray-900">{fmt(m['Cumulative Cash Flow'])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ════════ TAB 6: TRANSACTIONS ════════ */}
          {activeTab === 'Transactions' && <TransactionsTab transactions={transactions} onUpdateTransaction={onUpdateTransaction} />}

        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   PLACEHOLDER SUB-COMPONENTS — will be filled in next edits
   ═══════════════════════════════════════════════════════════ */

const FoundersTab: React.FC<{
  monthlyKPIs: MonthlyKPI[]; pulse: BusinessPulse; transactions: CategorizedTransaction[];
  recurring: RecurringItem[]; fixedVar: ReturnType<typeof calcFixedVsVariable>;
  incomeConc: ReturnType<typeof calcIncomeConcentration>; consecutiveProfit: number; curMonth: MonthlyKPI | null;
}> = ({ monthlyKPIs, pulse, transactions, recurring, fixedVar, incomeConc, consecutiveProfit, curMonth }) => {
  const ops = transactions.filter(tx => tx['Exclude from P&L'] === 'NO');
  const totalCredits = ops.filter(tx => tx.Amount > 0).reduce((s, tx) => s + tx.Amount, 0);
  const totalDebits = ops.filter(tx => tx.Amount < 0).reduce((s, tx) => s + Math.abs(tx.Amount), 0);
  const activeMonths = monthlyKPIs.length || 1;
  const avgMonthlyIncome = totalCredits / activeMonths;
  const last3Avg = monthlyKPIs.slice(-3).reduce((s, m) => s + m['Total Revenue'], 0) / Math.max(1, monthlyKPIs.slice(-3).length);
  const prev3Avg = monthlyKPIs.slice(-6, -3).reduce((s, m) => s + m['Total Revenue'], 0) / Math.max(1, monthlyKPIs.slice(-6, -3).length);
  const threeMonthGrowth = prev3Avg > 0 ? ((last3Avg - prev3Avg) / prev3Avg) * 100 : 0;
  const bestMonthAmt = pulse.best_revenue_amount || 0;
  const curMonthRev = curMonth ? curMonth['Total Revenue'] : 0;
  const gapPct = bestMonthAmt > 0 ? ((bestMonthAmt - curMonthRev) / bestMonthAmt) * 100 : 0;
  const runRate = curMonthRev * 12;
  const salaryPctOfExp = totalDebits > 0 ? (ops.filter(tx => tx.Category === 'Salaries & Payroll').reduce((s, tx) => s + Math.abs(tx.Amount), 0) / totalDebits) * 100 : 0;
  const totalRecurring = recurring.reduce((s, r) => s + r.monthlyAmount, 0);
  const recurringPct = totalDebits > 0 ? (totalRecurring * activeMonths / totalDebits) * 100 : 0;
  const expByCategory: Record<string, number> = {};
  ops.filter(tx => tx.Amount < 0).forEach(tx => { expByCategory[tx.Category] = (expByCategory[tx.Category] || 0) + Math.abs(tx.Amount); });
  const maxCatSpend = Math.max(...Object.values(expByCategory), 0);
  const expConcentration = totalDebits > 0 ? (maxCatSpend / totalDebits) * 100 : 0;
  const cogsTx = ops.filter(tx => tx.Category === 'Cost of Goods Sold (COGS)');
  const totalCOGS = cogsTx.reduce((s, tx) => s + Math.abs(tx.Amount), 0);
  const grossProfit = totalCOGS > 0 ? totalCredits - totalCOGS : totalCredits - totalDebits;
  const hasCOGS = totalCOGS > 0;
  const breakEven = pulse.avg_monthly_expenses || 0;
  const breakEvenAchieved = consecutiveProfit > 0;
  const ieRatio = curMonth && curMonth['Total Expenses'] > 0 ? curMonth['Total Revenue'] / curMonth['Total Expenses'] : 0;
  const ieAngle = Math.min(Math.max(ieRatio, 0), 2);

  // Top 5 expense categories — last 3 months
  const last3Months = monthlyKPIs.slice(-3).map(m => m.Month);
  const last3Txs = ops.filter(tx => tx.Amount < 0 && last3Months.includes(getMonth(tx.Date) || ''));
  const catTotals3: Record<string, number> = {};
  last3Txs.forEach(tx => { catTotals3[tx.Category] = (catTotals3[tx.Category] || 0) + Math.abs(tx.Amount); });
  const top5Cats = Object.entries(catTotals3).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const top5Max = top5Cats.length > 0 ? top5Cats[0][1] : 1;

  return (
    <div className="space-y-8">
      {/* ── Income Story ── */}
      <section>
        <h2 className="text-2xl font-bold text-gray-800 mb-4">💰 Income Story</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <KpiCard title="Total Revenue — Last 12 Months" value={fmt(totalCredits)} bg="bg-teal-50" text="text-teal-600" />
          <KpiCard title="Average Monthly Income" value={fmt(avgMonthlyIncome)} bg="bg-blue-50" text="text-blue-600" />
          <KpiCard title="3-Month Income Growth Rate" value={fmtPct(threeMonthGrowth)} bg="bg-blue-50" text="text-blue-600"
            badge={threeMonthGrowth < 0 ? <AlertBadge level="yellow" message="Negative growth" /> : undefined} />
          <KpiCard title="Best Month vs Current" value={`${fmt(bestMonthAmt)} | ${fmt(curMonthRev)}`} sub={`Gap: ${gapPct.toFixed(0)}%`} bg="bg-indigo-50" text="text-indigo-600"
            badge={curMonthRev < bestMonthAmt * 0.7 ? <AlertBadge level="yellow" message="Current < 70% of best" /> : undefined} />
          <div className="bg-teal-50 p-4 rounded-lg">
            <div className="text-lg font-bold text-teal-600">Income Concentration Risk</div>
            <div className="text-sm mt-1">Top source: <strong>{incomeConc.topSource}</strong> — {incomeConc.topSourcePct}% of income</div>
            {incomeConc.isConcentrated && <div className="mt-1"><AlertBadge level="red" message="Single source > 50% of income" /></div>}
          </div>
          <KpiCard title="Revenue Run Rate" value={fmt(runRate)} bg="bg-green-50" text="text-green-600" />
        </div>
      </section>

      {/* ── Expense Story ── */}
      <section>
        <h2 className="text-2xl font-bold text-gray-800 mb-4">📊 Expense Story</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <KpiCard title="Fixed Expenses" value={fmtPct(fixedVar.fixedPct)} sub={fmt(fixedVar.fixedAmount)} bg="bg-slate-50" text="text-slate-600"
            badge={fixedVar.fixedPct > 70 ? <AlertBadge level="red" message="Fixed > 70%" /> : undefined} />
          <KpiCard title="Variable Expenses" value={fmtPct(fixedVar.variablePct)} sub={fmt(fixedVar.variableAmount)} bg="bg-slate-50" text="text-slate-600" />
          <KpiCard title="Salary as % of Expenses" value={fmtPct(salaryPctOfExp)} bg="bg-orange-50" text="text-orange-600"
            badge={salaryPctOfExp > 80 ? <AlertBadge level="red" message="> 80% of expenses" /> : salaryPctOfExp > 60 ? <AlertBadge level="yellow" message="> 60% of expenses" /> : undefined} />
          <KpiCard title="Expense Concentration" value={fmtPct(expConcentration)} bg="bg-red-50" text="text-red-600"
            badge={expConcentration > 50 ? <AlertBadge level="yellow" message="> 50% single category" /> : undefined} />
        </div>
        {/* Recurring expenses list */}
        <div className="bg-white border border-gray-200 rounded-lg p-4 mb-4">
          <h3 className="text-lg font-semibold mb-2">Recurring Expenses Detected {recurringPct > 50 && <AlertBadge level="yellow" message={`Recurring > 50% of expenses`} />}</h3>
          {recurring.length === 0 ? <p className="text-gray-500 text-sm">No recurring expenses detected</p> : (
            <table className="min-w-full table-auto text-sm"><thead className="bg-gray-50"><tr><th className="px-3 py-1 text-left">Description</th><th className="px-3 py-1 text-right">Monthly</th><th className="px-3 py-1 text-right">Annual</th></tr></thead>
              <tbody>{recurring.map((r, i) => <tr key={i} className="border-b"><td className="px-3 py-1">{r.description}</td><td className="px-3 py-1 text-right">{fmt(r.monthlyAmount)}</td><td className="px-3 py-1 text-right">{fmt(r.annualCost)}</td></tr>)}</tbody></table>
          )}
        </div>
        {/* Top 5 categories bar chart */}
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-3">Top 5 Expense Categories (Last 3 Months)</h3>
          <div className="space-y-2">
            {top5Cats.map(([cat, total], i) => (
              <div key={cat} className="flex items-center gap-2">
                <span className="text-sm w-48 truncate">{cat}</span>
                <div className="flex-1 bg-gray-100 rounded-full h-6">
                  <div className="h-6 rounded-full flex items-center px-2 text-xs text-white font-medium" style={{ width: `${(total / top5Max) * 100}%`, backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}>{fmt(total)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Profitability Story ── */}
      <section>
        <h2 className="text-2xl font-bold text-gray-800 mb-4">📈 Profitability Story</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
          <KpiCard title={hasCOGS ? "Gross Profit" : "Net Profit (No COGS detected)"} value={fmt(grossProfit)} bg={grossProfit >= 0 ? 'bg-green-50' : 'bg-red-50'} text={grossProfit >= 0 ? 'text-green-600' : 'text-red-600'}
            badge={grossProfit < 0 ? <AlertBadge level="red" message="Negative" /> : undefined} />
          <div className="bg-teal-50 p-4 rounded-lg">
            <div className="text-lg font-bold text-teal-600">Break-even Point</div>
            <div className="text-sm">Break-even: {fmt(breakEven)}/month</div>
            {breakEvenAchieved ? <div className="text-sm text-green-600 mt-1">✅ Profitable for {consecutiveProfit} consecutive months</div> : <div className="text-sm text-yellow-600 mt-1">⚠️ Not yet achieved</div>}
            {curMonthRev < breakEven && <div className="mt-1"><AlertBadge level="yellow" message="Current income < break-even" /></div>}
          </div>
        </div>
        {/* Net Profit 12-month bar chart */}
        <div className="bg-white border border-gray-200 rounded-lg p-4 mb-4">
          <h3 className="text-lg font-semibold mb-3">Net Profit / Loss — 12 Months {monthlyKPIs.filter((_, i, a) => { let c = 0; for (let j = i; j >= 0 && a[j]['Net Profit / Loss'] < 0; j--) c++; return c >= 3; }).length > 0 && <AlertBadge level="red" message="3+ consecutive loss months" />}</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={monthlyKPIs.slice(-12).map(m => ({ name: fmtMonth(m.Month), value: m['Net Profit / Loss'], fill: m['Net Profit / Loss'] >= 0 ? COLORS.profit : COLORS.loss }))}>
              <XAxis dataKey="name" /><YAxis /><Tooltip formatter={(v: number) => fmt(v)} /><ReferenceLine y={0} stroke="#999" />
              <Bar dataKey="value">{monthlyKPIs.slice(-12).map((m, i) => <Cell key={i} fill={m['Net Profit / Loss'] >= 0 ? COLORS.profit : COLORS.loss} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        {/* Net Margin 6-month line */}
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-3">Net Profit Margin % — 6 Months</h3>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={monthlyKPIs.slice(-6).map(m => ({ name: fmtMonth(m.Month), margin: Math.round(m['Net Margin %'] * 10) / 10 }))}>
              <XAxis dataKey="name" /><YAxis /><Tooltip /><ReferenceLine y={0} stroke="#999" />
              <Line type="monotone" dataKey="margin" stroke={COLORS.income} strokeWidth={2} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* ── Momentum Indicators ── */}
      <section>
        <h2 className="text-2xl font-bold text-gray-800 mb-4">🚀 Momentum Indicators</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-gray-200 rounded-lg p-6 text-center">
            <div className={`text-5xl font-bold ${consecutiveProfit >= 3 ? 'text-green-600' : 'text-gray-400'}`}>{consecutiveProfit}</div>
            <div className="text-sm text-gray-600 mt-1">Consecutive Profitable Months</div>
            {consecutiveProfit >= 3 && <div className="mt-2"><AlertBadge level="green" message="Strong streak!" /></div>}
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold mb-2">Income to Expense Ratio</h3>
            <div className="flex items-center justify-center">
              <svg viewBox="0 0 200 120" width="200" height="120">
                <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#e5e7eb" strokeWidth="16" strokeLinecap="round" />
                <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke={ieRatio >= 1 ? COLORS.profit : COLORS.loss} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${(ieAngle / 2) * 251.2} 251.2`} />
                <text x="100" y="90" textAnchor="middle" fontSize="24" fontWeight="bold" fill={ieRatio >= 1 ? COLORS.profit : COLORS.loss}>{ieRatio.toFixed(2)}x</text>
                <text x="20" y="115" textAnchor="middle" fontSize="10" fill="#999">0</text>
                <text x="100" y="20" textAnchor="middle" fontSize="10" fill="#999">1.0</text>
                <text x="180" y="115" textAnchor="middle" fontSize="10" fill="#999">2.0</text>
              </svg>
            </div>
            {ieRatio < 1 && <div className="text-center mt-1"><AlertBadge level="red" message="Below break-even" /></div>}
          </div>
        </div>
      </section>
    </div>
  );
};

const CashFlowTab: React.FC<{
  monthlyKPIs: MonthlyKPI[]; pulse: BusinessPulse; transactions: CategorizedTransaction[];
  currentCash: number; avgNetBurn: number; defaultStatus: string;
  spikes: { month: string; amount: number; pctAboveAverage: number }[];
  timing: { week1Pct: number; week2Pct: number; week3Pct: number; week4Pct: number };
  cashGap: { avgExpenseDay: number; avgIncomeDay: number; gapDays: number; hasGap: boolean };
  projectedCash: { base: { month: string; cash: number }[]; optimistic: { month: string; cash: number }[]; pessimistic: { month: string; cash: number }[] };
  consecutiveProfit: number; curMonth: MonthlyKPI | null;
}> = ({ monthlyKPIs, pulse, transactions, currentCash, avgNetBurn, defaultStatus, spikes, timing, cashGap, projectedCash, consecutiveProfit, curMonth }) => {
  const avgExp = pulse.avg_monthly_expenses || 0;
  const cashRunway = avgNetBurn > 0 ? currentCash / avgNetBurn : Infinity;
  const runwayLevel: 'red' | 'yellow' | 'green' = cashRunway < 3 ? 'red' : cashRunway <= 6 ? 'yellow' : 'green';
  const depletionDate = avgNetBurn > 0
    ? (() => { const d = new Date(); d.setMonth(d.getMonth() + Math.floor(cashRunway)); return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); })()
    : 'Not Applicable';
  const last6 = monthlyKPIs.slice(-6);
  const burnData = last6.map(m => {
    const burn = Math.max(0, m['Total Expenses'] - m['Total Revenue']);
    return { name: fmtMonth(m.Month), burn, positive: burn === 0 };
  });
  const burnLast3 = monthlyKPIs.slice(-3);
  const burnPrev3 = monthlyKPIs.slice(-6, -3);
  const avgBurnL3 = burnLast3.reduce((s, m) => s + Math.max(0, m['Total Expenses'] - m['Total Revenue']), 0) / Math.max(1, burnLast3.length);
  const avgBurnP3 = burnPrev3.reduce((s, m) => s + Math.max(0, m['Total Expenses'] - m['Total Revenue']), 0) / Math.max(1, burnPrev3.length);
  const burnTrend = avgBurnP3 > 0 ? ((avgBurnL3 - avgBurnP3) / avgBurnP3) * 100 : 0;
  const burnTrendLabel = burnTrend > 10 ? '🔴 Increasing' : burnTrend < -10 ? '🟢 Decreasing' : '🟡 Stable';
  const burnIncreasing3 = burnLast3.length === 3 && burnLast3[1]['Monthly Burn (Net)'] > burnLast3[0]['Monthly Burn (Net)'] && burnLast3[2]['Monthly Burn (Net)'] > burnLast3[1]['Monthly Burn (Net)'];

  const largestOutflow = useMemo(() => {
    if (!curMonth) return { desc: 'N/A', amount: 0, date: '' };
    const ops = transactions.filter(tx => tx.Amount < 0 && getMonth(tx.Date) === curMonth.Month);
    if (ops.length === 0) return { desc: 'N/A', amount: 0, date: '' };
    const max = ops.reduce((a, b) => Math.abs(b.Amount) > Math.abs(a.Amount) ? b : a);
    return { desc: max.Description, amount: Math.abs(max.Amount), date: max.Date || '' };
  }, [transactions, curMonth]);

  const safetyBuffer = avgExp * 6;
  const safetyPct = safetyBuffer > 0 ? Math.min(100, (currentCash / safetyBuffer) * 100) : 100;
  const savingsRate = monthlyKPIs.length > 0 ? monthlyKPIs[monthlyKPIs.length - 1]['Net Profit / Loss'] : 0;
  const monthsToSafety = savingsRate > 0 ? Math.max(0, (safetyBuffer - currentCash) / savingsRate) : Infinity;
  const backLoaded = timing.week3Pct + timing.week4Pct > 60;

  // Project break-even
  const baseBreakEven = projectedCash.base.findIndex((p, i) => i > 0 && p.cash > projectedCash.base[i - 1].cash);
  const anyHitsZero = projectedCash.pessimistic.some(p => p.cash <= 0) || projectedCash.base.some(p => p.cash <= 0);

  // Merge projected data for chart
  const projChartData = projectedCash.base.map((b, i) => ({
    name: fmtMonth(b.month), base: b.cash,
    optimistic: projectedCash.optimistic[i]?.cash || 0,
    pessimistic: projectedCash.pessimistic[i]?.cash || 0,
  }));

  const weekData = [
    { name: 'W1', pct: timing.week1Pct }, { name: 'W2', pct: timing.week2Pct },
    { name: 'W3', pct: timing.week3Pct }, { name: 'W4', pct: timing.week4Pct },
  ];

  return (
    <div className="space-y-8">
      {/* Cash Position */}
      <section>
        <h2 className="text-2xl font-bold text-gray-800 mb-4">🏦 Cash Position</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <div className="bg-teal-50 p-6 rounded-lg col-span-1 md:col-span-2 lg:col-span-1">
            <div className="text-3xl font-bold text-teal-600">{fmt(currentCash)}</div>
            <div className="text-sm text-teal-800">Current Cash Balance</div>
            {currentCash < avgExp && <div className="mt-1"><AlertBadge level="red" message="Below 1 month of avg expenses" /></div>}
          </div>
          <div className={`p-6 rounded-lg ${runwayLevel === 'red' ? 'bg-red-50' : runwayLevel === 'yellow' ? 'bg-yellow-50' : 'bg-green-50'}`}>
            <div className={`text-3xl font-bold ${runwayLevel === 'red' ? 'text-red-600' : runwayLevel === 'yellow' ? 'text-yellow-600' : 'text-green-600'}`}>
              {cashRunway === Infinity ? '✅ Cash Flow Positive' : `${cashRunway.toFixed(1)} months`}
            </div>
            <div className="text-sm">Cash Runway</div>
            <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
              <div className={`h-2 rounded-full ${runwayLevel === 'red' ? 'bg-red-500' : runwayLevel === 'yellow' ? 'bg-yellow-500' : 'bg-green-500'}`}
                style={{ width: `${Math.min(100, (cashRunway / 12) * 100)}%` }} />
            </div>
            {cashRunway < 3 && <div className="mt-1"><AlertBadge level="red" message="< 3 months" /></div>}
          </div>
          <KpiCard title="Projected Cash Depletion" value={depletionDate} bg={avgNetBurn > 0 && cashRunway < 6 ? 'bg-red-50' : 'bg-gray-50'} text={avgNetBurn > 0 && cashRunway < 6 ? 'text-red-600' : 'text-gray-600'}
            badge={avgNetBurn > 0 && cashRunway < 6 ? <AlertBadge level="red" message="Within 6 months" /> : undefined} />
          <div className={`p-6 rounded-lg ${defaultStatus === 'default-alive' ? 'bg-green-50' : 'bg-red-50'}`}>
            <div className={`text-2xl font-bold ${defaultStatus === 'default-alive' ? 'text-green-600' : 'text-red-600'}`}>
              {defaultStatus === 'default-alive' ? '✅ Default Alive' : '❌ Default Dead'}
            </div>
            <div className="text-xs text-gray-500 mt-1">Paul Graham Framework</div>
          </div>
        </div>
      </section>

      {/* Burn Analysis */}
      <section>
        <h2 className="text-2xl font-bold text-gray-800 mb-4">🔥 Burn Analysis</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold mb-2">Monthly Net Burn — 6 Months {burnIncreasing3 && <AlertBadge level="red" message="Increasing 3 months" />}</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={burnData}><XAxis dataKey="name" /><YAxis /><Tooltip formatter={(v: number) => fmt(v)} />
                <Bar dataKey="burn" fill={COLORS.expenses}>{burnData.map((d, i) => <Cell key={i} fill={d.positive ? COLORS.profit : COLORS.expenses} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-4">
            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="text-lg font-semibold">Burn Trend</div>
              <div className="text-2xl font-bold mt-1">{burnTrendLabel}</div>
            </div>
            <KpiCard title="Largest Single Outflow This Month" value={fmt(largestOutflow.amount)} sub={`${largestOutflow.desc} — ${largestOutflow.date}`}
              bg="bg-red-50" text="text-red-600" badge={curMonth && largestOutflow.amount > curMonth['Total Expenses'] * 0.3 ? <AlertBadge level="yellow" message="> 30% of monthly expenses" /> : undefined} />
          </div>
        </div>
        {spikes.length > 0 && (
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold mb-2">Expense Spike Detection <AlertBadge level="yellow" message="Spikes detected" /></h3>
            <table className="min-w-full text-sm"><thead className="bg-gray-50"><tr><th className="px-3 py-1 text-left">Month</th><th className="px-3 py-1 text-right">Amount</th><th className="px-3 py-1 text-right">% Above Avg</th></tr></thead>
              <tbody>{spikes.map((s, i) => <tr key={i} className="border-b"><td className="px-3 py-1">{s.month}</td><td className="px-3 py-1 text-right">{fmt(s.amount)}</td><td className="px-3 py-1 text-right text-red-600">{s.pctAboveAverage.toFixed(1)}%</td></tr>)}</tbody></table>
          </div>
        )}
      </section>

      {/* Cash Flow Pattern */}
      <section>
        <h2 className="text-2xl font-bold text-gray-800 mb-4">📅 Cash Flow Pattern</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold mb-2">Income Timing Pattern {backLoaded && <AlertBadge level="yellow" message="Back-loaded" />}</h3>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={weekData}><XAxis dataKey="name" /><YAxis /><Tooltip />
                <Bar dataKey="pct" fill={COLORS.income}>{weekData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <KpiCard title="Cash Gap Alert" value={cashGap.hasGap ? `⚠️ Cash Gap Detected — ${cashGap.gapDays} days` : '✅ No significant gap'}
            sub={`Avg expenses go out: Day ${cashGap.avgExpenseDay} | Avg income arrives: Day ${cashGap.avgIncomeDay}`}
            bg={cashGap.hasGap ? 'bg-yellow-50' : 'bg-green-50'} text={cashGap.hasGap ? 'text-yellow-600' : 'text-green-600'}
            badge={cashGap.hasGap ? <AlertBadge level="yellow" message={`Gap > 7 days`} /> : undefined} />
        </div>
      </section>

      {/* Forward Projection */}
      <section>
        <h2 className="text-2xl font-bold text-gray-800 mb-4">🔮 Forward Projection</h2>
        <div className="bg-white border border-gray-200 rounded-lg p-4 mb-4">
          <h3 className="text-lg font-semibold mb-2">Projected Cash — Next 6 Months {anyHitsZero && <AlertBadge level="red" message="Scenario hits zero" />}</h3>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={projChartData}><XAxis dataKey="name" /><YAxis /><Tooltip formatter={(v: number) => fmt(v)} /><Legend />
              <Line type="monotone" dataKey="base" stroke={COLORS.income} strokeWidth={2} name="Base" />
              <Line type="monotone" dataKey="optimistic" stroke={COLORS.profit} strokeWidth={2} strokeDasharray="5 5" name="Optimistic" />
              <Line type="monotone" dataKey="pessimistic" stroke={COLORS.loss} strokeWidth={2} strokeDasharray="5 5" name="Pessimistic" />
              <ReferenceLine y={0} stroke="#ef4444" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <KpiCard title="Break-even Projection" value={consecutiveProfit > 0 ? `Break-even achieved — ${consecutiveProfit} profitable months` : baseBreakEven >= 0 ? `Projected: ${fmtMonth(projectedCash.base[baseBreakEven]?.month || '')}` : 'Not projected within 6 months'}
            bg="bg-teal-50" text="text-teal-600" />
          <div className="bg-blue-50 p-4 rounded-lg">
            <div className="text-lg font-semibold text-blue-600">Months to Safety</div>
            {currentCash >= safetyBuffer ? <div className="text-green-600 font-bold">✅ Safety Buffer Achieved</div> : (
              <>
                <div className="w-full bg-gray-200 rounded-full h-4 mt-2">
                  <div className="h-4 rounded-full bg-blue-500 text-xs text-white flex items-center justify-center" style={{ width: `${safetyPct}%` }}>{safetyPct.toFixed(0)}%</div>
                </div>
                <div className="text-sm mt-1">{monthsToSafety === Infinity ? 'Not saving' : `${monthsToSafety.toFixed(1)} months to safety`}</div>
              </>
            )}
          </div>
          <KpiCard title="Min Safe / Ideal Balance" value={`${fmt(avgExp)} / ${fmt(avgExp * 3)}`} sub="Min = 1× avg expenses | Ideal = 3× avg expenses" bg="bg-gray-50" text="text-gray-600" />
        </div>
      </section>
    </div>
  );
};

const SimulatorTab: React.FC<{
  monthlyKPIs: MonthlyKPI[];
  currentCash: number; recurring: RecurringItem[]; incomeConc: ReturnType<typeof calcIncomeConcentration>;
}> = ({ monthlyKPIs, currentCash, recurring, incomeConc }) => {
  const [incomeChangePct, setIncomeChangePct] = useState(0);
  const [newCosts, setNewCosts] = useState<{ label: string; amount: number }[]>([]);
  const [newCostLabel, setNewCostLabel] = useState('');
  const [newCostAmount, setNewCostAmount] = useState(0);
  const [removedDescs, setRemovedDescs] = useState<Set<string>>(new Set());
  const [oneTimeIncome, setOneTimeIncome] = useState<{ amount: number; month: number }[]>([]);
  const [oneTimeCost, setOneTimeCost] = useState<{ amount: number; month: number }[]>([]);
  const [funding, setFunding] = useState<{ amount: number; month: number } | null>(null);
  const [oiAmt, setOiAmt] = useState(0); const [oiMonth, setOiMonth] = useState(1);
  const [ocAmt, setOcAmt] = useState(0); const [ocMonth, setOcMonth] = useState(1);
  const [fAmt, setFAmt] = useState(0); const [fMonth, setFMonth] = useState(1);

  const last3 = monthlyKPIs.slice(-3);
  const baseAvgIncome = last3.length > 0 ? last3.reduce((s, m) => s + m['Total Revenue'], 0) / last3.length : 0;
  const baseAvgExpenses = last3.length > 0 ? last3.reduce((s, m) => s + m['Total Expenses'], 0) / last3.length : 0;
  const removedTotal = recurring.filter(r => removedDescs.has(r.description)).reduce((s, r) => s + r.monthlyAmount, 0);
  const addedTotal = newCosts.reduce((s, c) => s + c.amount, 0);

  const newMonthlyIncome = baseAvgIncome * (1 + incomeChangePct / 100);
  const newMonthlyExpenses = baseAvgExpenses + addedTotal - removedTotal;
  const newNetBurn = Math.max(0, newMonthlyExpenses - newMonthlyIncome);
  const newRunway = newNetBurn > 0 ? currentCash / newNetBurn : Infinity;
  const oldNetBurn = Math.max(0, baseAvgExpenses - baseAvgIncome);
  const oldRunway = oldNetBurn > 0 ? currentCash / oldNetBurn : Infinity;
  const newNetPosition = newMonthlyIncome - newMonthlyExpenses;
  const oldNetPosition = baseAvgIncome - baseAvgExpenses;
  const newDepletion = newNetBurn > 0
    ? (() => { const d = new Date(); d.setMonth(d.getMonth() + Math.floor(newRunway)); return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); })()
    : 'Default Alive';

  // 12-month projection
  const cashByMonth: { month: number; label: string; cash: number }[] = [];
  let cash = currentCash;
  const now = new Date();
  for (let m = 1; m <= 12; m++) {
    const d = new Date(now.getFullYear(), now.getMonth() + m, 1);
    const label = `${d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })}`;
    let inc = newMonthlyIncome;
    let exp = newMonthlyExpenses;
    for (const oi of oneTimeIncome) { if (oi.month === m) inc += oi.amount; }
    for (const oc of oneTimeCost) { if (oc.month === m) exp += oc.amount; }
    if (funding && funding.month === m) cash += funding.amount;
    cash += inc - exp;
    cashByMonth.push({ month: m, label, cash: Math.round(cash) });
  }

  const projBreakEven = newMonthlyIncome >= newMonthlyExpenses ? 'Already profitable' : (cashByMonth.find(c => c.cash <= 0) ? `Cash depleted by ${cashByMonth.find(c => c.cash <= 0)?.label}` : 'Sustainable for 12+ months');

  const addNewCost = () => { if (newCostLabel && newCostAmount > 0) { setNewCosts([...newCosts, { label: newCostLabel, amount: newCostAmount }]); setNewCostLabel(''); setNewCostAmount(0); } };
  const topSourcePct = incomeConc.topSourcePct || 30;

  const presets = [
    { label: '👤 Hire someone', action: () => { setNewCosts([...newCosts, { label: 'New Hire Salary', amount: 40000 }]); } },
    { label: '📉 Revenue -30%', action: () => setIncomeChangePct(-30) },
    { label: '💰 Raise ₹10L', action: () => { setFunding({ amount: 1000000, month: 1 }); setFAmt(1000000); setFMonth(1); } },
    { label: '✂️ Cut variable costs', action: () => { const allDescs = new Set(recurring.map(r => r.description)); setRemovedDescs(new Set()); /* remove non-recurring = reset */ setRemovedDescs(allDescs); } },
    { label: '👤 Lose biggest client', action: () => setIncomeChangePct(-topSourcePct) },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">🧪 Scenario Simulator</h2>

      {/* Pre-built buttons */}
      <div className="flex flex-wrap gap-2">
        {presets.map((p, i) => (
          <button key={i} onClick={p.action} className="bg-teal-100 text-teal-800 px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-teal-200 transition-colors">{p.label}</button>
        ))}
        <button onClick={() => { setIncomeChangePct(0); setNewCosts([]); setRemovedDescs(new Set()); setOneTimeIncome([]); setOneTimeCost([]); setFunding(null); }}
          className="bg-gray-100 text-gray-600 px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-gray-200">🔄 Reset All</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ── Inputs ── */}
        <div className="space-y-4">
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <label className="block text-sm font-semibold mb-2">Monthly Income Change: <span className={incomeChangePct >= 0 ? 'text-green-600' : 'text-red-600'}>{incomeChangePct}%</span></label>
            <input type="range" min={-50} max={100} value={incomeChangePct} onChange={e => setIncomeChangePct(Number(e.target.value))} className="w-full accent-teal-500" />
            <div className="flex justify-between text-xs text-gray-400"><span>-50%</span><span>0%</span><span>+100%</span></div>
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h4 className="text-sm font-semibold mb-2">Add New Recurring Cost</h4>
            <div className="flex gap-2">
              <input type="text" placeholder="Cost label" value={newCostLabel} onChange={e => setNewCostLabel(e.target.value)} className="border rounded px-2 py-1 text-sm flex-1" />
              <input type="number" placeholder="₹ Amount" value={newCostAmount || ''} onChange={e => setNewCostAmount(Number(e.target.value))} className="border rounded px-2 py-1 text-sm w-28" />
              <button onClick={addNewCost} className="bg-teal-500 text-white px-3 py-1 rounded text-sm hover:bg-teal-600">Add</button>
            </div>
            {newCosts.length > 0 && <div className="mt-2 space-y-1">{newCosts.map((c, i) => (
              <div key={i} className="flex justify-between items-center bg-red-50 px-2 py-1 rounded text-sm">
                <span>{c.label}: {fmt(c.amount)}/mo</span>
                <button onClick={() => setNewCosts(newCosts.filter((_, j) => j !== i))} className="text-red-500 text-xs">✕</button>
              </div>
            ))}</div>}
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h4 className="text-sm font-semibold mb-2">Remove Existing Recurring Cost</h4>
            <div className="space-y-1 max-h-32 overflow-y-auto">{recurring.map(r => (
              <label key={r.description} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={removedDescs.has(r.description)} onChange={e => {
                  const next = new Set(removedDescs);
                  e.target.checked ? next.add(r.description) : next.delete(r.description);
                  setRemovedDescs(next);
                }} className="accent-teal-500" />
                {r.description} ({fmt(r.monthlyAmount)}/mo)
              </label>
            ))}</div>
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h4 className="text-sm font-semibold mb-2">One-Time Events</h4>
            <div className="flex gap-2 mb-2">
              <input type="number" placeholder="Income ₹" value={oiAmt || ''} onChange={e => setOiAmt(Number(e.target.value))} className="border rounded px-2 py-1 text-sm w-28" />
              <select value={oiMonth} onChange={e => setOiMonth(Number(e.target.value))} className="border rounded px-2 py-1 text-sm">{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Month {i + 1}</option>)}</select>
              <button onClick={() => { if (oiAmt > 0) { setOneTimeIncome([...oneTimeIncome, { amount: oiAmt, month: oiMonth }]); setOiAmt(0); } }} className="bg-green-500 text-white px-2 py-1 rounded text-sm">+ Income</button>
            </div>
            <div className="flex gap-2 mb-2">
              <input type="number" placeholder="Cost ₹" value={ocAmt || ''} onChange={e => setOcAmt(Number(e.target.value))} className="border rounded px-2 py-1 text-sm w-28" />
              <select value={ocMonth} onChange={e => setOcMonth(Number(e.target.value))} className="border rounded px-2 py-1 text-sm">{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Month {i + 1}</option>)}</select>
              <button onClick={() => { if (ocAmt > 0) { setOneTimeCost([...oneTimeCost, { amount: ocAmt, month: ocMonth }]); setOcAmt(0); } }} className="bg-red-500 text-white px-2 py-1 rounded text-sm">+ Cost</button>
            </div>
            <div className="flex gap-2">
              <input type="number" placeholder="Funding ₹" value={fAmt || ''} onChange={e => setFAmt(Number(e.target.value))} className="border rounded px-2 py-1 text-sm w-28" />
              <select value={fMonth} onChange={e => setFMonth(Number(e.target.value))} className="border rounded px-2 py-1 text-sm">{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Month {i + 1}</option>)}</select>
              <button onClick={() => { if (fAmt > 0) setFunding({ amount: fAmt, month: fMonth }); }} className="bg-blue-500 text-white px-2 py-1 rounded text-sm">💰 Inject</button>
            </div>
          </div>
        </div>

        {/* ── Outputs ── */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className={`p-4 rounded-lg ${newRunway < 3 ? 'bg-red-50' : 'bg-green-50'}`}>
              <div className={`text-2xl font-bold ${newRunway < 3 ? 'text-red-600' : 'text-green-600'}`}>{newRunway === Infinity ? '∞' : `${newRunway.toFixed(1)} mo`}</div>
              <div className="text-sm font-medium">New Cash Runway</div>
              <div className="text-xs text-gray-500">Was: {oldRunway === Infinity ? '∞' : `${oldRunway.toFixed(1)} mo`}</div>
              {newRunway < 3 && <AlertBadge level="red" message="< 3 months" />}
            </div>
            <div className={`p-4 rounded-lg ${newNetPosition >= 0 ? 'bg-green-50' : 'bg-red-50'}`}>
              <div className={`text-2xl font-bold ${newNetPosition >= 0 ? 'text-green-600' : 'text-red-600'}`}>{fmt(newNetPosition)}</div>
              <div className="text-sm font-medium">New Monthly Net</div>
              <div className="text-xs text-gray-500">Was: {fmt(oldNetPosition)}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <KpiCard title="New Depletion Date" value={newDepletion} bg="bg-gray-50" text="text-gray-600" />
            <KpiCard title="Break-even Status" value={projBreakEven} bg="bg-teal-50" text="text-teal-600" />
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold mb-2">Cash Balance — Next 12 Months</h3>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={cashByMonth.map(c => ({ name: c.label, cash: c.cash }))}>
                <XAxis dataKey="name" /><YAxis /><Tooltip formatter={(v: number) => fmt(v)} />
                <Line type="monotone" dataKey="cash" stroke={COLORS.income} strokeWidth={2} dot={{ r: 3 }} />
                <ReferenceLine y={0} stroke={COLORS.loss} strokeWidth={2} label="Zero" />
                {funding && <ReferenceLine x={cashByMonth[funding.month - 1]?.label} stroke={COLORS.profit} strokeDasharray="5 5" label="💰" />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

const TransactionsTab: React.FC<{
  transactions: CategorizedTransaction[];
  onUpdateTransaction?: (index: number, updates: Partial<CategorizedTransaction>) => void;
}> = ({ transactions, onUpdateTransaction }) => {
  const [sortBy, setSortBy] = useState<'Date' | 'Amount' | 'Category' | 'Confidence'>('Date');
  const [filterCategory, setFilterCategory] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValues, setEditingValues] = useState<Partial<CategorizedTransaction>>({});

  const types = ['Income', 'COGS', 'Expense', 'Fixed Cost', 'Variable Cost'];
  const behaviors = ['', 'Fixed', 'Variable', 'Seasonal'];
  const categories = getCategoryList();

  const startEditing = (index: number, tx: CategorizedTransaction) => { setEditingIndex(index); setEditingValues({ Category: tx.Category, Type: tx.Type, Behavior: tx.Behavior }); };
  const saveEdit = () => { if (editingIndex !== null && onUpdateTransaction) { onUpdateTransaction(editingIndex, editingValues); setEditingIndex(null); setEditingValues({}); } };
  const cancelEdit = () => { setEditingIndex(null); setEditingValues({}); };
  const getOriginalIndex = (filteredTx: CategorizedTransaction): number => transactions.findIndex(tx => tx === filteredTx);

  const filtered = transactions
    .filter(tx => (filterCategory === 'All' || tx.Category === filterCategory) && tx.Description.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === 'Date') return new Date(a.Date || '').getTime() - new Date(b.Date || '').getTime();
      if (sortBy === 'Amount') return Math.abs(b.Amount) - Math.abs(a.Amount);
      if (sortBy === 'Category') return a.Category.localeCompare(b.Category);
      return b.Confidence - a.Confidence;
    });

  const highC = transactions.filter(tx => tx.Confidence >= 0.9).length;
  const medC = transactions.filter(tx => tx.Confidence >= 0.8 && tx.Confidence < 0.9).length;
  const lowC = transactions.filter(tx => tx.Confidence < 0.8).length;
  const allCats = [...new Set(transactions.map(tx => tx.Category))].sort();

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <KpiCard title="Total Transactions" value={String(transactions.length)} bg="bg-green-50" text="text-green-600" />
        <KpiCard title="High Confidence (≥90%)" value={String(highC)} bg="bg-blue-50" text="text-blue-600" />
        <KpiCard title="Medium (80-90%)" value={String(medC)} bg="bg-yellow-50" text="text-yellow-600" />
        <KpiCard title="Low (<80%)" value={String(lowC)} bg="bg-red-50" text="text-red-600" />
      </div>
      <div className="flex flex-wrap gap-4 mb-4 items-end">
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Sort by</label>
          <select value={sortBy} onChange={e => setSortBy(e.target.value as any)} className="border border-gray-300 rounded-md px-3 py-2">
            <option value="Date">Date</option><option value="Amount">Amount</option><option value="Category">Category</option><option value="Confidence">Confidence</option>
          </select></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Filter Category</label>
          <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2">
            <option value="All">All Categories</option>{allCats.map(c => <option key={c} value={c}>{c}</option>)}
          </select></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
          <input type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search descriptions..." className="border border-gray-300 rounded-md px-3 py-2" /></div>
        {onUpdateTransaction && (
          <button onClick={() => { if (editMode && editingIndex !== null) saveEdit(); setEditMode(!editMode); }}
            className={`text-white px-4 py-2 rounded-md ${editMode ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
            {editMode ? 'Done Editing' : 'Edit Transactions'}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full table-auto border-collapse">
          <thead className="bg-gray-50"><tr>
            {['Date', 'Description', 'Amount', 'Category', 'Confidence', 'Type', 'Behavior'].map(h => <th key={h} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>)}
            {editMode && <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Action</th>}
          </tr></thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filtered.map(tx => {
              const oi = getOriginalIndex(tx);
              const isEditing = editingIndex === oi;
              return (
                <tr key={oi} className={`hover:bg-gray-50 ${isEditing ? 'bg-blue-50' : ''}`}>
                  <td className="px-4 py-2 text-sm text-gray-900">{tx.Date}</td>
                  <td className="px-4 py-2 text-sm text-gray-900">{tx.Description}</td>
                  <td className="px-4 py-2 text-sm"><span className={tx.Amount >= 0 ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>{tx.Amount >= 0 ? '+' : ''}{tx.Amount.toFixed(2)}</span></td>
                  <td className="px-4 py-2 text-sm">{isEditing ? (
                    <select value={editingValues.Category || tx.Category} onChange={e => setEditingValues({ ...editingValues, Category: e.target.value })} className="border rounded px-2 py-1 w-full">
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}</select>
                  ) : tx.Category}</td>
                  <td className="px-4 py-2 text-sm"><span className={`px-2 py-1 rounded-full text-xs ${tx.Confidence >= 0.9 ? 'bg-green-100 text-green-800' : tx.Confidence >= 0.8 ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}`}>{(tx.Confidence * 100).toFixed(0)}%</span></td>
                  <td className="px-4 py-2 text-sm">{isEditing ? (
                    <select value={editingValues.Type || tx.Type} onChange={e => setEditingValues({ ...editingValues, Type: e.target.value })} className="border rounded px-2 py-1 w-full">
                      {types.map(t => <option key={t} value={t}>{t}</option>)}</select>
                  ) : tx.Type}</td>
                  <td className="px-4 py-2 text-sm">{isEditing ? (
                    <select value={editingValues.Behavior || tx.Behavior || ''} onChange={e => setEditingValues({ ...editingValues, Behavior: e.target.value })} className="border rounded px-2 py-1 w-full">
                      {behaviors.map(b => <option key={b} value={b}>{b || '—'}</option>)}</select>
                  ) : (tx.Behavior || '—')}</td>
                  {editMode && <td className="px-4 py-2 text-sm space-x-2">{isEditing ? (
                    <><button onClick={saveEdit} className="bg-green-600 text-white px-3 py-1 rounded text-xs">Save</button>
                    <button onClick={cancelEdit} className="bg-gray-400 text-white px-3 py-1 rounded text-xs">Cancel</button></>
                  ) : <button onClick={() => startEditing(oi, tx)} className="bg-blue-600 text-white px-3 py-1 rounded text-xs">Edit</button>}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DashboardPage;