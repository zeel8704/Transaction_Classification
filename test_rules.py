"""Quick verification: load engine, test sample Indian banking strings."""
import sys
sys.path.insert(0, r'd:\transaction_categorizer')

from categorizer.engine import CategorizationEngine
import pandas as pd

e = CategorizationEngine()
print(f"Engine loaded: {len(e.rules)} rules, {len(e.category_map)} categories\n")

# Sample Indian banking transaction strings
tests = [
    ("UPI/412345678/SWIGGY/swiggy@paytm", -500),
    ("NEFT-CR-RAZORPAY SOFTWARE PVT LTD-SETTLEMENT", 150000),
    ("IMPS/123456/DUNZO DELIVERY/@ybl", -350),
    ("NACH/EPFO/PF CONTRIBUTION/MAR2026", -25000),
    ("NEFT/GST PAYMENT CGST FEB 2026", -45000),
    ("UPI/TDS CHALLAN SEC 194J", -12000),
    ("RTGS-CR-ANGEL INVESTOR-SEED ROUND", 5000000),
    ("NEFT-WEWORK INDIA/RENT/MAR2026", -85000),
    ("AWS MONTHLY BILL", -42000),
    ("IMPS/SALARY TRANSFER/MAR2026", -150000),
    ("BANK CHARGES-NEFT FEE FOR MAR 2026", -590),
    ("UPI/DELHIVERY/SHIPMENT/ORDER123", -1200),
    ("RAZORPAY FEE DEDUCTION", -3500),
    ("ADVANCE TAX CHALLAN 280 Q4", -100000),
    ("NEFT/KEKA HR PAYROLL/MAR2026", -500000),
    ("NEFT-CR-INTEREST INCOME FD MATURITY", 12500),
    ("UPI/PORTER LOGISTICS/@ybl", -800),
    ("NACH/HDFC LIFE/INSURANCE PREMIUM", -15000),
    ("NEFT/SHIPROCKET COURIER CHARGE", -2500),
    ("UPI/BLUEDART/SHIPMENT/@okicici", -1800),
]

df = pd.DataFrame(tests, columns=["Description", "Amount"])
df["Date"] = "2026-03-01"
result = e.categorize(df)

print(f"{'DESCRIPTION':<56} {'CATEGORY':<36} CONF")
print("-" * 100)
for _, row in result.iterrows():
    desc = row["Description"][:55]
    cat = row["Category"][:35]
    conf = row["Confidence"]
    print(f"{desc:<56} {cat:<36} {conf}")

print(f"\n--- Unmatched (fallback) rows: {len(e.unmatched_rows(result))} ---")
if len(e.unmatched_rows(result)) > 0:
    for _, row in e.unmatched_rows(result).iterrows():
        print(f"  UNMATCHED: {row['Description']}")
