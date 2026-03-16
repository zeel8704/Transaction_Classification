"""
engine.py — Rule-based transaction categorization engine.

Loads rules from data/rules.json and category metadata from data/category_map.json.
Applies rules in order (first match wins) against normalized transaction descriptions.
Falls back to amount-sign-based defaults for unmatched rows.
"""

import re
import json
import logging
from pathlib import Path
import pandas as pd

logger = logging.getLogger(__name__)

DATA_DIR = Path(__file__).parent.parent / "data"


class CategorizationEngine:
    """
    Categorizes bank statement transactions using ordered regex rules.

    Usage:
        engine = CategorizationEngine()
        df = engine.categorize(df)  # df must have columns: Description, Amount
    """

    def __init__(
        self,
        rules_path: Path = DATA_DIR / "rules.json",
        category_map_path: Path = DATA_DIR / "category_map.json",
    ):
        self.rules = self._load_rules(rules_path)
        self.category_map = self._load_category_map(category_map_path)
        self._validate_rules()

    # ── Loaders ──────────────────────────────────────────────────────────────

    def _load_rules(self, path: Path) -> list[dict]:
        """Load and compile regex rules from JSON."""
        with open(path, "r") as f:
            data = json.load(f)

        compiled = []
        for entry in data["rules"]:
            # Skip group-header entries and internal fallback sentinels
            if entry.get("pattern", "").startswith(("FALLBACK_", "EXAMPLE_")):
                continue
            if "_group" in entry and "pattern" not in entry:
                continue
            try:
                compiled.append({
                    "regex": re.compile(entry["pattern"], re.IGNORECASE),
                    "pattern_raw": entry["pattern"],
                    "category": entry["category"],
                    "confidence": float(entry["confidence"]),
                    "note": entry.get("note", ""),
                })
            except re.error as e:
                logger.warning(f"Skipping invalid regex '{entry['pattern']}': {e}")

        logger.info(f"Loaded {len(compiled)} categorization rules")
        return compiled

    def _load_category_map(self, path: Path) -> dict:
        """Load category metadata from JSON."""
        with open(path, "r") as f:
            data = json.load(f)
        return data["categories"]

    def _validate_rules(self):
        """Warn about any rules referencing unknown categories."""
        known = set(self.category_map.keys())
        for rule in self.rules:
            if rule["category"] not in known:
                logger.warning(
                    f"Rule references unknown category '{rule['category']}': {rule['pattern_raw']}"
                )

    # ── Public API ───────────────────────────────────────────────────────────

    def categorize(self, df: pd.DataFrame) -> pd.DataFrame:
        """
        Add categorization columns to a transaction DataFrame.

        Input DataFrame must have:
            - Description (str): transaction description
            - Amount (float): positive = inflow, negative = outflow

        Returns a copy with these columns added:
            Category, Confidence, Flow Type, Sub-category, KPI Section,
            Exclude from P&L, Category Color
        """
        df = df.copy()
        df["_desc_lower"] = df["Description"].astype(str).str.lower().str.strip()

        results = df.apply(self._match_row, axis=1, result_type="expand")
        df["Category"]        = results["category"]
        df["Confidence"]      = results["confidence"]

        # Enrich from category map
        df["Flow Type"]        = df["Amount"].apply(lambda x: "Inflow" if x >= 0 else "Outflow")
        df["Sub-category"]     = df["Category"].map(lambda c: self.category_map.get(c, {}).get("sub_category", ""))
        df["KPI Section"]      = df["Category"].map(lambda c: self.category_map.get(c, {}).get("kpi_section", ""))
        df["Exclude from P&L"] = df["Category"].map(
            lambda c: "YES" if self.category_map.get(c, {}).get("exclude_from_pl", False) else "NO"
        )
        df["Category Color"]   = df["Category"].map(lambda c: self.category_map.get(c, {}).get("color", "888780"))

        df.drop(columns=["_desc_lower"], inplace=True)
        self._log_summary(df)
        return df

    # ── Internal helpers ─────────────────────────────────────────────────────

    def _match_row(self, row: pd.Series) -> dict:
        """Apply rules in order and return first match."""
        desc = row["_desc_lower"]
        for rule in self.rules:
            if rule["regex"].search(desc):
                return {"category": rule["category"], "confidence": rule["confidence"]}

        # Fallback: use amount sign
        if row["Amount"] >= 0:
            return {"category": "Other Income",  "confidence": 0.5}
        else:
            return {"category": "Other Expense", "confidence": 0.5}

    def _log_summary(self, df: pd.DataFrame):
        total = len(df)
        high_conf  = (df["Confidence"] >= 0.9).sum()
        med_conf   = ((df["Confidence"] >= 0.8) & (df["Confidence"] < 0.9)).sum()
        low_conf   = (df["Confidence"] < 0.8).sum()
        unmatched  = (df["Confidence"] == 0.5).sum()

        logger.info(f"Categorized {total} transactions:")
        logger.info(f"  High confidence (>=90%): {high_conf} ({high_conf/total*100:.1f}%)")
        logger.info(f"  Med  confidence (80-90%): {med_conf} ({med_conf/total*100:.1f}%)")
        logger.info(f"  Low  confidence (<80%):   {low_conf} ({low_conf/total*100:.1f}%)")
        logger.info(f"  Fallback (no rule match):  {unmatched} ({unmatched/total*100:.1f}%)")

    def unmatched_rows(self, df: pd.DataFrame) -> pd.DataFrame:
        """Return rows that fell through to the fallback (confidence == 0.5)."""
        return df[df["Confidence"] == 0.5][["Date", "Description", "Amount", "Category"]].copy()

    def category_list(self) -> list[str]:
        """Return all valid category names."""
        return list(self.category_map.keys())
