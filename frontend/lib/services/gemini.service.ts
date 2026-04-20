/**
 * Gemini API service wrapper.
 * - Retry with exponential backoff (max 3 attempts)
 * - Token counting & cost calculation
 * - Structured JSON response helper
 * - Never call this from client-side code — server-side only
 */

import { GoogleGenerativeAI, type GenerateContentResult } from "@google/generative-ai";
import { GEMINI_CONFIG } from "@/lib/config/gemini.config";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface GeminiCallResult {
  text:              string;
  promptTokens:      number;
  completionTokens:  number;
  totalTokens:       number;
  costUsd:           number;
  model:             string;
}

export interface GeminiCallOptions {
  systemPrompt?: string;
  temperature?:  number;
  maxTokens?:    number;
  /** Override the default model (e.g. GEMINI_CONFIG.researchModel for deep reasoning) */
  model?:        string;
}

// ── Singleton client ──────────────────────────────────────────────────────────

function getClient(): GoogleGenerativeAI {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  return new GoogleGenerativeAI(key);
}

// ── Cost calculation ──────────────────────────────────────────────────────────

export function calculateCost(promptTokens: number, completionTokens: number): number {
  const { pricing } = GEMINI_CONFIG;
  return (
    (promptTokens    / 1_000_000) * pricing.prompt_per_1m +
    (completionTokens / 1_000_000) * pricing.completion_per_1m
  );
}

// ── Retry helper ──────────────────────────────────────────────────────────────

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  const { maxAttempts, baseDelayMs, retryableCodes } = GEMINI_CONFIG.retry;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const code = (err as { status?: number })?.status ?? 0;
      const isRetryable = retryableCodes.includes(code as never);

      if (!isRetryable || attempt === maxAttempts) throw err;

      const delay = baseDelayMs * Math.pow(2, attempt - 1); // 1s, 2s, 4s
      await new Promise<void>((res) => setTimeout(res, delay));
    }
  }

  throw lastError;
}

// ── Core call ─────────────────────────────────────────────────────────────────

export async function geminiGenerate(
  userPrompt: string,
  opts: GeminiCallOptions = {},
): Promise<GeminiCallResult> {
  const client = getClient();
  const model  = client.getGenerativeModel({
    model: opts.model ?? GEMINI_CONFIG.model,
    systemInstruction: opts.systemPrompt,
    generationConfig: {
      temperature:     opts.temperature  ?? GEMINI_CONFIG.generation.temperature,
      topP:            GEMINI_CONFIG.generation.topP,
      maxOutputTokens: opts.maxTokens   ?? GEMINI_CONFIG.generation.maxTokens,
    },
  });

  const result: GenerateContentResult = await withRetry(() =>
    model.generateContent(userPrompt),
  );

  const response       = result.response;
  const text           = response.text();
  const usage          = response.usageMetadata;
  const promptTokens   = usage?.promptTokenCount      ?? 0;
  const completionTokens = usage?.candidatesTokenCount ?? 0;
  const totalTokens    = usage?.totalTokenCount        ?? promptTokens + completionTokens;
  const costUsd        = calculateCost(promptTokens, completionTokens);

  return {
    text,
    promptTokens,
    completionTokens,
    totalTokens,
    costUsd,
    model: opts.model ?? GEMINI_CONFIG.model,
  };
}

// ── JSON helper ───────────────────────────────────────────────────────────────

export async function geminiGenerateJSON<T>(
  userPrompt: string,
  opts: GeminiCallOptions = {},
): Promise<{ data: T; meta: Omit<GeminiCallResult, "text"> }> {
  const result = await geminiGenerate(userPrompt, opts);

  // Strip markdown fences if present
  const clean = result.text
    .replace(/^```(?:json)?\n?/i, "")
    .replace(/\n?```$/,           "")
    .trim();

  let data: T;
  try {
    data = JSON.parse(clean) as T;
  } catch {
    throw new Error(`Gemini returned non-JSON: ${clean.slice(0, 200)}`);
  }

  const { text: _, ...meta } = result;
  return { data, meta };
}
