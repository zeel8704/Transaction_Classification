"""
kpi.py — Financial KPI computation from categorized transactions.

Computes 20+ KPIs across 5 sections:
  1. Business Pulse (health indicators)
  2. Income Analysis (revenue deep dive)
  3. Expense Analysis (cost breakdown)
  4. Profitability (margins & break-even)
  5. Cash Flow Management (liquidity)
"""

import logging
import pandas as pd
import numpy as np
from typing import Optional

logger = logging.getLogger(__name__)


class KPIComputer:
    """
    Computes startup financial KPIs from a categorized transaction DataFrame.

    Usage:
        kpi = KPIComputer(df, opening_cash_balance=50000)
        monthly = kpi.monthly_summary()
        pulse   = kpi.business_pulse()
        expense = kpi.expense_breakdown()
    """

    def __init__(
        self,
        df: pd.DataFrame,
        opening_cash_balance: float = 0.0,
        headcount: Optional[int] = None,
    ):
        """
        Args:
            df: Categorized DataFrame from CategorizationEngine.categorize()
            opening_cash_balance: Cash in bank at the start of the statement period.
                                  Set this for accurate Runway and Cash Balance KPIs.
            headcount: Employee count for Revenue/Employee KPI.
        """
        self.raw_df             = df.copy()
        self.opening_cash       = opening_cash_balance
        self.headcount          = headcount
        self._operating_df      = self._filter_operating(df)
        # Filter out NaN/invalid months and sort
        valid_months = df["Month"].dropna().unique()
        self._months            = sorted([m for m in valid_months if str(m) != 'NaT' and str(m) != 'nan'])

    # ── Setup ────────────────────────────────────────────────────────────────

    def _filter_operating(self, df: pd.DataFrame) -> pd.DataFrame:
        return df[df["Exclude from P&L"] == "NO"].copy()

    # ── Core monthly aggregates ───────────────────────────────────────────────

    def _monthly_agg(self) -> pd.DataFrame:
        """Build the base monthly aggregation table."""
        df = self._operating_df
        rows = []

        for m in self._months:
            md = df[df["Month"] == m]
            inflows  = md[md["Amount"] > 0]
            outflows = md[md["Amount"] < 0]

            rev      = inflows["Amount"].sum()
            exp      = outflows["Amount"].abs().sum()
            cogs     = md[md["Category"] == "Cost of Goods Sold (COGS)"]["Amount"].abs().sum()
            sal      = md[md["Category"] == "Salaries & Payroll"]["Amount"].abs().sum()
            mktg     = md[md["Category"] == "Marketing & Advertising"]["Amount"].abs().sum()
            saas     = md[md["Category"] == "Software & SaaS Subscriptions"]["Amount"].abs().sum()
            rent     = md[md["Category"] == "Rent & Office Space"]["Amount"].abs().sum()
            fixed    = md[md["Sub-category"] == "Fixed Cost"]["Amount"].abs().sum()
            variable = exp - fixed
            gross    = rev - cogs
            net      = rev - exp

            rows.append({
                "Month":         str(m),
                "Total Revenue": rev,
                "Total Expenses": exp,
                "COGS":          cogs,
                "Salaries":      sal,
                "Marketing":     mktg,
                "SaaS":          saas,
                "Rent":          rent,
                "Fixed Costs":   fixed,
                "Variable Costs": variable,
                "Gross Profit":  gross,
                "Net Profit / Loss": net,
            })

        base = pd.DataFrame(rows)
        if base.empty:
            return base

        # Derived KPIs
        base["Gross Margin %"] = base.apply(
            lambda r: (r["Gross Profit"] / r["Total Revenue"] * 100) if r["Total Revenue"] else 0, axis=1
        )
        base["Net Margin %"] = base.apply(
            lambda r: (r["Net Profit / Loss"] / r["Total Revenue"] * 100) if r["Total Revenue"] else 0, axis=1
        )
        base["MoM Revenue Growth %"] = base["Total Revenue"].pct_change() * 100
        base["MoM Expense Change %"]  = base["Total Expenses"].pct_change() * 100
        base["Income to Expense Ratio"] = base.apply(
            lambda r: (r["Total Revenue"] / r["Total Expenses"]) if r["Total Expenses"] else 0, axis=1
        )
        base["Fixed Cost %"]    = base.apply(
            lambda r: (r["Fixed Costs"] / r["Total Expenses"] * 100) if r["Total Expenses"] else 0, axis=1
        )
        base["Variable Cost %"] = 100 - base["Fixed Cost %"]
        base["Salary as % of Revenue"] = base.apply(
            lambda r: (r["Salaries"] / r["Total Revenue"] * 100) if r["Total Revenue"] else 0, axis=1
        )
        base["Marketing as % of Revenue"] = base.apply(
            lambda r: (r["Marketing"] / r["Total Revenue"] * 100) if r["Total Revenue"] else 0, axis=1
        )

        # Cumulative cash balance
        base["Cumulative Cash Flow"] = base["Net Profit / Loss"].cumsum() + self.opening_cash
        base["Monthly Burn (Net)"]   = base["Total Expenses"] - base["Total Revenue"]
        base["Cash Runway (months)"]  = base.apply(
            lambda r: (r["Cumulative Cash Flow"] / r["Total Expenses"])
            if r["Total Expenses"] > 0 and r["Cumulative Cash Flow"] > 0 else 0, axis=1
        )

        return base

    # ── Public KPI methods ───────────────────────────────────────────────────

    def monthly_summary(self) -> pd.DataFrame:
        """
        Returns full monthly KPI DataFrame.
        Columns: Month, Total Revenue, Total Expenses, COGS, Salaries, Marketing,
                 SaaS, Rent, Fixed Costs, Variable Costs, Gross Profit,
                 Net Profit / Loss, Gross Margin %, Net Margin %,
                 MoM Revenue Growth %, MoM Expense Change %,
                 Income to Expense Ratio, Fixed Cost %, Variable Cost %,
                 Salary as % of Revenue, Marketing as % of Revenue,
                 Cumulative Cash Flow, Monthly Burn (Net), Cash Runway (months)
        """
        return self._monthly_agg()

    def expense_breakdown(self) -> pd.DataFrame:
        """
        Returns expense categories × months pivot table.
        Rows = expense categories, Columns = months + Total + % of Total.
        """
        exp_df = self._operating_df[self._operating_df["Amount"] < 0].copy()
        exp_df["Amount"] = exp_df["Amount"].abs()

        if exp_df.empty:
            return pd.DataFrame()

        pivot = (
            exp_df.groupby(["Category", "Month"])["Amount"]
            .sum()
            .unstack(fill_value=0)
        )
        pivot.columns = [str(c) for c in pivot.columns]
        pivot["Total"] = pivot.sum(axis=1)
        grand = pivot["Total"].sum()
        pivot["% of Total"] = (pivot["Total"] / grand * 100).round(1) if grand else 0
        return pivot.sort_values("Total", ascending=False)

    def income_breakdown(self) -> pd.DataFrame:
        """Returns income categories × months pivot table."""
        inc_df = self._operating_df[self._operating_df["Amount"] > 0].copy()
        if inc_df.empty:
            return pd.DataFrame()

        pivot = (
            inc_df.groupby(["Category", "Month"])["Amount"]
            .sum()
            .unstack(fill_value=0)
        )
        pivot.columns = [str(c) for c in pivot.columns]
        pivot["Total"] = pivot.sum(axis=1)
        grand = pivot["Total"].sum()
        pivot["% of Total"] = (pivot["Total"] / grand * 100).round(1) if grand else 0
        return pivot.sort_values("Total", ascending=False)

    def business_pulse(self) -> dict:
        """
        Returns a dict of scalar headline KPIs for the full period.

        Keys:
            period_start, period_end, total_months,
            total_revenue, total_expenses, total_net_profit,
            avg_monthly_revenue, avg_monthly_expenses, avg_monthly_net,
            best_revenue_month, best_revenue_amount,
            worst_revenue_month, worst_revenue_amount,
            revenue_growth_pct (first→last month),
            avg_gross_margin_pct, avg_net_margin_pct,
            avg_income_expense_ratio,
            avg_monthly_burn, cash_runway_months (if opening_cash set),
            top_expense_category, top_expense_amount,
            salary_pct_of_revenue, marketing_pct_of_revenue,
            revenue_per_employee (if headcount set),
            income_consistency_score (0–100),
            unmatched_rows
        """
        m = self._monthly_agg()
        if m.empty:
            return {}

        df = self._operating_df

        # Income consistency score: 1 - (std / mean) * 100, clamped 0-100
        rev_series = m["Total Revenue"]
        consistency = 0.0
        if rev_series.mean() > 0:
            consistency = max(0.0, min(100.0, (1 - rev_series.std() / rev_series.mean()) * 100))

        best_idx  = m["Total Revenue"].idxmax()
        worst_idx = m["Total Revenue"].idxmin()

        total_revenue  = m["Total Revenue"].sum()
        total_expenses = m["Total Expenses"].sum()

        top_exp_cat = (
            df[df["Amount"] < 0]
            .groupby("Category")["Amount"]
            .sum()
            .abs()
            .idxmax()
        ) if not df[df["Amount"] < 0].empty else "N/A"

        top_exp_amt = (
            df[df["Amount"] < 0]
            .groupby("Category")["Amount"]
            .sum()
            .abs()
            .max()
        ) if not df[df["Amount"] < 0].empty else 0

        # Revenue growth first month → last month
        rev_growth = None
        if len(m) >= 2 and m.iloc[0]["Total Revenue"] > 0:
            rev_growth = (m.iloc[-1]["Total Revenue"] / m.iloc[0]["Total Revenue"] - 1) * 100

        # Cash runway using last month's expenses as burn rate
        current_cash = m.iloc[-1]["Cumulative Cash Flow"] if self.opening_cash > 0 else None
        runway = None
        if current_cash is not None and m.iloc[-1]["Total Expenses"] > 0:
            runway = current_cash / m.iloc[-1]["Total Expenses"]

        result = {
            "period_start":              str(m.iloc[0]["Month"]),
            "period_end":                str(m.iloc[-1]["Month"]),
            "total_months":              len(m),
            "total_revenue":             round(total_revenue, 2),
            "total_expenses":            round(total_expenses, 2),
            "total_net_profit":          round(total_revenue - total_expenses, 2),
            "avg_monthly_revenue":       round(m["Total Revenue"].mean(), 2),
            "avg_monthly_expenses":      round(m["Total Expenses"].mean(), 2),
            "avg_monthly_net":           round(m["Net Profit / Loss"].mean(), 2),
            "best_revenue_month":        m.loc[best_idx, "Month"],
            "best_revenue_amount":       round(m.loc[best_idx, "Total Revenue"], 2),
            "worst_revenue_month":       m.loc[worst_idx, "Month"],
            "worst_revenue_amount":      round(m.loc[worst_idx, "Total Revenue"], 2),
            "revenue_growth_pct":        round(rev_growth, 1) if rev_growth is not None else None,
            "avg_gross_margin_pct":      round(m["Gross Margin %"].mean(), 1),
            "avg_net_margin_pct":        round(m["Net Margin %"].mean(), 1),
            "avg_income_expense_ratio":  round(m["Income to Expense Ratio"].mean(), 2),
            "avg_monthly_burn":          round(m["Monthly Burn (Net)"].mean(), 2),
            "cash_runway_months":        round(runway, 1) if runway is not None else None,
            "top_expense_category":      top_exp_cat,
            "top_expense_amount":        round(top_exp_amt, 2),
            "salary_pct_of_revenue":     round(m["Salary as % of Revenue"].mean(), 1),
            "marketing_pct_of_revenue":  round(m["Marketing as % of Revenue"].mean(), 1),
            "revenue_per_employee":      round(total_revenue / self.headcount, 2) if self.headcount else None,
            "income_consistency_score":  round(consistency, 1),
            "unmatched_rows":            int((self.raw_df["Confidence"] == 0.5).sum()),
        }
        return result

    def break_even_analysis(self) -> pd.DataFrame:
        """
        Returns monthly break-even point analysis.
        Break-even = Fixed Costs / (1 - Variable Costs / Revenue)
        """
        m = self._monthly_agg()
        if m.empty:
            return pd.DataFrame()

        rows = []
        for _, r in m.iterrows():
            if r["Total Revenue"] > 0 and r["Variable Costs"] < r["Total Revenue"]:
                contribution_margin_ratio = 1 - (r["Variable Costs"] / r["Total Revenue"])
                bep = r["Fixed Costs"] / contribution_margin_ratio if contribution_margin_ratio > 0 else None
            else:
                bep = None

            rows.append({
                "Month":                     r["Month"],
                "Fixed Costs":               r["Fixed Costs"],
                "Variable Costs":            r["Variable Costs"],
                "Contribution Margin Ratio": round(1 - r["Variable Costs"] / r["Total Revenue"], 3)
                                             if r["Total Revenue"] > 0 else None,
                "Break-even Revenue":        round(bep, 2) if bep is not None else None,
                "Actual Revenue":            r["Total Revenue"],
                "Above Break-even?":         "Yes" if bep is not None and r["Total Revenue"] >= bep else "No",
            })
        return pd.DataFrame(rows)
