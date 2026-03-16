# Transaction Categorizer

A rule-based startup transaction categorizer that maps bank statement CSV exports
into 27 startup categories and computes 20+ financial KPIs.

## Project Structure

```
transaction_categorizer/
├── README.md
├── requirements.txt
├── run.py                  ← Entry point: python run.py --input your_bank.csv
│
├── categorizer/
│   ├── __init__.py
│   ├── engine.py           ← Core rule-matching engine
│   ├── kpi.py              ← KPI computation logic
│   └── excel_writer.py     ← Excel output builder
│
└── data/
    ├── category_map.json   ← 27 categories with metadata
    └── rules.json          ← Keyword/regex rules (editable without touching code)
```

## Usage

```bash
# Install dependencies
pip install -r requirements.txt

# Run on your CSV
python run.py --input your_bank_statement.csv

# Custom output path
python run.py --input your_bank_statement.csv --output results/my_report.xlsx

# Show categorization details in terminal
python run.py --input your_bank_statement.csv --verbose
```

## CSV Format

Your CSV must have at least these three columns (names are flexible, mapped via config):

| Date       | Description                          | Amount   |
|------------|--------------------------------------|----------|
| 01-01-2026 | Stripe Transfer - Subscription Revenue | 1200.00 |
| 03-01-2026 | AWS Monthly Bill                     | -974.31  |

- **Positive amounts** = inflows (revenue, receipts)
- **Negative amounts** = outflows (expenses, payments)

Column names auto-detected. Supported date formats: DD-MM-YYYY, YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY.

## Adding / Editing Rules

Open `data/rules.json` and add a new entry:

```json
{
  "pattern": "your regex pattern",
  "category": "Software & SaaS Subscriptions",
  "confidence": 0.95
}
```

Rules are evaluated in order — first match wins. Rules with higher confidence
should come before broader catch-all patterns.

## Output

The tool produces a single Excel workbook with 4 sheets:

1. **Transaction Log** — every row categorized with color-coded categories
2. **Business Pulse** — headline KPIs at a glance
3. **Monthly KPI Summary** — full KPI grid across months
4. **Expense Breakdown** — expense categories × months pivot
