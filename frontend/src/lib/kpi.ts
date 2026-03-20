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

function getMonth(dateStr?: string): string | null {
  if (!dateStr || dateStr === 'NaN' || dateStr === '') return null;

  // Custom parsing for DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = dateStr.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    const y = parseInt(dmyMatch[3], 10);
    // Basic validation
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
      'Gross Margin %': 0, // Will be calculated after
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
    r['MoM Revenue Growth %'] = i > 0 ? ((r['Total Revenue'] - rows[i-1]['Total Revenue']) / rows[i-1]['Total Revenue']) * 100 : 0;
    r['MoM Expense Change %'] = i > 0 ? ((r['Total Expenses'] - rows[i-1]['Total Expenses']) / rows[i-1]['Total Expenses']) * 100 : 0;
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

// Additional functions can be added for expenseBreakdown, incomeBreakdown, breakEvenAnalysis if needed