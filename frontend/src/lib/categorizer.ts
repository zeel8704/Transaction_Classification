// import rulesData from '../data/rules.json';
// import categoryMapData from '../data/category_map.json';

import { fallbackCategorize, shouldUseFallback } from './groqFallback';

export interface Transaction {
  Description: string;
  Amount: number;
  Date?: string;
}

export interface CategorizedTransaction extends Transaction {
  Category: string;
  Confidence: number;
  'Flow Type': string;
  'Sub-category': string;
  'KPI Section': string;
  'Exclude from P&L': string;
  'Category Color': string;
  Type: string;
  Behavior: string;
  Source?: string;
  CategoryValid?: boolean;
}

interface Rule {
  regex: RegExp;
  pattern_raw: string;
  category: string;
  confidence: number;
  note: string;
}

interface CategoryMeta {
  sub_category: string;
  kpi_section: string;
  exclude_from_pl: boolean;
  color: string;
  flow_type: string;
}

let rules: Rule[] = [];
let categoryMap: Record<string, CategoryMeta> = {};
let initialized = false;

// Initialize rules
async function initRules() {
  if (initialized) return; // Already initialized

  try {
    const [rulesResponse, categoryMapResponse] = await Promise.all([
      fetch('/data/rules.json'),
      fetch('/data/category_map.json')
    ]);

    if (!rulesResponse.ok) {
      throw new Error(`Failed to load rules.json: ${rulesResponse.status} ${rulesResponse.statusText}`);
    }
    if (!categoryMapResponse.ok) {
      throw new Error(`Failed to load category_map.json: ${categoryMapResponse.status} ${categoryMapResponse.statusText}`);
    }

    const rulesData = await rulesResponse.json();
    const categoryMapData = await categoryMapResponse.json();

    categoryMap = categoryMapData.categories;

    for (const entry of rulesData.rules) {
      // Skip group-header entries and internal fallback sentinels
      if (entry.pattern?.startsWith('FALLBACK_') || entry.pattern?.startsWith('EXAMPLE_')) {
        continue;
      }
      if (entry._group && !entry.pattern) {
        continue;
      }
      try {
        rules.push({
          regex: new RegExp(entry.pattern, 'i'), // case-insensitive
          pattern_raw: entry.pattern,
          category: entry.category,
          confidence: entry.confidence,
          note: entry.note || '',
        });
      } catch (e) {
        console.warn(`Skipping invalid regex '${entry.pattern}': ${e}`);
      }
    }
    console.log(`✓ Loaded ${rules.length} categorization rules and ${Object.keys(categoryMap).length} categories`);
    initialized = true;
  } catch (error) {
    console.error('❌ Failed to load categorization data:', error);
    throw error; // Re-throw so caller knows initialization failed
  }
}

function matchTransaction(description: string, amount: number): { category: string; confidence: number } {
  const descLower = description.toLowerCase().trim();
  for (const rule of rules) {
    if (rule.regex.test(descLower)) {
      return { category: rule.category, confidence: rule.confidence };
    }
  }
  // Fallback: use amount sign
  if (amount >= 0) {
    return { category: 'Other Income', confidence: 0.5 };
  } else {
    return { category: 'Other Expense', confidence: 0.5 };
  }
}

function inferType(category: string): string {
  const meta = categoryMap[category];
  if (!meta) return 'Expense';

  const sub = meta.sub_category || '';
  const flow = meta.flow_type;

  // Explicit COGS-style categories
  if (category === 'Cost of Goods Sold (COGS)' || sub.includes('Variable Cost – COGS')) {
    return 'COGS';
  }

  // Income categories: any inflow-style category
  if (flow === 'Inflow') {
    return 'Income';
  }

  // Everything else treated as operating Expense
  return 'Expense';
}

function inferBehavior(type: string, category: string): string {
  if (type === 'Income' || type === 'COGS') {
    return '';
  }

  const meta = categoryMap[category];
  if (!meta) return 'Fixed';

  const sub = meta.sub_category || '';

  if (sub.includes('Fixed Cost')) {
    return 'Fixed';
  }
  if (sub.includes('Variable Cost')) {
    return 'Variable';
  }
  if (sub.includes('Capex') || sub.includes('One-time')) {
    return 'Capex';
  }

  // Default to Fixed
  return 'Fixed';
}

export async function categorize(transactions: Transaction[]): Promise<CategorizedTransaction[]> {
  console.log(`📊 Starting categorization of ${transactions.length} transactions...`);
  
  try {
    await initRules();
  } catch (error) {
    console.error('Failed to initialize rules:', error);
    throw new Error('Failed to load categorization rules. Please refresh the page.');
  }

  if (rules.length === 0) {
    throw new Error('No categorization rules loaded');
  }

  const categorized = await Promise.all(
    transactions.map(async (tx) => {
      let { category, confidence } = matchTransaction(tx.Description, tx.Amount);
      let source: string = 'rules';
      let categoryValid: boolean = true;
      let overrideType: string | undefined;
      let overrideBehavior: string | undefined;

      // If the regex-based categorization is low confidence, fall back to the Groq API.
      if (shouldUseFallback(confidence)) {
        try {
          const fallback = await fallbackCategorize(tx.Description, tx.Amount);
          category = fallback.category;
          confidence = fallback.confidence;
          overrideType = fallback.type;
          overrideBehavior = fallback.behavior;
          source = fallback.source || 'groq';
          categoryValid = typeof fallback.category_valid === 'boolean' ? fallback.category_valid : true;
        } catch (error) {
          console.warn('Groq fallback categorization failed:', error);
        }
      }

      const flowType = tx.Amount >= 0 ? 'Inflow' : 'Outflow';
      const meta = categoryMap[category] || {};
      const subCategory = meta.sub_category || '';
      const kpiSection = meta.kpi_section || '';
      const excludeFromPL = meta.exclude_from_pl ? 'YES' : 'NO';
      const categoryColor = meta.color || '888780';
      const type = overrideType ?? inferType(category);
      const behavior = overrideBehavior ?? inferBehavior(type, category);

      return {
        ...tx,
        Category: category,
        Confidence: confidence,
        'Flow Type': flowType,
        'Sub-category': subCategory,
        'KPI Section': kpiSection,
        'Exclude from P&L': excludeFromPL,
        'Category Color': categoryColor,
        Type: type,
        Behavior: behavior,
        Source: source,
        CategoryValid: categoryValid,
      };
    })
  );

  console.log(`✓ Successfully categorized ${categorized.length} transactions`);
  return categorized;
}

export function getCategoryList(): string[] {
  return Object.keys(categoryMap);
}