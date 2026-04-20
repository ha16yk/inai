// Gemini model configuration, pricing, and retry settings
// Update pricing here without redeployment.

export const GEMINI_CONFIG = {
  model: "gemini-2.5-flash",

  // Higher-quality model for deep-reasoning tasks (discover recommendations)
  researchModel: "gemini-2.5-pro",

  // Pricing per 1M tokens (USD) — update when Google changes rates
  pricing: {
    prompt_per_1m:     0.10,   // $0.10 / 1M input tokens
    completion_per_1m: 0.40,   // $0.40 / 1M output tokens
  },

  // Retry with exponential backoff
  retry: {
    maxAttempts: 3,
    baseDelayMs:  1_000,
    retryableCodes: [429, 500, 503],
  },

  // Recommendation cache TTL (ms)
  cacheTtlMs: 15 * 60 * 1_000, // 15 minutes

  // Generation settings
  generation: {
    temperature: 0.4,
    topP:        0.9,
    maxTokens:   2048,
  },
} as const;

export type GeminiModel = typeof GEMINI_CONFIG.model;
