# BurnSight - Transaction Categorizer

A modern web application for automatic transaction categorization and financial KPI analysis, built with React/Vite frontend and Firebase Cloud Functions backend.

## Features

- **Automatic Categorization**: Regex-based rules for 37+ transaction categories
- **KPI Dashboard**: Comprehensive financial metrics including margins, cash flow, and business pulse
- **File Upload**: Support for CSV and Excel files
- **Groq AI Fallback**: Server-side AI categorization for unmatched transactions
- **Excel Export**: Generate detailed 5-sheet financial reports
- **Real-time Analysis**: Instant categorization and KPI computation

## Architecture

- **Frontend**: React + TypeScript + Vite + Tailwind CSS
- **Backend**: Firebase Cloud Functions (Python)
- **AI**: Groq API for intelligent categorization
- **Data Processing**: Pandas for financial analysis
- **Styling**: Tailwind CSS with teal/green theme

## Project Structure

```
├── frontend/          # React/Vite frontend
│   ├── src/
│   │   ├── lib/       # Core logic (categorizer, kpi, firebase)
│   │   ├── pages/     # React components (Upload, Results, Dashboard)
│   │   └── data/      # Rules and category metadata
├── functions/         # Firebase Cloud Functions
│   ├── categorizer/   # Python categorization engine
│   ├── main.py        # Cloud Functions entry points
│   └── requirements.txt
├── data/              # Original data files (rules.json, category_map.json)
└── output/            # Generated reports
```

## Setup Instructions

### Prerequisites

- Node.js 18+
- Python 3.9+
- Firebase CLI
- Git

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd transaction_categorizer

# Install frontend dependencies
cd frontend
npm install

# Install functions dependencies
cd ../functions
pip install -r requirements.txt
```

### 2. Firebase Setup

1. Create a Firebase project at https://console.firebase.google.com/
2. Enable Cloud Functions and Hosting
3. Install Firebase CLI: `npm install -g firebase-tools`
4. Login: `firebase login`
5. Initialize project: `firebase init` (select Functions and Hosting)

### 3. Configure Environment

1. Update `frontend/src/lib/firebase.ts` with your Firebase config
2. Update `functions/.env` with your project settings and Groq API key
3. Update `functions/categorizer/engine.py` DATA_DIR if needed

### 4. Deploy

```bash
# Deploy functions
firebase deploy --only functions

# Deploy frontend
cd frontend
npm run deploy
```

## Usage

1. **Upload Transactions**: Select CSV/Excel file with Description and Amount columns
2. **Review Categorization**: Check confidence levels and adjust if needed
3. **View Dashboard**: Analyze KPIs, margins, and cash flow metrics
4. **Export Report**: Generate comprehensive Excel reports

## Development

### Frontend Development

```bash
cd frontend
npm run dev
```

### Functions Development

```bash
cd functions
python main.py  # For local testing
```

### Building

```bash
cd frontend
npm run build
```

## API Endpoints

### Cloud Functions

- `POST /categorize` - Categorize transactions
- `POST /kpis` - Compute KPIs
- `POST /excel` - Generate Excel report
- `POST /groq-fallback` - AI categorization fallback

## Data Format

### Input File Requirements

CSV/Excel with columns:
- `Description` (required): Transaction description
- `Amount` (required): Transaction amount (positive = inflow, negative = outflow)
- `Date` (optional): Transaction date

### Categories

37 predefined categories including:
- Product/Service Revenue
- Salaries & Payroll
- Marketing & Advertising
- Software & SaaS Subscriptions
- Rent & Office Space
- And 32+ more...

## Customization

### Adding Rules

Edit `frontend/src/data/rules.json` to add custom categorization rules.

### Modifying Categories

Update `frontend/src/data/category_map.json` for category metadata.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make changes
4. Test thoroughly
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For issues and questions:
- Check the troubleshooting section
- Open an issue on GitHub
- Review Firebase Functions logs for backend issues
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
