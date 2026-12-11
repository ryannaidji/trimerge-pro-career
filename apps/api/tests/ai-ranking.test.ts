// AI ranking (Gerri request #2): provider config, JSON parsing, adapters and routes.
// The LLM SDKs are mocked: these tests never call a real API. Author: Ryan Naidji
import request from 'supertest';

const openAiCreate = jest.fn();
const claudeCreate = jest.fn();
const claudeBetaCreate = jest.fn();

jest.mock('openai', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ chat: { completions: { create: openAiCreate } } })),
}));
jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ messages: { create: claudeCreate }, beta: { messages: { create: claudeBetaCreate } } })),
}));

import app from '../src/app';
import { extractJson, generateJson, getLlmConfig } from '../src/modules/ai-matching/llm-client';
import { isAiMatchingAvailable } from '../src/modules/ai-matching/ai-match.service';
import { enqueueAiEvaluations } from '../src/modules/ai-matching/ai-ranking.service';
import { aiRankingQuerySchema, employerPipelineQuerySchema } from '../src/modules/applications/application.schemas';
import { signTestToken } from './helpers/token';

const SAVED_ENV = { ...process.env };
// Record ids are UUIDs (PostgreSQL)
const JOB_ID = '00000000-0000-4000-8000-000000000001';
afterEach(() => {
  process.env = { ...SAVED_ENV };
});

describe('LLM provider config', () => {
  it('defaults to Groq and needs a key', () => {
    const config = getLlmConfig({});
    expect(config).toMatchObject({ provider: 'groq', baseURL: 'https://api.groq.com/openai/v1', configured: false });
    expect(getLlmConfig({ LLM_API_KEY: 'k' }).configured).toBe(true);
  });

  it('switches provider with LLM_PROVIDER, and LLM_MODEL / LLM_BASE_URL override the defaults', () => {
    expect(getLlmConfig({ LLM_PROVIDER: 'ollama' })).toMatchObject({ baseURL: 'http://localhost:11434/v1', configured: true });
    expect(getLlmConfig({ LLM_PROVIDER: 'anthropic', LLM_API_KEY: 'k' })).toMatchObject({ model: 'claude-opus-5-5', configured: true });
    expect(getLlmConfig({ LLM_PROVIDER: 'custom', LLM_BASE_URL: 'http://llm:8000/v1', LLM_MODEL: 'm' })).toMatchObject({ configured: true, model: 'm' });
    expect(getLlmConfig({ LLM_PROVIDER: 'custom' }).configured).toBe(false);
  });

  it('still reads OPENAI_API_KEY for the openai provider', () => {
    expect(getLlmConfig({ LLM_PROVIDER: 'openai', OPENAI_API_KEY: 'k' }).configured).toBe(true);
  });

  it('is off unless AI_MATCHING_ENABLED=true, even with a key', () => {
    process.env.LLM_API_KEY = 'k';
    delete process.env.AI_MATCHING_ENABLED;
    expect(isAiMatchingAvailable()).toBe(false);
    process.env.AI_MATCHING_ENABLED = 'true';
    expect(isAiMatchingAvailable()).toBe(true);
  });

  it('queues nothing when AI matching is off', () => {
    delete process.env.AI_MATCHING_ENABLED;
    expect(enqueueAiEvaluations(['a', 'b'])).toBe(0);
  });
});

describe('JSON extraction', () => {
  it('reads plain JSON, fenced JSON and JSON with text around it', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(extractJson('Here you go: {"a":3} Hope it helps')).toEqual({ a: 3 });
  });

  it('rejects answers without JSON', () => {
    expect(() => extractJson('no json here')).toThrow('did not return JSON');
    expect(() => extractJson('{not json}')).toThrow('invalid JSON');
  });
});

describe('LLM adapters (mocked)', () => {
  it('OpenAI-compatible providers use JSON mode', async () => {
    openAiCreate.mockResolvedValueOnce({ choices: [{ message: { content: '{"overallScore":80}' } }] });
    const result = await generateJson('prompt', {}, getLlmConfig({ LLM_PROVIDER: 'groq', LLM_API_KEY: 'k' }));
    expect(result).toEqual({ overallScore: 80 });
    expect(openAiCreate).toHaveBeenCalledWith(expect.objectContaining({ model: 'llama-3.3-70b-versatile', response_format: { type: 'json_object' } }));
  });

  it('Claude uses structured outputs and refusal fallbacks on the newest models', async () => {
    claudeBetaCreate.mockResolvedValueOnce({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"overallScore":70}' }] });
    const schema = { type: 'object' };
    const result = await generateJson('prompt', schema, getLlmConfig({ LLM_PROVIDER: 'anthropic', LLM_API_KEY: 'k' }));
    expect(result).toEqual({ overallScore: 70 });
    expect(claudeBetaCreate).toHaveBeenCalledWith(expect.objectContaining({
      model: 'claude-opus-5-5',
      output_config: { format: { type: 'json_schema', schema } },
      fallbacks: 'default',
    }));
  });

  it('Claude models without fallbacks use the regular endpoint; refusals become errors', async () => {
    claudeCreate.mockResolvedValueOnce({ stop_reason: 'refusal', content: [] });
    await expect(generateJson('p', {}, getLlmConfig({ LLM_PROVIDER: 'anthropic', LLM_API_KEY: 'k', LLM_MODEL: 'claude-haiku-5-5' })))
      .rejects.toThrow('declined');
    expect(claudeCreate).toHaveBeenCalled();
  });

  it('refuses to call an unconfigured provider', async () => {
    await expect(generateJson('p', {}, getLlmConfig({}))).rejects.toThrow('not configured');
    expect(openAiCreate).not.toHaveBeenCalled();
  });
});

describe('AI ranking queries and routes', () => {
  it('validates the ranking query and accepts the AI sort on the candidates list', () => {
    expect(aiRankingQuerySchema.parse({ jobId: JOB_ID })).toMatchObject({ limit: 10 });
    expect(aiRankingQuerySchema.safeParse({ jobId: 'x' }).success).toBe(false);
    expect(aiRankingQuerySchema.safeParse({ jobId: 'a'.repeat(24) }).success).toBe(false); // old MongoDB id
    expect(aiRankingQuerySchema.safeParse({ jobId: JOB_ID, limit: '500' }).success).toBe(false);
    expect(employerPipelineQuerySchema.parse({ sort: 'ai' }).sort).toBe('ai');
  });

  it('requires an employer', async () => {
    expect((await request(app).get(`/api/v1/applications/employer/ai-ranking?jobId=${JOB_ID}`)).status).toBe(401);
    const talent = signTestToken({ userId: 'talent-id', email: 'talent@test.com', accountType: 'TALENT' });
    const res = await request(app)
      .post('/api/v1/applications/employer/ai-ranking')
      .set('Authorization', `Bearer ${talent}`)
      .send({ jobId: JOB_ID });
    expect(res.status).toBe(403);
  });

  it('rejects an invalid job id before touching the database', async () => {
    const employer = signTestToken({ userId: 'employer-id', email: 'employer@test.com', accountType: 'EMPLOYER' });
    const get = await request(app).get('/api/v1/applications/employer/ai-ranking?jobId=nope').set('Authorization', `Bearer ${employer}`);
    expect(get.status).toBe(400);
    const post = await request(app).post('/api/v1/applications/employer/ai-ranking').set('Authorization', `Bearer ${employer}`).send({});
    expect(post.status).toBe(400);
  });
});
