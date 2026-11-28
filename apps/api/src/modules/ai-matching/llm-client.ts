// Provider-agnostic LLM client for AI matching (Gerri request #2: AI match score and top resumes).
// The provider is chosen in the environment, so switching LLM is a config change, not a code change:
//   LLM_PROVIDER = groq (default, free tier for tests) | ollama | openrouter | openai | anthropic | custom
//   LLM_API_KEY  = the provider's key (not needed for ollama)
//   LLM_MODEL    = optional, overrides the provider's default model
//   LLM_BASE_URL = optional, overrides the provider's default URL (required for "custom")
// Groq, Ollama, OpenRouter, OpenAI and "custom" speak the OpenAI Chat Completions format and share one
// adapter (the openai SDK with a different base URL). Anthropic (Claude) uses its own SDK.
// Author: Ryan Naidji
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

export type LlmProvider = 'groq' | 'ollama' | 'openrouter' | 'openai' | 'anthropic' | 'custom';

type ProviderPreset = {
  baseURL?: string;
  model: string;
  /** Ollama runs locally and needs no key */
  needsKey: boolean;
  /** Pause between two calls, to stay under free-tier rate limits */
  minIntervalMs: number;
};

// Default models are a starting point: providers retire models, so check their model list and set
// LLM_MODEL if a default stops working (the error is saved on the application as aiError).
const PRESETS: Record<LlmProvider, ProviderPreset> = {
  groq: { baseURL: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', needsKey: true, minIntervalMs: 3000 },
  ollama: { baseURL: 'http://localhost:11434/v1', model: 'qwen2.5:7b', needsKey: false, minIntervalMs: 0 },
  openrouter: { baseURL: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free', needsKey: true, minIntervalMs: 3000 },
  openai: { baseURL: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', needsKey: true, minIntervalMs: 0 },
  anthropic: { model: 'claude-opus-5-5', needsKey: true, minIntervalMs: 0 },
  custom: { model: '', needsKey: false, minIntervalMs: 0 },
};

const PROVIDERS = Object.keys(PRESETS) as LlmProvider[];

// Claude models that support server-side refusal fallbacks (beta)
const CLAUDE_FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);

export type LlmConfig = {
  provider: LlmProvider;
  model: string;
  baseURL?: string;
  apiKey?: string;
  minIntervalMs: number;
  /** Provider, model and (if needed) key are all set */
  configured: boolean;
};

/** Read the LLM settings from the environment (read on every call so tests can change them). */
export function getLlmConfig(env: NodeJS.ProcessEnv = process.env): LlmConfig {
  const raw = (env.LLM_PROVIDER || 'groq').trim().toLowerCase();
  const provider = (PROVIDERS as string[]).includes(raw) ? (raw as LlmProvider) : 'groq';
  const preset = PRESETS[provider];
  // OPENAI_API_KEY / OPENAI_MODEL are still read for the openai provider (older .env files)
  const apiKey = env.LLM_API_KEY || (provider === 'openai' ? env.OPENAI_API_KEY : undefined) || undefined;
  const model = env.LLM_MODEL || (provider === 'openai' ? env.OPENAI_MODEL : undefined) || preset.model;
  const baseURL = env.LLM_BASE_URL || preset.baseURL;
  const minIntervalMs = env.LLM_MIN_INTERVAL_MS ? Number(env.LLM_MIN_INTERVAL_MS) || 0 : preset.minIntervalMs;
  const configured = Boolean(model) && (provider === 'anthropic' || Boolean(baseURL)) && (!preset.needsKey || Boolean(apiKey));
  return { provider, model, baseURL, apiKey, minIntervalMs, configured };
}

/** Short label shown to recruiters and stored with each evaluation, e.g. "groq:llama-3.3-70b-versatile". */
export const llmLabel = (config: LlmConfig = getLlmConfig()) => `${config.provider}:${config.model}`;

export class LlmError extends Error {}

/**
 * Pull the JSON object out of a model reply. Models without strict JSON mode sometimes wrap it in a
 * ```json fence or add a sentence around it.
 */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) throw new LlmError('The model did not return JSON');
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      throw new LlmError('The model returned invalid JSON');
    }
  }
}

// Clients are cached per configuration (key, URL, provider)
const clients = new Map<string, OpenAI | Anthropic>();
function client<T extends OpenAI | Anthropic>(config: LlmConfig, create: () => T): T {
  const key = `${config.provider}|${config.baseURL}|${config.apiKey}`;
  if (!clients.has(key)) clients.set(key, create());
  return clients.get(key) as T;
}

const SYSTEM_PROMPT =
  'You are a careful recruiting assistant. Reply with one JSON object only, matching the requested format. No text outside the JSON.';

async function openAiCompatible(config: LlmConfig, prompt: string): Promise<string> {
  const openai = client(config, () => new OpenAI({
    apiKey: config.apiKey || 'not-needed',
    baseURL: config.baseURL,
    // Free tiers answer 429 when busy; the SDK waits (retry-after) and retries
    maxRetries: 5,
    timeout: 180_000,
  }));
  const completion = await openai.chat.completions.create({
    model: config.model,
    temperature: 0.2,
    // JSON mode: supported by Groq, Ollama, OpenAI and most OpenRouter models
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ],
  });
  const text = completion.choices[0]?.message?.content;
  if (!text) throw new LlmError('The model returned an empty answer');
  return text;
}

async function claude(config: LlmConfig, prompt: string, schema: Record<string, unknown>): Promise<string> {
  const anthropic = client(config, () => new Anthropic({ apiKey: config.apiKey, maxRetries: 4 }));
  const params = {
    model: config.model,
    max_tokens: 16000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user' as const, content: prompt }],
    // Structured outputs: the reply is guaranteed to match the schema
    output_config: { format: { type: 'json_schema' as const, schema } },
  };
  // On the newest models, a refused request is re-run on a fallback model (server-side, beta)
  const message = CLAUDE_FALLBACK_MODELS.has(config.model)
    ? await anthropic.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    : await anthropic.messages.create(params);
  if (message.stop_reason === 'refusal') throw new LlmError('The model declined to evaluate this application');
  if (message.stop_reason === 'max_tokens') throw new LlmError('The model answer was cut off (max_tokens)');
  const text = message.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('');
  if (!text) throw new LlmError('The model returned an empty answer');
  return text;
}

/**
 * Send the prompt and return the parsed JSON object.
 * `schema` is a JSON Schema of the expected answer: enforced by Claude (structured outputs); for
 * OpenAI-compatible providers the prompt describes the format and JSON mode is used.
 */
export async function generateJson(prompt: string, schema: Record<string, unknown>, config: LlmConfig = getLlmConfig()) {
  if (!config.configured) throw new LlmError(`LLM provider "${config.provider}" is not configured`);
  const text = config.provider === 'anthropic'
    ? await claude(config, prompt, schema)
    : await openAiCompatible(config, prompt);
  return extractJson(text);
}
