import React, { useMemo, useState } from 'react';
import type { CategorizedTransaction } from '../lib/categorizer';
import { monthlySummary, businessPulse } from '../lib/kpi';
import type { BusinessPulse } from '../lib/kpi';

interface DashboardPageProps {
  transactions: CategorizedTransaction[];
  onBack: () => void;
}

const DashboardPage: React.FC<DashboardPageProps> = ({ transactions, onBack }) => {
  const [openingCash, setOpeningCash] = useState(0);
  const [closingCash, setClosingCash] = useState<number | undefined>();
  const [headcount, setHeadcount] = useState<number | undefined>();
  const [activeTab, setActiveTab] = useState<'Overview' | 'Details'>('Overview');

  const monthlyKPIs = useMemo(() => monthlySummary(transactions, openingCash), [transactions, openingCash]);
  const pulse: BusinessPulse = businessPulse(transactions, openingCash, closingCash, headcount);

  const formatCurrency = (amount?: number | null) => {
    if (amount == null || isNaN(amount)) return '₹0.00';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
    }).format(amount);
  };

  const formatPercent = (value?: number | null) => {
    if (value == null || isNaN(value)) return '0.0%';
    return `${value.toFixed(1)}%`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 to-green-50 p-4">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-lg shadow-xl p-6 mb-6">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-bold text-gray-800">Financial Dashboard</h1>
            <button
              onClick={onBack}
              className="bg-gray-500 text-white px-4 py-2 rounded-md hover:bg-gray-600"
            >
              Back to Results
            </button>
          </div>

          {/* Settings */}
          <div className="bg-gray-50 p-4 rounded-lg mb-6">
            <h2 className="text-lg font-semibold mb-4">Dashboard Settings</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Opening Cash Balance
                </label>
                <input
                  type="number"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(Number(e.target.value))}
                  className="border border-gray-300 rounded-md px-3 py-2 w-full"
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Closing Cash Balance
                </label>
                <input
                  type="number"
                  value={closingCash || ''}
                  onChange={(e) => setClosingCash(e.target.value ? Number(e.target.value) : undefined)}
                  className="border border-gray-300 rounded-md px-3 py-2 w-full"
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Team Headcount
                </label>
                <input
                  type="number"
                  value={headcount || ''}
                  onChange={(e) => setHeadcount(e.target.value ? Number(e.target.value) : undefined)}
                  className="border border-gray-300 rounded-md px-3 py-2 w-full"
                  placeholder="Optional"
                />
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex border-b border-gray-200 mb-6">
            <button
              onClick={() => setActiveTab('Overview')}
              className={`py-2 px-4 font-medium ${activeTab === 'Overview' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('Details')}
              className={`py-2 px-4 font-medium ${activeTab === 'Details' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Details
            </button>
          </div>

          {activeTab === 'Overview' && (
            <>
              {/* Business Pulse */}
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-4">Business Pulse</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-blue-50 p-4 rounded-lg">
                    <div className="text-2xl font-bold text-blue-600">{formatCurrency(pulse.total_revenue)}</div>
                    <div className="text-sm text-blue-800">Total Revenue</div>
                  </div>
                  <div className="bg-red-50 p-4 rounded-lg">
                    <div className="text-2xl font-bold text-red-600">{formatCurrency(pulse.total_expenses)}</div>
                    <div className="text-sm text-red-800">Total Expenses</div>
                  </div>
                  <div className="bg-green-50 p-4 rounded-lg">
                    <div className="text-2xl font-bold text-green-600">{formatCurrency(pulse.total_net_profit)}</div>
                    <div className="text-sm text-green-800">Net Profit</div>
                  </div>
                  <div className="bg-purple-50 p-4 rounded-lg">
                    <div className="text-2xl font-bold text-purple-600">{pulse.cash_runway_months ? `${pulse.cash_runway_months} months` : 'N/A'}</div>
                    <div className="text-sm text-purple-800">Cash Runway</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                  <div className="bg-teal-50 p-4 rounded-lg">
                    <div className="text-2xl font-bold text-teal-600">{formatPercent(pulse.avg_gross_margin_pct)}</div>
                    <div className="text-sm text-teal-800">Avg Gross Margin</div>
                  </div>
                  <div className="bg-teal-50 p-4 rounded-lg">
                    <div className="text-2xl font-bold text-teal-600">{formatPercent(pulse.avg_net_margin_pct)}</div>
                    <div className="text-sm text-teal-800">Avg Net Margin</div>
                  </div>
                  <div className="bg-orange-50 p-4 rounded-lg">
                    <div className="text-2xl font-bold text-orange-600">{formatCurrency(pulse.avg_monthly_burn)}</div>
                    <div className="text-sm text-orange-800">Avg Monthly Burn</div>
                  </div>
                  <div className="bg-indigo-50 p-4 rounded-lg">
                    <div className="text-2xl font-bold text-indigo-600">{pulse.income_consistency_score}%</div>
                    <div className="text-sm text-indigo-800">Income Consistency</div>
                  </div>
                </div>
              </div>

              {/* Additional Insights */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="text-lg font-semibold mb-3">Top Expense Category</h3>
                  <div className="text-2xl font-bold text-red-600">{pulse.top_expense_category}</div>
                  <div className="text-sm text-gray-600">{formatCurrency(pulse.top_expense_amount)}</div>
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="text-lg font-semibold mb-3">Revenue per Employee</h3>
                  <div className="text-2xl font-bold text-green-600">
                    {pulse.revenue_per_employee ? formatCurrency(pulse.revenue_per_employee) : 'N/A'}
                  </div>
                  <div className="text-sm text-gray-600">Monthly average</div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'Details' && (
            <>
              {/* Monthly Summary */}
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-4">Monthly Summary</h2>
                <div className="overflow-x-auto">
                  <table className="min-w-full table-auto">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Month</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Revenue</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Expenses</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Gross Profit</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Net Profit</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Gross Margin</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Cash Flow</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {monthlyKPIs.map((month, index) => (
                        <tr key={index} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-sm font-medium text-gray-900">{month.Month}</td>
                          <td className="px-4 py-2 text-sm text-green-600">{formatCurrency(month['Total Revenue'])}</td>
                          <td className="px-4 py-2 text-sm text-red-600">{formatCurrency(month['Total Expenses'])}</td>
                          <td className="px-4 py-2 text-sm text-gray-900">{formatCurrency(month['Gross Profit'])}</td>
                          <td className="px-4 py-2 text-sm text-gray-900">
                            <span className={month['Net Profit / Loss'] >= 0 ? 'text-green-600' : 'text-red-600'}>
                              {formatCurrency(month['Net Profit / Loss'])}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-900">{formatPercent(month['Gross Margin %'])}</td>
                          <td className="px-4 py-2 text-sm text-gray-900">{formatCurrency(month['Cumulative Cash Flow'])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;