"""
excel_writer.py — Builds the output Excel workbook from categorized data and KPIs.

Produces a 5-sheet workbook:
  1. Transaction Log      — all rows with color-coded categories
  2. Business Pulse       — headline KPIs + period summary table
  3. Monthly KPI Summary  — full KPI grid across all months
  4. Expense Breakdown    — category × month pivot
  5. Income Breakdown     — revenue category × month pivot
"""

import logging
from pathlib import Path
import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

logger = logging.getLogger(__name__)


# ── Style helpers (module-level, shared across all sheets) ───────────────────

def _font(bold=False, color="000000", size=10, italic=False):
    return Font(name="Arial", bold=bold, color=color, size=size, italic=italic)

def _fill(hex_color: str) -> PatternFill:
    return PatternFill("solid", fgColor=hex_color.lstrip("#"))

def _align(h="left", wrap=False) -> Alignment:
    return Alignment(horizontal=h, vertical="center", wrap_text=wrap)

def _border_thin() -> Border:
    s = Side(border_style="thin", color="D0D0D0")
    return Border(left=s, right=s, top=s, bottom=s)

def _cell(ws, row, col, value=None, bold=False, color="000000", size=10,
          align="left", fill_hex=None, number_format=None, italic=False, wrap=False):
    c = ws.cell(row=row, column=col, value=value)
    c.font      = _font(bold=bold, color=color, size=size, italic=italic)
    c.alignment = _align(h=align, wrap=wrap)
    c.border    = _border_thin()
    if fill_hex:
        c.fill = _fill(fill_hex)
    if number_format:
        c.number_format = number_format
    return c

def _header_row(ws, row_num: int, labels: list, bg="1C3557", fg="FFFFFF",
                height=22, bold=True, size=10):
    ws.row_dimensions[row_num].height = height
    for col, label in enumerate(labels, 1):
        c = ws.cell(row=row_num, column=col, value=label)
        c.font      = _font(bold=bold, color=fg, size=size)
        c.fill      = _fill(bg)
        c.alignment = _align(h="center")
        c.border    = _border_thin()

def _section_header(ws, row_num: int, label: str, n_cols: int,
                    bg="2E5FA3", fg="FFFFFF", height=20):
    ws.row_dimensions[row_num].height = height
    for col in range(1, n_cols + 1):
        c = ws.cell(row=row_num, column=col, value=label if col == 1 else "")
        c.font      = _font(bold=True, color=fg, size=10)
        c.fill      = _fill(bg)
        c.alignment = _align(h="left")
        c.border    = _border_thin()

STRIPE_ODD  = "F7F9FC"
STRIPE_EVEN = "FFFFFF"

def _stripe(row_num: int) -> str:
    return STRIPE_ODD if row_num % 2 == 0 else STRIPE_EVEN


# ── ExcelWriter ──────────────────────────────────────────────────────────────

class ExcelWriter:
    """
    Builds the full Excel workbook from categorized transactions and KPI data.

    Usage:
        writer = ExcelWriter()
        writer.write(
            categorized_df=df,
            monthly_kpi_df=kpi.monthly_summary(),
            expense_pivot=kpi.expense_breakdown(),
            income_pivot=kpi.income_breakdown(),
            pulse=kpi.business_pulse(),
            output_path="output/report.xlsx",
        )
    """

    TITLE_ROW_FILL = "1C3557"
    TITLE_ROW_FG   = "FFFFFF"

    def write(
        self,
        categorized_df: pd.DataFrame,
        monthly_kpi_df: pd.DataFrame,
        expense_pivot: pd.DataFrame,
        income_pivot: pd.DataFrame,
        pulse: dict,
        output_path: str | Path,
    ):
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)

        wb = Workbook()
        ws_log     = wb.active
        ws_log.title = "Transaction Log"
        ws_pulse   = wb.create_sheet("Business Pulse")
        ws_kpi     = wb.create_sheet("Monthly KPI Summary")
        ws_exp     = wb.create_sheet("Expense Breakdown")
        ws_inc     = wb.create_sheet("Income Breakdown")

        self._write_transaction_log(ws_log, categorized_df)
        self._write_business_pulse(ws_pulse, pulse, monthly_kpi_df)
        self._write_monthly_kpi(ws_kpi, monthly_kpi_df)
        self._write_expense_breakdown(ws_exp, expense_pivot)
        self._write_income_breakdown(ws_inc, income_pivot)

        wb.save(output_path)
        logger.info(f"Workbook saved → {output_path}")
        print(f"\n✓ Report saved: {output_path.resolve()}")

    # ── Sheet 1: Transaction Log ─────────────────────────────────────────────

    def _write_transaction_log(self, ws, df: pd.DataFrame):
        ws.freeze_panes = "A3"

        # Title
        n_cols = 9
        ws.merge_cells(f"A1:{get_column_letter(n_cols)}1")
        c = ws.cell(1, 1, "Transaction Log — Categorized Bank Statement")
        c.font = _font(bold=True, size=13, color=self.TITLE_ROW_FG)
        c.fill = _fill(self.TITLE_ROW_FILL)
        c.alignment = _align(h="center")
        ws.row_dimensions[1].height = 28

        cols = ["Date", "Description", "Amount", "Flow Type", "Category",
                "Sub-category", "KPI Section", "Exclude from P&L", "Confidence"]
        _header_row(ws, 2, cols)

        col_widths = [13, 44, 14, 12, 34, 30, 24, 18, 12]
        for i, w in enumerate(col_widths, 1):
            ws.column_dimensions[get_column_letter(i)].width = w

        for idx, row in df.iterrows():
            r = idx + 3
            stripe = _stripe(r)
            cat_color = str(row.get("Category Color", "888780"))
            ws.row_dimensions[r].height = 16

            # Date
            c = ws.cell(r, 1, row["Date"].date() if hasattr(row["Date"], "date") else row["Date"])
            c.number_format = "DD-MMM-YYYY"
            c.font = _font(size=10); c.alignment = _align(h="center")
            c.border = _border_thin(); c.fill = _fill(stripe)

            # Description
            c = ws.cell(r, 2, row["Description"])
            c.font = _font(size=10); c.alignment = _align(h="left")
            c.border = _border_thin(); c.fill = _fill(stripe)

            # Amount
            c = ws.cell(r, 3, row["Amount"])
            c.number_format = "#,##0.00"
            c.font = _font(size=10, color="1D9E75" if row["Amount"] >= 0 else "E24B4A")
            c.alignment = _align(h="right"); c.border = _border_thin(); c.fill = _fill(stripe)

            # Flow Type
            flow_color = "1D9E75" if row["Flow Type"] == "Inflow" else "E24B4A"
            c = ws.cell(r, 4, row["Flow Type"])
            c.font = _font(size=9, bold=True, color="FFFFFF")
            c.fill = _fill(flow_color); c.alignment = _align(h="center"); c.border = _border_thin()

            # Category (color-coded)
            c = ws.cell(r, 5, row["Category"])
            c.font = _font(size=9, bold=True, color="FFFFFF")
            c.fill = _fill(cat_color); c.alignment = _align(h="left"); c.border = _border_thin()

            # Sub-category, KPI Section, Exclude
            for col_i, key in [(6, "Sub-category"), (7, "KPI Section"), (8, "Exclude from P&L")]:
                c = ws.cell(r, col_i, row.get(key, ""))
                c.font = _font(size=9); c.alignment = _align(h="left")
                c.border = _border_thin(); c.fill = _fill(stripe)

            # Confidence
            conf = row.get("Confidence", 0.5)
            c = ws.cell(r, 9, conf)
            c.number_format = "0%"
            c.font = _font(size=9, color="1D9E75" if conf >= 0.9 else ("BA7517" if conf >= 0.7 else "E24B4A"))
            c.alignment = _align(h="center"); c.border = _border_thin(); c.fill = _fill(stripe)

        # Auto-filter
        ws.auto_filter.ref = f"A2:{get_column_letter(n_cols)}{len(df) + 2}"

    # ── Sheet 2: Business Pulse ──────────────────────────────────────────────

    def _write_business_pulse(self, ws, pulse: dict, monthly_df: pd.DataFrame):
        ws.column_dimensions["A"].width = 38
        ws.column_dimensions["B"].width = 28
        ws.column_dimensions["C"].width = 36

        ws.merge_cells("A1:C1")
        c = ws.cell(1, 1, "Business Pulse — Key Financial Health Indicators")
        c.font = _font(bold=True, size=13, color=self.TITLE_ROW_FG)
        c.fill = _fill(self.TITLE_ROW_FILL); c.alignment = _align(h="center")
        ws.row_dimensions[1].height = 28

        _header_row(ws, 2, ["Metric", "Value", "Notes / Benchmark"], bg="1C3557")

        pulse_rows = [
            ("── PERIOD OVERVIEW ──", None, None, "1C4B7A"),
            ("Period",               f"{pulse.get('period_start')} → {pulse.get('period_end')}", "Statement coverage", None),
            ("Total Months",         str(pulse.get("total_months", "")), "", None),
            ("── REVENUE ──",        None, None, "1C4B7A"),
            ("Total Revenue",        f"${pulse.get('total_revenue', 0):,.0f}", "All operating inflows", None),
            ("Avg Monthly Revenue",  f"${pulse.get('avg_monthly_revenue', 0):,.0f}", "Compare to current month", None),
            ("Best Revenue Month",   f"{pulse.get('best_revenue_month')} (${pulse.get('best_revenue_amount', 0):,.0f})", "Peak performance", None),
            ("Revenue Growth",       f"{pulse.get('revenue_growth_pct', 0):.1f}%" if pulse.get('revenue_growth_pct') is not None else "—", "First → last month; >0% = growth", None),
            ("Income Consistency Score", f"{pulse.get('income_consistency_score', 0):.0f}/100", ">70 = consistent & predictable", None),
            ("── EXPENSES ──",       None, None, "1C4B7A"),
            ("Total Expenses",       f"${pulse.get('total_expenses', 0):,.0f}", "All operating outflows", None),
            ("Avg Monthly Expenses", f"${pulse.get('avg_monthly_expenses', 0):,.0f}", "Compare to budget", None),
            ("Top Expense Category", f"{pulse.get('top_expense_category')} (${pulse.get('top_expense_amount', 0):,.0f})", "Review quarterly", None),
            ("Salary % of Revenue",  f"{pulse.get('salary_pct_of_revenue', 0):.1f}%", "Benchmark: <40% healthy", None),
            ("Marketing % of Revenue", f"{pulse.get('marketing_pct_of_revenue', 0):.1f}%", "Monitor vs growth rate", None),
            ("── PROFITABILITY ──",  None, None, "1C4B7A"),
            ("Total Net Profit",     f"${pulse.get('total_net_profit', 0):,.0f}", "Positive = profitable period", None),
            ("Avg Monthly Net",      f"${pulse.get('avg_monthly_net', 0):,.0f}", "Positive = cash-generative", None),
            ("Avg Gross Margin",     f"{pulse.get('avg_gross_margin_pct', 0):.1f}%", ">40% = healthy SaaS/product", None),
            ("Avg Net Margin",       f"{pulse.get('avg_net_margin_pct', 0):.1f}%", "Positive = profitable", None),
            ("Avg Income/Expense Ratio", f"{pulse.get('avg_income_expense_ratio', 0):.2f}x", ">1.2x = healthy buffer", None),
            ("── CASH FLOW ──",      None, None, "1C4B7A"),
            ("Avg Monthly Burn",     f"${pulse.get('avg_monthly_burn', 0):,.0f}", "Net burn per month", None),
            ("Cash Runway",          f"{pulse.get('cash_runway_months', '—')} months" if pulse.get('cash_runway_months') else "Set opening balance in run.py", ">6 months = safe", None),
            ("── DATA QUALITY ──",   None, None, "1C4B7A"),
            ("Unmatched Transactions", str(pulse.get("unmatched_rows", 0)), "Rows that hit fallback rule; add custom rules for these", None),
        ]

        for r_offset, (metric, value, note, sec_bg) in enumerate(pulse_rows, 3):
            ws.row_dimensions[r_offset].height = 21
            stripe = _stripe(r_offset)
            if sec_bg:
                for col in range(1, 4):
                    c = ws.cell(r_offset, col, metric if col == 1 else "")
                    c.font = _font(bold=True, size=10, color="FFFFFF")
                    c.fill = _fill(sec_bg); c.border = _border_thin()
                    c.alignment = _align(h="left")
            else:
                c = ws.cell(r_offset, 1, metric)
                c.font = _font(bold=True, size=10); c.alignment = _align(h="left")
                c.border = _border_thin(); c.fill = _fill(stripe)

                c = ws.cell(r_offset, 2, value)
                net = pulse.get("total_net_profit", 0)
                val_color = "1D9E75" if (value and "$" in str(value) and "-" not in str(value)) else "000000"
                c.font = _font(size=11, bold=True, color="1C3557")
                c.alignment = _align(h="left"); c.border = _border_thin(); c.fill = _fill(stripe)

                c = ws.cell(r_offset, 3, note)
                c.font = _font(size=9, color="666666", italic=True)
                c.alignment = _align(h="left"); c.border = _border_thin(); c.fill = _fill(stripe)

        # Period summary table below
        sep_row = len(pulse_rows) + 4
        ws.row_dimensions[sep_row].height = 8

        months = monthly_df["Month"].tolist()
        summary_cols = ["Month", "Revenue", "Expenses", "Net P&L", "Net Margin %",
                        "MoM Rev %", "I/E Ratio", "Cumulative Cash"]
        _header_row(ws, sep_row + 1, summary_cols, bg="2E5FA3")

        for col_i, lbl in enumerate(["D", "E", "F", "G", "H"], 4):
            ws.column_dimensions[get_column_letter(col_i)].width = 16

        for r_idx, (_, row) in enumerate(monthly_df.iterrows(), sep_row + 2):
            stripe = _stripe(r_idx)
            ws.row_dimensions[r_idx].height = 18
            _cell(ws, r_idx, 1, row["Month"], align="center", fill_hex=stripe, size=10)

            for col_i, key, fmt in [
                (2, "Total Revenue", "#,##0"),
                (3, "Total Expenses", "#,##0"),
                (4, "Net Profit / Loss", "#,##0"),
            ]:
                c = _cell(ws, r_idx, col_i, row[key], align="right", fill_hex=stripe,
                          number_format=fmt, size=10,
                          color="1D9E75" if row[key] >= 0 else "E24B4A")

            # Net margin %
            nm = ws.cell(r_idx, 5, row["Net Margin %"] / 100)
            nm.number_format = "0.0%"; nm.alignment = _align(h="right")
            nm.border = _border_thin(); nm.fill = _fill(stripe)
            nm.font = _font(size=10, color="1D9E75" if row["Net Margin %"] >= 0 else "E24B4A")

            # MoM Revenue Growth
            mom_val = row["MoM Revenue Growth %"]
            mom = ws.cell(r_idx, 6, (mom_val / 100) if pd.notna(mom_val) else None)
            mom.number_format = '0.0%;-0.0%;"-"'
            mom.alignment = _align(h="right"); mom.border = _border_thin(); mom.fill = _fill(stripe)
            mom.font = _font(size=10, color=("1D9E75" if pd.notna(mom_val) and mom_val > 0 else "BA7517"))

            # I/E Ratio
            ie = ws.cell(r_idx, 7, row["Income to Expense Ratio"])
            ie.number_format = '0.00"x"'
            ie.alignment = _align(h="right"); ie.border = _border_thin(); ie.fill = _fill(stripe)
            ie.font = _font(size=10, color="1D9E75" if row["Income to Expense Ratio"] >= 1 else "E24B4A")

            # Cumulative cash
            cc = ws.cell(r_idx, 8, row.get("Cumulative Cash Flow", 0))
            cc.number_format = "#,##0"; cc.alignment = _align(h="right")
            cc.border = _border_thin(); cc.fill = _fill(stripe)
            cc.font = _font(size=10, color="1D9E75" if row.get("Cumulative Cash Flow", 0) >= 0 else "E24B4A")

    # ── Sheet 3: Monthly KPI Summary ─────────────────────────────────────────

    def _write_monthly_kpi(self, ws, monthly_df: pd.DataFrame):
        if monthly_df.empty:
            return

        months = monthly_df["Month"].tolist()
        ws.freeze_panes = "B3"

        total_cols = 1 + len(months)
        ws.merge_cells(f"A1:{get_column_letter(total_cols)}1")
        c = ws.cell(1, 1, "Monthly KPI Summary")
        c.font = _font(bold=True, size=13, color=self.TITLE_ROW_FG)
        c.fill = _fill(self.TITLE_ROW_FILL); c.alignment = _align(h="center")
        ws.row_dimensions[1].height = 28

        _header_row(ws, 2, ["KPI / Metric"] + months)
        ws.column_dimensions["A"].width = 34
        for i in range(len(months)):
            ws.column_dimensions[get_column_letter(i + 2)].width = 16

        def get_val(kpi_key, m_str):
            row = monthly_df[monthly_df["Month"] == m_str]
            return row[kpi_key].values[0] if len(row) else 0

        def write_money_row(ws, r, label, kpi_key):
            stripe = _stripe(r)
            _cell(ws, r, 1, label, bold=False, fill_hex=stripe, size=10)
            for ci, m in enumerate(months, 2):
                v = get_val(kpi_key, m)
                c = ws.cell(r, ci, v)
                c.number_format = "#,##0"; c.alignment = _align(h="right")
                c.border = _border_thin(); c.fill = _fill(stripe); c.font = _font(size=10)
            ws.row_dimensions[r].height = 18

        def write_pct_row(ws, r, label, kpi_key, scale100=True):
            stripe = _stripe(r)
            _cell(ws, r, 1, label, fill_hex=stripe, size=10)
            for ci, m in enumerate(months, 2):
                raw = get_val(kpi_key, m)
                v = (raw / 100) if scale100 else raw
                c = ws.cell(r, ci, v if pd.notna(v) else None)
                c.number_format = '0.0%;-0.0%;"-"'
                c.alignment = _align(h="right"); c.border = _border_thin(); c.fill = _fill(stripe)
                c.font = _font(size=10, color="1D9E75" if pd.notna(raw) and raw >= 0 else "E24B4A")
            ws.row_dimensions[r].height = 18

        def write_ratio_row(ws, r, label, kpi_key):
            stripe = _stripe(r)
            _cell(ws, r, 1, label, fill_hex=stripe, size=10)
            for ci, m in enumerate(months, 2):
                v = get_val(kpi_key, m)
                c = ws.cell(r, ci, v)
                c.number_format = '0.00"x"'
                c.alignment = _align(h="right"); c.border = _border_thin(); c.fill = _fill(stripe)
                c.font = _font(size=10, color="1D9E75" if v >= 1 else "E24B4A")
            ws.row_dimensions[r].height = 18

        kpi_sections = [
            ("── REVENUE & INCOME ──", [
                ("Total Revenue",           "Total Revenue",         "money"),
                ("Gross Profit",            "Gross Profit",          "money"),
                ("COGS",                    "COGS",                  "money"),
                ("Salaries",                "Salaries",              "money"),
                ("Marketing Spend",         "Marketing",             "money"),
                ("SaaS / Software",         "SaaS",                  "money"),
                ("Rent",                    "Rent",                  "money"),
            ]),
            ("── EXPENSES ──", [
                ("Total Expenses",          "Total Expenses",        "money"),
                ("Fixed Costs",             "Fixed Costs",           "money"),
                ("Variable Costs",          "Variable Costs",        "money"),
                ("Fixed Cost %",            "Fixed Cost %",          "pct"),
                ("Variable Cost %",         "Variable Cost %",       "pct"),
            ]),
            ("── PROFITABILITY ──", [
                ("Net Profit / Loss",        "Net Profit / Loss",    "money"),
                ("Gross Margin %",           "Gross Margin %",       "pct"),
                ("Net Margin %",             "Net Margin %",         "pct"),
                ("Salary % of Revenue",      "Salary as % of Revenue", "pct"),
                ("Marketing % of Revenue",   "Marketing as % of Revenue", "pct"),
            ]),
            ("── GROWTH & EFFICIENCY ──", [
                ("MoM Revenue Growth %",     "MoM Revenue Growth %",  "pct"),
                ("MoM Expense Change %",     "MoM Expense Change %",  "pct"),
                ("Income to Expense Ratio",  "Income to Expense Ratio", "ratio"),
            ]),
            ("── CASH FLOW ──", [
                ("Monthly Burn (Net)",        "Monthly Burn (Net)",   "money"),
                ("Cumulative Cash Flow",      "Cumulative Cash Flow", "money"),
                ("Cash Runway (months)",      "Cash Runway (months)", "money"),
            ]),
        ]

        current_row = 3
        for section_label, metrics in kpi_sections:
            _section_header(ws, current_row, section_label, total_cols)
            current_row += 1
            for label, kpi_key, kind in metrics:
                if kind == "money":
                    write_money_row(ws, current_row, label, kpi_key)
                elif kind == "pct":
                    write_pct_row(ws, current_row, label, kpi_key)
                elif kind == "ratio":
                    write_ratio_row(ws, current_row, label, kpi_key)
                current_row += 1

    # ── Sheet 4: Expense Breakdown ────────────────────────────────────────────

    def _write_expense_breakdown(self, ws, pivot: pd.DataFrame):
        self._write_pivot_sheet(ws, pivot, "Expense Category Breakdown", "Expense Category", "ED4F4F")

    # ── Sheet 5: Income Breakdown ─────────────────────────────────────────────

    def _write_income_breakdown(self, ws, pivot: pd.DataFrame):
        self._write_pivot_sheet(ws, pivot, "Income Category Breakdown", "Income Category", "1D9E75")

    def _write_pivot_sheet(self, ws, pivot: pd.DataFrame, title: str,
                           row_label: str, accent: str):
        if pivot.empty:
            ws.cell(1, 1, "No data")
            return

        month_cols = [c for c in pivot.columns if c not in ("Total", "% of Total")]
        all_cols = [row_label] + month_cols + ["Total", "% of Total"]
        n_cols = len(all_cols)

        ws.freeze_panes = "B3"
        ws.merge_cells(f"A1:{get_column_letter(n_cols)}1")
        c = ws.cell(1, 1, title)
        c.font = _font(bold=True, size=13, color=self.TITLE_ROW_FG)
        c.fill = _fill(self.TITLE_ROW_FILL); c.alignment = _align(h="center")
        ws.row_dimensions[1].height = 28

        _header_row(ws, 2, all_cols)
        ws.column_dimensions["A"].width = 36
        for i in range(1, n_cols):
            ws.column_dimensions[get_column_letter(i + 1)].width = 15

        for r_idx, (cat, row) in enumerate(pivot.iterrows(), 3):
            stripe = _stripe(r_idx)
            ws.row_dimensions[r_idx].height = 18

            c = ws.cell(r_idx, 1, cat)
            c.font = _font(size=10); c.alignment = _align(h="left")
            c.border = _border_thin(); c.fill = _fill(stripe)

            for ci, col in enumerate(month_cols, 2):
                v = row.get(col, 0)
                cell = ws.cell(r_idx, ci, v)
                cell.number_format = "#,##0"; cell.alignment = _align(h="right")
                cell.border = _border_thin(); cell.fill = _fill(stripe)
                cell.font = _font(size=10)

            # Total
            total_ci = len(month_cols) + 2
            ct = ws.cell(r_idx, total_ci, row.get("Total", 0))
            ct.number_format = "#,##0"; ct.alignment = _align(h="right")
            ct.border = _border_thin(); ct.fill = _fill("EEF2F7")
            ct.font = _font(bold=True, size=10, color="1C3557")

            # % of Total
            cp = ws.cell(r_idx, total_ci + 1, row.get("% of Total", 0) / 100)
            cp.number_format = "0.0%"; cp.alignment = _align(h="right")
            cp.border = _border_thin(); cp.fill = _fill(stripe)
            cp.font = _font(size=10, color="444444")

        # Grand totals row
        gr = 3 + len(pivot)
        ws.row_dimensions[gr].height = 22
        for col in range(1, n_cols + 1):
            c = ws.cell(gr, col)
            c.fill = _fill("1C3557"); c.border = _border_thin()
            c.font = _font(bold=True, size=10, color="FFFFFF")
            if col == 1:
                c.value = "TOTAL"
                c.alignment = _align(h="left")
            elif col <= len(month_cols) + 1:
                m = month_cols[col - 2]
                c.value = pivot[m].sum()
                c.number_format = "#,##0"; c.alignment = _align(h="right")
            elif col == len(month_cols) + 2:
                c.value = pivot["Total"].sum()
                c.number_format = "#,##0"; c.alignment = _align(h="right")
            elif col == len(month_cols) + 3:
                c.value = 1.0
                c.number_format = "0.0%"; c.alignment = _align(h="right")
