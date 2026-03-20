"""
Firebase Cloud Functions for BurnSight transaction categorization and KPI computation.
"""

import json
import logging
from typing import Dict, List, Any
import pandas as pd
from flask import Flask, request
import os
from pathlib import Path

# Groq SDK for fallback categorization
from groq import Groq

# Import local modules
from categorizer.engine import CategorizationEngine
from categorizer.kpi import KPIComputer
from categorizer.excel_writer import ExcelWriter


def _load_dotenv(dotenv_path: str | Path = None) -> None:
    """Load a .env file into the process environment (if present).

    This is intended to make local development easier without requiring a
    separate dotenv dependency or manual env var setup.
    """

    path = Path(dotenv_path or Path(__file__).resolve().parent / ".env")
    if not path.exists():
        return

    for line in path.read_text(encoding='utf8').splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if '=' not in line:
            continue
        key, value = line.split('=', 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


# Load environment variables from .env (local/dev convenience)
_load_dotenv()

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize engine (load rules and category map)
engine = CategorizationEngine()

def categorize_transactions():
    """
    HTTP endpoint to categorize transactions.

    Expects JSON payload with:
    {
        "transactions": [
            {"Description": "Stripe payment", "Amount": 1000.0, "Date": "2024-01-01"},
            ...
        ]
    }

    Returns categorized transactions as JSON.
    """
    try:
        request_json = request.get_json(silent=True)
        if not request_json or 'transactions' not in request_json:
            return json.dumps({"error": "Missing 'transactions' in request body"}), 400

        transactions = request_json['transactions']
        logger.info(f"Received {len(transactions)} transactions for categorization")

        # Convert to DataFrame
        df = pd.DataFrame(transactions)

        # Ensure required columns
        if 'Description' not in df.columns or 'Amount' not in df.columns:
            return json.dumps({"error": "Transactions must have 'Description' and 'Amount' columns"}), 400

        # Add Date column if missing
        if 'Date' not in df.columns:
            df['Date'] = pd.Timestamp.now().strftime('%Y-%m-%d')

        # Categorize
        categorized_df = engine.categorize(df)

        # Convert back to dict
        result = categorized_df.to_dict('records')

        return json.dumps({"categorized_transactions": result}), 200

    except Exception as e:
        logger.error(f"Error in categorize_transactions: {e}")
        return json.dumps({"error": str(e)}), 500

def compute_kpis():
    """
    HTTP endpoint to compute KPIs from categorized transactions.

    Expects JSON payload with:
    {
        "categorized_transactions": [...],
        "opening_cash_balance": 50000.0,
        "headcount": 5
    }

    Returns KPI data as JSON.
    """
    try:
        request_json = request.get_json(silent=True)
        if not request_json or 'categorized_transactions' not in request_json:
            return json.dumps({"error": "Missing 'categorized_transactions' in request body"}), 400

        transactions = request_json['categorized_transactions']
        opening_cash = request_json.get('opening_cash_balance', 0.0)
        headcount = request_json.get('headcount')

        logger.info(f"Computing KPIs for {len(transactions)} transactions")

        # Convert to DataFrame
        df = pd.DataFrame(transactions)

        # Ensure Month column for KPI computation
        if 'Month' not in df.columns:
            df['Month'] = pd.to_datetime(df['Date'], errors='coerce').dt.to_period('M').astype(str)
        
        # Filter out rows with invalid dates (NaT/NaN months)
        df = df[df['Month'] != 'NaT']
        
        if df.empty:
            return json.dumps({
                "monthly_summary": [],
                "business_pulse": {}
            }), 200

        # Compute KPIs
        kpi_computer = KPIComputer(df, opening_cash_balance=opening_cash, headcount=headcount)

        monthly = kpi_computer.monthly_summary()
        pulse = kpi_computer.business_pulse()

        return json.dumps({
            "monthly_summary": monthly.to_dict('records'),
            "business_pulse": pulse
        }), 200

    except Exception as e:
        logger.error(f"Error in compute_kpis: {e}")
        return json.dumps({"error": str(e)}), 500

def generate_excel_report():
    """
    HTTP endpoint to generate Excel report.

    Expects JSON payload with:
    {
        "categorized_transactions": [...],
        "opening_cash_balance": 50000.0,
        "headcount": 5
    }

    Returns Excel file as base64 or download URL.
    """
    try:
        request_json = request.get_json(silent=True)
        if not request_json or 'categorized_transactions' not in request_json:
            return json.dumps({"error": "Missing 'categorized_transactions' in request body"}), 400

        transactions = request_json['categorized_transactions']
        opening_cash = request_json.get('opening_cash_balance', 0.0)
        headcount = request_json.get('headcount')

        logger.info(f"Generating Excel report for {len(transactions)} transactions")

        # Convert to DataFrame
        df = pd.DataFrame(transactions)

        # Ensure Month column
        if 'Month' not in df.columns:
            df['Month'] = pd.to_datetime(df['Date']).dt.to_period('M').astype(str)

        # Generate Excel
        writer = ExcelWriter(df, opening_cash_balance=opening_cash, headcount=headcount)
        # For Firebase Functions, we might need to save to temp file and return as base64
        # or upload to Cloud Storage. For now, return placeholder.

        return json.dumps({"message": "Excel generation not implemented yet"}), 200

    except Exception as e:
        logger.error(f"Error in generate_excel_report: {e}")
        return json.dumps({"error": str(e)}), 500

def groq_fallback_categorization():
    """
    HTTP endpoint for Groq API fallback categorization.

    Expects JSON payload with:
    {
        "description": "Transaction description",
        "amount": 100.0
    }

    Returns categorization result from Groq API.
    """
    try:
        request_json = request.get_json(silent=True)
        if not request_json or 'description' not in request_json:
            return json.dumps({"error": "Missing 'description' in request body"}), 400

        description = request_json['description']
        amount = request_json.get('amount', 0.0)

        logger.info(f"Groq fallback for: {description}")

        groq_api_key = os.environ.get('GROQ_API_KEY')
        if not groq_api_key:
            logger.error('GROQ_API_KEY environment variable is not set')
            return json.dumps({"error": "GROQ_API_KEY not configured"}), 500

        client = Groq(api_key=groq_api_key)

        # Provide the full category list so the model can choose the correct one.
        category_list = engine.category_list()
        category_choices = "\n".join(f"- {c}" for c in category_list)
        category_json = json.dumps(category_list)

        system_prompt = (
            "You are a transaction categorization assistant. "
            "Given a single transaction, pick the best matching category from the provided list. "
            "Return a JSON object with keys: 'category', 'confidence' (0.0-1.0), and 'reasoning'. "
            "Only return valid JSON, without additional surrounding text."
        )

        user_prompt = (
            f"Description: {description}\n"
            f"Amount: {amount}\n\n"
            "Categories (choose one):\n"
            f"{category_choices}\n\n"
            "The category MUST be one of the following exact values:\n"
            f"{category_json}\n\n"
            "Respond with a JSON object exactly like: "
            "{\"category\": \"...\", \"confidence\": 0.87, \"reasoning\": \"...\"}"
        )

        response = client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.0,
            max_tokens=250,
        )

        # Parse model response
        content = ""
        if response.choices and len(response.choices) > 0:
            content = response.choices[0].message.content or ""

        try:
            parsed = json.loads(content)
            category = parsed.get("category") or ("Other Income" if amount >= 0 else "Other Expense")
            confidence = float(parsed.get("confidence", 0.5))
            reasoning = parsed.get("reasoning", "")
        except Exception:
            logger.warning("Failed to parse Groq response as JSON; falling back to simple mapping")
            category = "Other Income" if amount >= 0 else "Other Expense"
            confidence = 0.3
            reasoning = f"Could not parse model output: {content}"

        # Validate category against known list; if invalid, fallback.
        valid_categories = set(engine.category_list())
        if category not in valid_categories:
            logger.warning(f"Groq returned unknown category '{category}' - falling back")
            category = "Other Income" if amount >= 0 else "Other Expense"
            confidence = min(confidence, 0.5)
            reasoning = (
                f"Model returned unknown category '{parsed.get('category')}'. "
                "Falling back to default category."
            )
            category_valid = False
        else:
            category_valid = True

        # Save high-confidence valid categories as new learned rules
        if category_valid and confidence >= 0.85:
            success = engine.add_learned_rule(description, category, confidence=round(confidence, 2))
            if success:
                logger.info(f"Successfully auto-learned rule for description: {description}")
            else:
                logger.info(f"Rule for description '{description}' already exists or could not be saved.")

        # Derive Type + Behavior in the same way the rule engine does
        try:
            type_ = engine._infer_type(pd.Series({"Category": category, "Amount": amount}))
            behavior = engine._infer_behavior(pd.Series({"Category": category, "Type": type_}))
        except Exception:
            type_ = ""
            behavior = ""

        result = {
            "category": category,
            "confidence": confidence,
            "reasoning": reasoning,
            "type": type_,
            "behavior": behavior,
            "source": "groq",
            "category_valid": category_valid,
        }

        return json.dumps(result), 200

    except Exception as e:
        logger.error(f"Error in groq_fallback_categorization: {e}")
        return json.dumps({"error": str(e)}), 500

def get_rules():
    """
    HTTP endpoint to get the current categorization rules.
    """
    try:
        rules_path = Path(__file__).parent / "data" / "rules.json"
        with open(rules_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return json.dumps(data), 200, {'Content-Type': 'application/json'}
    except Exception as e:
        logger.error(f"Error fetching rules.json: {e}")
        return json.dumps({"error": str(e)}), 500

def get_category_map():
    """
    HTTP endpoint to get the current category_map.json.
    """
    try:
        map_path = Path(__file__).parent / "data" / "category_map.json"
        with open(map_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return json.dumps(data), 200, {'Content-Type': 'application/json'}
    except Exception as e:
        logger.error(f"Error fetching category_map.json: {e}")
        return json.dumps({"error": str(e)}), 500

# Create Flask app for local testing
app = Flask(__name__)

@app.after_request
def after_request(response):
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.headers.add('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
    return response

# Root route - shows available endpoints
@app.route('/')
def index():
    return json.dumps({
        "message": "Transaction Categorizer API",
        "endpoints": {
            "POST /categorize": "Categorize transactions",
            "POST /kpis": "Compute KPIs",
            "POST /excel": "Generate Excel report",
            "POST /groq-fallback": "Groq API fallback categorization",
            "GET /rules": "Get current rules.json",
            "GET /category_map": "Get current category_map.json"
        }
    }), 200, {'Content-Type': 'application/json'}

# Register routes
app.add_url_rule('/categorize', 'categorize_transactions', categorize_transactions, methods=['POST'])
app.add_url_rule('/kpis', 'compute_kpis', compute_kpis, methods=['POST'])
app.add_url_rule('/excel', 'generate_excel_report', generate_excel_report, methods=['POST'])
app.add_url_rule('/groq-fallback', 'groq_fallback_categorization', groq_fallback_categorization, methods=['POST'])
app.add_url_rule('/rules', 'get_rules', get_rules, methods=['GET'])
app.add_url_rule('/category_map', 'get_category_map', get_category_map, methods=['GET'])

if __name__ == '__main__':
    app.run(debug=True, port=8080)

