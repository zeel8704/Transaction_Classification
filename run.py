"""
run.py — Entry point for the Transaction Categorizer.

Usage:
    python run.py --input your_bank_statement.csv
    python run.py --input your_bank_statement.csv --output output/report.xlsx
    python run.py --input your_bank_statement.csv --opening-cash 50000 --headcount 5
    python run.py --input your_bank_statement.csv --verbose
    python run.py --input your_bank_statement.csv --show-unmatched

Column name auto-detection: the tool will try to find Date / Description / Amount
columns regardless of their exact header names. If detection fails, use:
    python run.py --input file.csv --date-col "Trans Date" --desc-col "Narration" --amount-col "Debit/Credit"
"""

import argparse
import sys
import logging
from pathlib import Path

import pandas as pd

# ── Logging setup ─────────────────────────────────────────────────────────────
logging.basicConfig(
    format="%(levelname)s │ %(message)s",
    level=logging.WARNING,  # default quiet; -v enables INFO
)
logger = logging.getLogger(__name__)


def parse_args():
    p = argparse.ArgumentParser(
        description="Startup Transaction Categorizer — CSV → Categorized Excel + KPIs"
    )
    p.add_argument("--input",        required=True,  help="Path to bank statement CSV")
    p.add_argument("--output",       default=None,   help="Output Excel path (default: output/<input_stem>_categorized.xlsx)")
    p.add_argument("--opening-cash", type=float, default=0.0,
                   help="Opening cash balance for Runway KPI (default: 0)")
    p.add_argument("--headcount",    type=int,   default=None,
                   help="Employee count for Revenue/Employee KPI")
    p.add_argument("--date-col",     default=None,   help="Override date column name")
    p.add_argument("--desc-col",     default=None,   help="Override description column name")
    p.add_argument("--amount-col",   default=None,   help="Override amount column name")
    p.add_argument("--verbose",      action="store_true", help="Show detailed categorization log")
    p.add_argument("--show-unmatched", action="store_true", help="Print unmatched rows to terminal")
    return p.parse_args()


# ── CSV loader with auto-detection ───────────────────────────────────────────

DATE_ALIASES   = ["date", "trans date", "transaction date", "value date", "txn date", "posted date"]
DESC_ALIASES   = ["description", "narration", "particulars", "remarks", "details",
                  "transaction description", "memo", "payee", "reference"]
AMOUNT_ALIASES = ["amount", "debit/credit", "net amount", "transaction amount",
                  "credit/debit", "value", "inflow/outflow"]


def _find_col(df: pd.DataFrame, aliases: list[str], override: str | None = None) -> str:
    if override:
        if override in df.columns:
            return override
        raise ValueError(f"Column '{override}' not found. Available: {list(df.columns)}")
    lower_map = {c.lower().strip(): c for c in df.columns}
    for alias in aliases:
        if alias in lower_map:
            return lower_map[alias]
    raise ValueError(
        f"Cannot auto-detect column. Tried: {aliases}.\n"
        f"Available columns: {list(df.columns)}\n"
        f"Use --date-col / --desc-col / --amount-col to specify manually."
    )


def load_csv(
    path: str | Path,
    date_col: str | None = None,
    desc_col: str | None = None,
    amount_col: str | None = None,
) -> pd.DataFrame:
    path = Path(path)
    if not path.exists():
        raise FileNotFoundError(f"Input file not found: {path}")

    df = pd.read_csv(path)
    print(f"✓ Loaded {len(df)} rows from {path.name}  (columns: {list(df.columns)})")

    # Resolve column names
    d_col = _find_col(df, DATE_ALIASES,   date_col)
    n_col = _find_col(df, DESC_ALIASES,   desc_col)
    a_col = _find_col(df, AMOUNT_ALIASES, amount_col)

    print(f"  Date → '{d_col}'  |  Description → '{n_col}'  |  Amount → '{a_col}'")

    df = df[[d_col, n_col, a_col]].copy()
    df.columns = ["Date", "Description", "Amount"]

    # Parse date — try multiple formats
    for fmt in [None, "%d-%m-%Y", "%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y",
                "%d-%b-%Y", "%b %d, %Y", "%Y%m%d"]:
        try:
            df["Date"] = pd.to_datetime(df["Date"], format=fmt, dayfirst=True if fmt is None else False)
            break
        except Exception:
            continue
    else:
        raise ValueError("Could not parse date column. Supported formats: DD-MM-YYYY, YYYY-MM-DD, DD/MM/YYYY, etc.")

    # Parse amount — strip currency symbols / commas
    df["Amount"] = (
        df["Amount"]
        .astype(str)
        .str.replace(r"[₹$€£,\s]", "", regex=True)
        .str.replace(r"\((.+)\)", r"-\1", regex=True)  # (1234) → -1234
        .astype(float)
    )

    df.dropna(subset=["Date", "Description", "Amount"], inplace=True)
    df["Month"] = df["Date"].dt.to_period("M")
    df = df.sort_values("Date").reset_index(drop=True)
    return df


# ── Terminal summary ──────────────────────────────────────────────────────────

def print_summary(df: pd.DataFrame, pulse: dict, monthly_df: pd.DataFrame):
    print("\n" + "═" * 62)
    print("  CATEGORIZATION RESULTS")
    print("═" * 62)
    total = len(df)
    by_cat = df.groupby("Category")["Amount"].agg(["count", "sum"]).sort_values("count", ascending=False)
    for cat, row in by_cat.iterrows():
        print(f"  {cat:<38}  {int(row['count']):>4} rows  ${row['sum']:>10,.0f}")

    print("\n" + "─" * 62)
    conf_high = (df["Confidence"] >= 0.9).sum()
    conf_low  = (df["Confidence"] < 0.8).sum()
    print(f"  Confidence: {conf_high}/{total} high (≥90%)  |  {conf_low} low (<80%)")

    print("\n" + "═" * 62)
    print("  KPI SNAPSHOT")
    print("═" * 62)
    print(f"  Period:              {pulse.get('period_start')} → {pulse.get('period_end')}")
    print(f"  Total Revenue:       ${pulse.get('total_revenue', 0):>12,.0f}")
    print(f"  Total Expenses:      ${pulse.get('total_expenses', 0):>12,.0f}")
    print(f"  Total Net Profit:    ${pulse.get('total_net_profit', 0):>12,.0f}")
    print(f"  Avg Monthly Revenue: ${pulse.get('avg_monthly_revenue', 0):>12,.0f}")
    print(f"  Avg Net Margin:       {pulse.get('avg_net_margin_pct', 0):>11.1f}%")
    rg = pulse.get('revenue_growth_pct')
    print(f"  Revenue Growth:       {f'{rg:.1f}%' if rg is not None else 'N/A':>12}")
    print(f"  Top Expense:         {pulse.get('top_expense_category')}")
    if pulse.get("cash_runway_months"):
        print(f"  Cash Runway:          {pulse['cash_runway_months']:.1f} months")
    print("\n" + "─" * 62)
    print(f"  {'Month':<10}  {'Revenue':>12}  {'Expenses':>12}  {'Net P&L':>12}  {'Margin':>8}")
    print(f"  {'─'*10}  {'─'*12}  {'─'*12}  {'─'*12}  {'─'*8}")
    for _, row in monthly_df.iterrows():
        sign = "+" if row["Net Profit / Loss"] >= 0 else ""
        print(f"  {row['Month']:<10}  ${row['Total Revenue']:>11,.0f}  ${row['Total Expenses']:>11,.0f}  "
              f"{sign}${row['Net Profit / Loss']:>10,.0f}  {row['Net Margin %']:>7.1f}%")
    print("═" * 62)


# ── Main ─────────────────────────────────────────────────────────────────────

def main():
    args = parse_args()

    if args.verbose:
        logging.getLogger().setLevel(logging.INFO)

    # Resolve output path
    input_path = Path(args.input)
    if args.output:
        output_path = Path(args.output)
    else:
        output_dir = Path("output")
        output_path = output_dir / f"{input_path.stem}_categorized.xlsx"

    print(f"\n{'─'*62}")
    print(f"  Transaction Categorizer")
    print(f"  Input:  {input_path}")
    print(f"  Output: {output_path}")
    print(f"{'─'*62}\n")

    # 1. Load
    try:
        df = load_csv(
            args.input,
            date_col=args.date_col,
            desc_col=args.desc_col,
            amount_col=args.amount_col,
        )
    except (FileNotFoundError, ValueError) as e:
        print(f"\n✗ Error loading CSV: {e}")
        sys.exit(1)

    # 2. Categorize
    from categorizer.engine import CategorizationEngine
    engine = CategorizationEngine()
    df = engine.categorize(df)
    print(f"✓ Categorized {len(df)} transactions across {df['Category'].nunique()} categories")

    # 3. KPIs
    from categorizer.kpi import KPIComputer
    kpi = KPIComputer(df, opening_cash_balance=args.opening_cash, headcount=args.headcount)
    monthly_df  = kpi.monthly_summary()
    expense_piv = kpi.expense_breakdown()
    income_piv  = kpi.income_breakdown()
    pulse       = kpi.business_pulse()
    print(f"✓ Computed KPIs across {len(monthly_df)} months")

    # 4. Write Excel
    from categorizer.excel_writer import ExcelWriter
    writer = ExcelWriter()
    writer.write(
        categorized_df=df,
        monthly_kpi_df=monthly_df,
        expense_pivot=expense_piv,
        income_pivot=income_piv,
        pulse=pulse,
        output_path=output_path,
    )

    # 5. Print terminal summary
    print_summary(df, pulse, monthly_df)

    # Optional: show unmatched rows
    if args.show_unmatched:
        unmatched = engine.unmatched_rows(df)
        if unmatched.empty:
            print("\n✓ No unmatched rows — all transactions were categorized by a named rule.")
        else:
            print(f"\n⚠  {len(unmatched)} unmatched rows (add rules to data/rules.json):")
            print(unmatched.to_string(index=False))

    print(f"\n✓ Done.")


if __name__ == "__main__":
    main()
