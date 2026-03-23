import type { CategorizedTransaction } from './categorizer';

export interface MonthlyKPI {
  Month: string;
  'Total Revenue': number;
  'Total Expenses': number;
  COGS: number;
  Salaries: number;
  Marketing: number;
  SaaS: number;
  Rent: number;
  'Fixed Costs': number;
  'Variable Costs': number;
  'Gross Profit': number;
  'Net Profit / Loss': number;
  'Gross Margin %': number;
  'Net Margin %': number;
  'MoM Revenue Growth %': number;
  'MoM Expense Change %': number;
  'Income to Expense Ratio': number;
  'Fixed Cost %': number;
  'Variable Cost %': number;
  'Salary as % of Revenue': number;
  'Marketing as % of Revenue': number;
  'Cumulative Cash Flow': number;
  'Monthly Burn (Net)': number;
  'Cash Runway (months)': number;
}

export interface BusinessPulse {
  period_start: string;
  period_end: string;
  total_months: number;
  total_revenue: number;
  total_expenses: number;
  total_net_profit: number;
  avg_monthly_revenue: number;
  avg_monthly_expenses: number;
  avg_monthly_net: number;
  best_revenue_month: string;
  best_revenue_amount: number;
  worst_revenue_month: string;
  worst_revenue_amount: number;
  revenue_growth_pct: number | null;
  avg_gross_margin_pct: number;
  avg_net_margin_pct: number;
  avg_income_expense_ratio: number;
  avg_monthly_burn: number;
  cash_runway_months: number | null;
  current_cash_balance: number | null;
  closing_cash_balance_input: number | null;
  closing_cash_variance: number | null;
  top_expense_category: string;
  top_expense_amount: number;
  salary_pct_of_revenue: number;
  marketing_pct_of_revenue: number;
  revenue_per_employee: number | null;
  income_consistency_score: number;
  unmatched_rows: number;
}

export interface RecurringItem {
  description: string;
  monthlyAmount: number;
  monthsDetected: number;
  annualCost: number;
}

/* ─────────────────────── helpers ─────────────────────── */

export function getMonth(dateStr?: string): string | null {
  if (!dateStr || dateStr === 'NaN' || dateStr === '') return null;

  // Custom parsing for DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = dateStr.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    const y = parseInt(dmyMatch[3], 10);
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12 && y > 1900) {
      const date = new Date(y, m - 1, d);
      if (!isNaN(date.getTime())) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      }
    }
  }

  // Fallback to JS native parsing
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function getDayOfMonth(dateStr?: string): number | null {
  if (!dateStr || dateStr === 'NaN' || dateStr === '') return null;
  const dmyMatch = dateStr.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) return parseInt(dmyMatch[1], 10);
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return null;
  return date.getDate();
}

function filterOperating(transactions: CategorizedTransaction[]): CategorizedTransaction[] {
  return transactions.filter(tx => tx['Exclude from P&L'] === 'NO');
}

function groupByMonth(transactions: CategorizedTransaction[]): Record<string, CategorizedTransaction[]> {
  const groups: Record<string, CategorizedTransaction[]> = {};
  for (const tx of transactions) {
    const month = getMonth(tx.Date);
    if (!month) continue;
    if (!groups[month]) groups[month] = [];
    groups[month].push(tx);
  }
  return groups;
}

/* ─────────────────────── monthlySummary (existing) ─────────────────────── */

export function monthlySummary(
  transactions: CategorizedTransaction[],
  openingCashBalance: number = 0
): MonthlyKPI[] {
  const operatingTx = filterOperating(transactions);
  const monthlyGroups = groupByMonth(operatingTx);
  const months = Object.keys(monthlyGroups).sort();

  const rows: MonthlyKPI[] = [];

  for (const month of months) {
    const txs = monthlyGroups[month];
    const inflows = txs.filter(tx => tx.Amount > 0);
    const outflows = txs.filter(tx => tx.Amount < 0);

    const rev = inflows.reduce((sum, tx) => sum + tx.Amount, 0);
    const exp = outflows.reduce((sum, tx) => sum + Math.abs(tx.Amount), 0);
    const cogs = txs
      .filter(tx => tx.Category === 'Cost of Goods Sold (COGS)')
      .reduce((sum, tx) => sum + Math.abs(tx.Amount), 0);
    const sal = txs
      .filter(tx => tx.Category === 'Salaries & Payroll')
      .reduce((sum, tx) => sum + Math.abs(tx.Amount), 0);
    const mktg = txs
      .filter(tx => tx.Category === 'Marketing & Advertising')
      .reduce((sum, tx) => sum + Math.abs(tx.Amount), 0);
    const saas = txs
      .filter(tx => tx.Category === 'Software & SaaS Subscriptions')
      .reduce((sum, tx) => sum + Math.abs(tx.Amount), 0);
    const rent = txs
      .filter(tx => tx.Category === 'Rent & Office Space')
      .reduce((sum, tx) => sum + Math.abs(tx.Amount), 0);
    const fixed = txs
      .filter(tx => tx['Sub-category'] === 'Fixed Cost')
      .reduce((sum, tx) => sum + Math.abs(tx.Amount), 0);
    const variable = exp - fixed;
    const gross = rev - cogs;
    const net = rev - exp;

    rows.push({
      Month: month,
      'Total Revenue': rev,
      'Total Expenses': exp,
      COGS: cogs,
      Salaries: sal,
      Marketing: mktg,
      SaaS: saas,
      Rent: rent,
      'Fixed Costs': fixed,
      'Variable Costs': variable,
      'Gross Profit': gross,
      'Net Profit / Loss': net,
      'Gross Margin %': 0,
      'Net Margin %': 0,
      'MoM Revenue Growth %': 0,
      'MoM Expense Change %': 0,
      'Income to Expense Ratio': 0,
      'Fixed Cost %': 0,
      'Variable Cost %': 0,
      'Salary as % of Revenue': 0,
      'Marketing as % of Revenue': 0,
      'Cumulative Cash Flow': 0,
      'Monthly Burn (Net)': 0,
      'Cash Runway (months)': 0,
    });
  }

  if (rows.length === 0) return rows;

  // Calculate derived KPIs
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    r['Gross Margin %'] = r['Total Revenue'] > 0 ? (r['Gross Profit'] / r['Total Revenue']) * 100 : 0;
    r['Net Margin %'] = r['Total Revenue'] > 0 ? (r['Net Profit / Loss'] / r['Total Revenue']) * 100 : 0;
    r['MoM Revenue Growth %'] = i > 0 ? ((r['Total Revenue'] - rows[i-1]['Total Revenue']) / (rows[i-1]['Total Revenue'] || 1)) * 100 : 0;
    r['MoM Expense Change %'] = i > 0 ? ((r['Total Expenses'] - rows[i-1]['Total Expenses']) / (rows[i-1]['Total Expenses'] || 1)) * 100 : 0;
    r['Income to Expense Ratio'] = r['Total Expenses'] > 0 ? r['Total Revenue'] / r['Total Expenses'] : 0;
    r['Fixed Cost %'] = r['Total Expenses'] > 0 ? (r['Fixed Costs'] / r['Total Expenses']) * 100 : 0;
    r['Variable Cost %'] = 100 - r['Fixed Cost %'];
    r['Salary as % of Revenue'] = r['Total Revenue'] > 0 ? (r.Salaries / r['Total Revenue']) * 100 : 0;
    r['Marketing as % of Revenue'] = r['Total Revenue'] > 0 ? (r.Marketing / r['Total Revenue']) * 100 : 0;
    r['Monthly Burn (Net)'] = r['Total Expenses'] - r['Total Revenue'];
  }

  // Cumulative cash flow
  let cumulative = openingCashBalance;
  for (const r of rows) {
    cumulative += r['Net Profit / Loss'];
    r['Cumulative Cash Flow'] = cumulative;
    r['Cash Runway (months)'] = r['Total Expenses'] > 0 && r['Cumulative Cash Flow'] > 0
      ? r['Cumulative Cash Flow'] / r['Total Expenses']
      : 0;
  }

  return rows;
}

/* ─────────────────────── businessPulse (existing) ─────────────────────── */

export function businessPulse(
  transactions: CategorizedTransaction[],
  openingCashBalance: number = 0,
  closingCashBalance?: number,
  headcount?: number
): BusinessPulse {
  const monthly = monthlySummary(transactions, openingCashBalance);
  if (monthly.length === 0) return {} as BusinessPulse;

  const totalRevenue = monthly.reduce((sum, m) => sum + m['Total Revenue'], 0);
  const totalExpenses = monthly.reduce((sum, m) => sum + m['Total Expenses'], 0);

  const revenues = monthly.map(m => m['Total Revenue']);
  const meanRev = revenues.reduce((a, b) => a + b, 0) / revenues.length;
  const stdRev = Math.sqrt(revenues.reduce((sum, r) => sum + (r - meanRev) ** 2, 0) / revenues.length);
  const consistency = meanRev > 0 ? Math.max(0, Math.min(100, (1 - stdRev / meanRev) * 100)) : 0;

  const bestIdx = revenues.indexOf(Math.max(...revenues));
  const worstIdx = revenues.indexOf(Math.min(...revenues));

  const operatingTx = filterOperating(transactions);
  const expenses = operatingTx.filter(tx => tx.Amount < 0);
  const expenseByCategory: Record<string, number> = {};
  for (const tx of expenses) {
    expenseByCategory[tx.Category] = (expenseByCategory[tx.Category] || 0) + Math.abs(tx.Amount);
  }
  const topExpCat = Object.keys(expenseByCategory).reduce((a, b) =>
    expenseByCategory[a] > expenseByCategory[b] ? a : b, 'N/A');
  const topExpAmt = expenseByCategory[topExpCat] || 0;

  const revGrowth = monthly.length >= 2 && monthly[0]['Total Revenue'] > 0
    ? ((monthly[monthly.length - 1]['Total Revenue'] / monthly[0]['Total Revenue'] - 1) * 100)
    : null;

  const computedClosingCash = monthly[monthly.length - 1]['Cumulative Cash Flow'];
  const currentCash = closingCashBalance != null ? closingCashBalance : computedClosingCash;
  const closingVariance = closingCashBalance != null ? closingCashBalance - computedClosingCash : null;

  const runway = currentCash > 0 && monthly[monthly.length - 1]['Total Expenses'] > 0
    ? currentCash / monthly[monthly.length - 1]['Total Expenses']
    : null;

  const unmatchedRows = transactions.filter(tx => tx.Confidence === 0.5).length;

  return {
    period_start: monthly[0].Month,
    period_end: monthly[monthly.length - 1].Month,
    total_months: monthly.length,
    total_revenue: Math.round(totalRevenue * 100) / 100,
    total_expenses: Math.round(totalExpenses * 100) / 100,
    total_net_profit: Math.round((totalRevenue - totalExpenses) * 100) / 100,
    avg_monthly_revenue: Math.round((revenues.reduce((a, b) => a + b, 0) / revenues.length) * 100) / 100,
    avg_monthly_expenses: Math.round((monthly.reduce((sum, m) => sum + m['Total Expenses'], 0) / monthly.length) * 100) / 100,
    avg_monthly_net: Math.round((monthly.reduce((sum, m) => sum + m['Net Profit / Loss'], 0) / monthly.length) * 100) / 100,
    best_revenue_month: monthly[bestIdx].Month,
    best_revenue_amount: Math.round(monthly[bestIdx]['Total Revenue'] * 100) / 100,
    worst_revenue_month: monthly[worstIdx].Month,
    worst_revenue_amount: Math.round(monthly[worstIdx]['Total Revenue'] * 100) / 100,
    revenue_growth_pct: revGrowth ? Math.round(revGrowth * 10) / 10 : null,
    avg_gross_margin_pct: Math.round((monthly.reduce((sum, m) => sum + m['Gross Margin %'], 0) / monthly.length) * 10) / 10,
    avg_net_margin_pct: Math.round((monthly.reduce((sum, m) => sum + m['Net Margin %'], 0) / monthly.length) * 10) / 10,
    avg_income_expense_ratio: Math.round((monthly.reduce((sum, m) => sum + m['Income to Expense Ratio'], 0) / monthly.length) * 100) / 100,
    avg_monthly_burn: Math.round((monthly.reduce((sum, m) => sum + m['Monthly Burn (Net)'], 0) / monthly.length) * 100) / 100,
    cash_runway_months: runway ? Math.round(runway * 10) / 10 : null,
    current_cash_balance: currentCash != null ? Math.round(currentCash * 100) / 100 : null,
    closing_cash_balance_input: closingCashBalance != null ? Math.round(closingCashBalance * 100) / 100 : null,
    closing_cash_variance: closingVariance != null ? Math.round(closingVariance * 100) / 100 : null,
    top_expense_category: topExpCat,
    top_expense_amount: Math.round(topExpAmt * 100) / 100,
    salary_pct_of_revenue: Math.round((monthly.reduce((sum, m) => sum + m['Salary as % of Revenue'], 0) / monthly.length) * 10) / 10,
    marketing_pct_of_revenue: Math.round((monthly.reduce((sum, m) => sum + m['Marketing as % of Revenue'], 0) / monthly.length) * 10) / 10,
    revenue_per_employee: headcount ? Math.round((totalRevenue / headcount) * 100) / 100 : null,
    income_consistency_score: Math.round(consistency * 10) / 10,
    unmatched_rows: unmatchedRows,
  };
}

/* ═══════════════════════ NEW FUNCTIONS ═══════════════════════ */

/**
 * Auto-detect recurring expenses: same Description appearing in ≥3 consecutive
 * months with amount variance < 10%.
 */
export function detectRecurringExpenses(transactions: CategorizedTransaction[]): RecurringItem[] {
  const operatingTx = filterOperating(transactions).filter(tx => tx.Amount < 0);
  const grouped = groupByMonth(operatingTx);
  const months = Object.keys(grouped).sort();
  if (months.length < 3) return [];

  // Build description → monthly amounts map
  const descMonthly: Record<string, Record<string, number>> = {};
  for (const month of months) {
    for (const tx of grouped[month]) {
      const desc = tx.Description.trim();
      if (!descMonthly[desc]) descMonthly[desc] = {};
      descMonthly[desc][month] = (descMonthly[desc][month] || 0) + Math.abs(tx.Amount);
    }
  }

  const results: RecurringItem[] = [];

  for (const [desc, monthMap] of Object.entries(descMonthly)) {
    // Find longest run of consecutive months
    const presentMonths = months.filter(m => monthMap[m] != null);
    if (presentMonths.length < 3) continue;

    let bestRun: string[] = [];
    let currentRun: string[] = [presentMonths[0]];
    for (let i = 1; i < presentMonths.length; i++) {
      const prevIdx = months.indexOf(presentMonths[i - 1]);
      const currIdx = months.indexOf(presentMonths[i]);
      if (currIdx === prevIdx + 1) {
        currentRun.push(presentMonths[i]);
      } else {
        if (currentRun.length > bestRun.length) bestRun = currentRun;
        currentRun = [presentMonths[i]];
      }
    }
    if (currentRun.length > bestRun.length) bestRun = currentRun;
    if (bestRun.length < 3) continue;

    // Calculate variance across the best run
    const amounts = bestRun.map(m => monthMap[m]);
    const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    if (avg === 0) continue;
    const maxDev = Math.max(...amounts.map(a => Math.abs(a - avg)));
    const variance = maxDev / avg;
    if (variance > 0.1) continue;

    results.push({
      description: desc,
      monthlyAmount: Math.round(avg * 100) / 100,
      monthsDetected: bestRun.length,
      annualCost: Math.round(avg * 12 * 100) / 100,
    });
  }

  return results.sort((a, b) => b.monthlyAmount - a.monthlyAmount);
}

/**
 * Fixed vs Variable expense split.
 * Fixed = transactions where same Description appears in ≥3 consecutive months
 * AND amount variance < 10%.
 * Variable = everything else.
 */
export function calcFixedVsVariable(transactions: CategorizedTransaction[]): {
  fixedPct: number; variablePct: number; fixedAmount: number; variableAmount: number;
} {
  const recurring = detectRecurringExpenses(transactions);
  const recurringDescs = new Set(recurring.map(r => r.description.trim()));

  const operatingTx = filterOperating(transactions).filter(tx => tx.Amount < 0);
  const totalExpenses = operatingTx.reduce((sum, tx) => sum + Math.abs(tx.Amount), 0);
  if (totalExpenses === 0) return { fixedPct: 0, variablePct: 0, fixedAmount: 0, variableAmount: 0 };

  const fixedAmount = operatingTx
    .filter(tx => recurringDescs.has(tx.Description.trim()))
    .reduce((sum, tx) => sum + Math.abs(tx.Amount), 0);
  const variableAmount = totalExpenses - fixedAmount;

  return {
    fixedPct: Math.round((fixedAmount / totalExpenses) * 1000) / 10,
    variablePct: Math.round((variableAmount / totalExpenses) * 1000) / 10,
    fixedAmount: Math.round(fixedAmount * 100) / 100,
    variableAmount: Math.round(variableAmount * 100) / 100,
  };
}

/**
 * Income concentration risk — group credits by Description,
 * sorted by % share descending.
 */
export function calcIncomeConcentration(transactions: CategorizedTransaction[]): {
  topSource: string; topSourcePct: number; isConcentrated: boolean;
  sources: { description: string; amount: number; pct: number }[];
} {
  const operatingTx = filterOperating(transactions).filter(tx => tx.Amount > 0);
  const totalIncome = operatingTx.reduce((sum, tx) => sum + tx.Amount, 0);
  if (totalIncome === 0) {
    return { topSource: 'N/A', topSourcePct: 0, isConcentrated: false, sources: [] };
  }

  const byDesc: Record<string, number> = {};
  for (const tx of operatingTx) {
    const desc = tx.Description.trim();
    byDesc[desc] = (byDesc[desc] || 0) + tx.Amount;
  }

  const sources = Object.entries(byDesc)
    .map(([description, amount]) => ({
      description,
      amount: Math.round(amount * 100) / 100,
      pct: Math.round((amount / totalIncome) * 1000) / 10,
    }))
    .sort((a, b) => b.amount - a.amount);

  const top = sources[0];
  return {
    topSource: top?.description || 'N/A',
    topSourcePct: top?.pct || 0,
    isConcentrated: (top?.pct || 0) > 50,
    sources,
  };
}

/**
 * Count consecutive profitable months from the most recent month backward.
 */
export function calcConsecutiveProfitableMonths(monthly: MonthlyKPI[]): number {
  if (monthly.length === 0) return 0;
  let count = 0;
  for (let i = monthly.length - 1; i >= 0; i--) {
    if (monthly[i]['Net Profit / Loss'] > 0) {
      count++;
    } else {
      break;
    }
  }
  return count;
}

/**
 * Detect expense spike months: total expenses > avg monthly expenses × 1.3
 */
export function detectExpenseSpikes(monthly: MonthlyKPI[]): {
  month: string; amount: number; pctAboveAverage: number;
}[] {
  if (monthly.length === 0) return [];
  const avg = monthly.reduce((sum, m) => sum + m['Total Expenses'], 0) / monthly.length;
  if (avg === 0) return [];

  return monthly
    .filter(m => m['Total Expenses'] > avg * 1.3)
    .map(m => ({
      month: m.Month,
      amount: Math.round(m['Total Expenses'] * 100) / 100,
      pctAboveAverage: Math.round(((m['Total Expenses'] - avg) / avg) * 1000) / 10,
    }));
}

/**
 * Income timing by week of month, averaged over last 3 months.
 * Week 1 = days 1-7, Week 2 = 8-14, Week 3 = 15-21, Week 4 = 22+.
 */
export function calcIncomeTimingPattern(transactions: CategorizedTransaction[]): {
  week1Pct: number; week2Pct: number; week3Pct: number; week4Pct: number;
} {
  const operatingTx = filterOperating(transactions).filter(tx => tx.Amount > 0);
  const grouped = groupByMonth(operatingTx);
  const months = Object.keys(grouped).sort();
  const last3 = months.slice(-3);
  if (last3.length === 0) return { week1Pct: 25, week2Pct: 25, week3Pct: 25, week4Pct: 25 };

  const weekTotals = [0, 0, 0, 0]; // W1-W4
  let total = 0;

  for (const month of last3) {
    for (const tx of grouped[month]) {
      if (tx.Amount <= 0) continue;
      const day = getDayOfMonth(tx.Date);
      if (day == null) continue;
      const weekIdx = day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : 3;
      weekTotals[weekIdx] += tx.Amount;
      total += tx.Amount;
    }
  }

  if (total === 0) return { week1Pct: 25, week2Pct: 25, week3Pct: 25, week4Pct: 25 };

  return {
    week1Pct: Math.round((weekTotals[0] / total) * 1000) / 10,
    week2Pct: Math.round((weekTotals[1] / total) * 1000) / 10,
    week3Pct: Math.round((weekTotals[2] / total) * 1000) / 10,
    week4Pct: Math.round((weekTotals[3] / total) * 1000) / 10,
  };
}

/**
 * Cash gap: avg day of month when expenses go out vs avg day when income arrives.
 */
export function calcCashGap(transactions: CategorizedTransaction[]): {
  avgExpenseDay: number; avgIncomeDay: number; gapDays: number; hasGap: boolean;
} {
  const operatingTx = filterOperating(transactions);
  let expDaySum = 0, expCount = 0;
  let incDaySum = 0, incCount = 0;

  for (const tx of operatingTx) {
    const day = getDayOfMonth(tx.Date);
    if (day == null) continue;
    if (tx.Amount < 0) {
      expDaySum += day;
      expCount++;
    } else if (tx.Amount > 0) {
      incDaySum += day;
      incCount++;
    }
  }

  const avgExpenseDay = expCount > 0 ? Math.round(expDaySum / expCount) : 15;
  const avgIncomeDay = incCount > 0 ? Math.round(incDaySum / incCount) : 15;
  const gapDays = avgExpenseDay < avgIncomeDay ? avgIncomeDay - avgExpenseDay : 0;

  return { avgExpenseDay, avgIncomeDay, gapDays, hasGap: gapDays > 7 };
}

/**
 * Default Alive / Dead status (Paul Graham framework).
 * If current income growth rate projected forward reaches break-even before cash = 0
 * → "default-alive", else → "default-dead".
 */
export function calcDefaultStatus(
  monthly: MonthlyKPI[], currentCash: number, avgNetBurn: number
): 'default-alive' | 'default-dead' {
  if (avgNetBurn <= 0) return 'default-alive'; // cash flow positive already

  if (monthly.length < 2) return currentCash > 0 ? 'default-alive' : 'default-dead';

  // Compute average MoM income growth rate over last 3 months
  const recentMonths = monthly.slice(-4);
  let growthSum = 0, growthCount = 0;
  for (let i = 1; i < recentMonths.length; i++) {
    const prev = recentMonths[i - 1]['Total Revenue'];
    const curr = recentMonths[i]['Total Revenue'];
    if (prev > 0) {
      growthSum += (curr - prev) / prev;
      growthCount++;
    }
  }
  const avgGrowthRate = growthCount > 0 ? growthSum / growthCount : 0;

  const lastMonth = monthly[monthly.length - 1];
  let projIncome = lastMonth['Total Revenue'];
  const projExpenses = lastMonth['Total Expenses'];
  let cash = currentCash;

  // Project forward up to 36 months
  for (let m = 0; m < 36; m++) {
    projIncome *= (1 + avgGrowthRate);
    const netBurn = projExpenses - projIncome;
    if (netBurn <= 0) return 'default-alive'; // break-even reached
    cash -= netBurn;
    if (cash <= 0) return 'default-dead'; // ran out of cash
  }

  return cash > 0 ? 'default-alive' : 'default-dead';
}

/**
 * 6-month cash projection with 3 scenarios (base, optimistic, pessimistic).
 */
export function calcProjectedCash(
  currentCash: number,
  avgIncome: number,
  avgExpenses: number,
  avgMoMIncomeGrowth: number,
  avgMoMExpenseGrowth: number
): {
  base: { month: string; cash: number }[];
  optimistic: { month: string; cash: number }[];
  pessimistic: { month: string; cash: number }[];
} {
  const now = new Date();
  const buildScenario = (incomeMultiplier: number) => {
    const points: { month: string; cash: number }[] = [];
    let cash = currentCash;
    let income = avgIncome;
    let expenses = avgExpenses;

    for (let i = 1; i <= 6; i++) {
      const futureDate = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const label = `${futureDate.getFullYear()}-${String(futureDate.getMonth() + 1).padStart(2, '0')}`;
      income *= (1 + avgMoMIncomeGrowth / 100) * incomeMultiplier;
      expenses *= (1 + avgMoMExpenseGrowth / 100);
      cash += income - expenses;
      points.push({ month: label, cash: Math.round(cash * 100) / 100 });
    }
    return points;
  };

  return {
    base: buildScenario(1),
    optimistic: buildScenario(1.2),
    pessimistic: buildScenario(0.8),
  };
}