// groqFallback.ts — Fallback categorization using Groq API via Firebase Functions

export interface GroqFallbackResult {
  category: string;
  confidence: number;
  reasoning: string;
  type?: string;
  behavior?: string;
  source?: string;
  category_valid?: boolean;
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export async function fallbackCategorize(description: string, amount: number): Promise<GroqFallbackResult> {
  const payload = { description, amount };
  const endpoint = `${BASE_URL}/groq-fallback`;

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const json = await resp.json();

    if (!resp.ok) {
      throw new Error(json?.error || `HTTP ${resp.status}`);
    }

    return {
      category: json.category || (amount >= 0 ? 'Other Income' : 'Other Expense'),
      confidence: typeof json.confidence === 'number' ? json.confidence : 0.5,
      reasoning: json.reasoning || 'Groq fallback response',
      type: json.type,
      behavior: json.behavior,
      source: json.source || 'groq',
      category_valid: typeof json.category_valid === 'boolean' ? json.category_valid : true,
    };
  } catch (error) {
    console.warn('Groq fallback failed, using simple heuristic', error);
    return {
      category: amount >= 0 ? 'Other Income' : 'Other Expense',
      confidence: 0.3,
      reasoning: `Fallback error: ${error instanceof Error ? error.message : String(error)}`,
      source: 'groq',
      category_valid: false,
    };
  }
}

// Function to integrate with categorizer.ts
export function shouldUseFallback(confidence: number): boolean {
  // Use Groq for transactions where the rule-based confidence is low.
  // Adjust this threshold as needed based on your confidence expectations.
  return confidence < 0.8;
}
