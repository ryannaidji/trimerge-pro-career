# AI features and cost control

**Author:** Ryan Naidji · **Date:** 2026-11-03 · **Updated:** 2026-11-28 (AI ranking, swappable LLM)

TriMerge asked to keep costs at zero and not depend on OpenAI for now. Every "smart" feature
therefore has a free, rule-based version that works today, and an optional paid AI version that
stays off until it is approved.

| Feature | Free version (active) | Optional AI version | Switch |
|---|---|---|---|
| Resume → profile pre-fill (#34) | Rule-based extractor: email, phone, LinkedIn, headline, years of experience, ~120 sector skills, summary (`resumes/resume-profile-extractor.ts`) | Not needed for now | – |
| Candidate ↔ job matching (#33) and AI ranking (Gerri #2) | Skill-overlap score (Find candidates, `/dashboard/employer/job/:jobId/candidate-matches`) | LLM evaluation of each application, ranked in Candidates › AI ranking (`ai-matching/`) | `AI_MATCHING_ENABLED`, `LLM_PROVIDER`, `LLM_API_KEY` |
| Job description assistant (#40) | Template drafts by role family (cyber, cloud/infra, software, finance, project management, analysis, emergency management) + inclusive-language check (`web/app/util/jobDescriptionAssistant.ts`) | Could draft with an LLM later | – |
| Candidate search for recruiters (#41) | Keyword / skill / location ranking over active profiles, minimal data returned (`GET /api/v1/candidates/search`, page `/talent-search`) | Semantic (AI) search later | – |
| Help assistant (#35) | Offline FAQ with keyword matching (`web/app/components/ui/helpFaq.ts`) | Could call an LLM later behind the same `findAnswer` interface | – |

## Resume pre-fill (#34)

1. The candidate picks a resume on onboarding step 1.
2. The browser sends it to `POST /api/v1/resumes/parse` (candidates only). The file is checked
   (magic bytes), its text is extracted in memory with `pdf-parse` / `mammoth`, and **nothing is stored**.
3. The API returns suggestions. Only **empty** fields are filled (phone, job title, experience
   range, LinkedIn); skills and summary are pre-filled on step 2. A status message tells the
   candidate what was filled so they can check it.

Tested with a generated PDF: all 7 fields extracted correctly; 6 unit tests in
`tests/resume-extractor.test.ts`.

## AI ranking: top applicants for a job (Gerri request #2)

**Where:** employer portal › **Candidates › AI ranking** (`/employer/candidates?jobId=<id>&tab=ai`).
It sits next to "Manage candidates" (all applicants) and "Find candidates" (people from other jobs),
because it answers the same question for one job: *who should I review first?*

1. The recruiter picks a job and clicks **Score N applicants**. Only applicants without a current
   score are sent (new, failed, skipped, or scored before the job or the resume changed).
2. The API queues them and calls the LLM **one at a time**, in the background, with a pause
   between calls (`LLM_MIN_INTERVAL_MS`, 3 s by default on Groq and OpenRouter) to stay under free-tier
   rate limits. The page refreshes every 4 s while scoring runs.
3. The page shows **Top 5 / 10 / 20 / 50**, best first: % match, label (Strong / Good / Partial / Low),
   a two-sentence summary, required skills met (✓) and missing (✗), confidence, and the hiring stage.
   Applicants the AI could not score are listed with the reason (e.g. no readable resume).
4. Elsewhere: "Sort by: AI match (best first)" and a score badge in Manage candidates, and an
   **AI match** box (summary, strengths, points to check) on the candidate page.

API: `GET /api/v1/applications/employer/ai-ranking?jobId=&limit=` (reads stored scores, never calls the
LLM) and `POST /api/v1/applications/employer/ai-ranking` `{ jobId }` (queues scoring; 400 when AI is off).
Only the job's own employer can use them.

The resume text comes from the candidate profile (extracted when the resume is uploaded). The prompt
(`ai-match.prompt.ts`) includes the job, profile, cover letter and resume, excludes protected
characteristics, and asks for a fixed JSON answer.

## Choosing the LLM (switch by configuration)

`apps/api/src/modules/ai-matching/llm-client.ts` hides the provider. Changing LLM means changing
`apps/api/.env` and restarting the API; no code change.

| `LLM_PROVIDER` | Use | Key | Default model | Cost |
|---|---|---|---|---|
| `groq` (default) | Tests with fake resumes | `LLM_API_KEY` from console.groq.com | `llama-3.3-70b-versatile` | Free tier with rate limits |
| `ollama` | Local, private, slow on a small PC | none | `qwen2.5:7b` | Free |
| `openrouter` | Other free / paid models | `LLM_API_KEY` | `meta-llama/llama-3.3-70b-instruct:free` | Free models or paid |
| `openai` | OpenAI | `LLM_API_KEY` (or `OPENAI_API_KEY`) | `gpt-4.1-mini` | Paid |
| `anthropic` | Claude, likely production choice | `LLM_API_KEY` | `claude-opus-5-5` (set `LLM_MODEL=claude-haiku-5-5` for the cheapest option) | Paid |
| `custom` | Any OpenAI-compatible server | optional | set `LLM_MODEL` and `LLM_BASE_URL` | – |

- Groq, Ollama, OpenRouter, OpenAI and `custom` share one adapter (OpenAI Chat Completions format,
  JSON mode). Claude uses the Anthropic SDK with structured outputs, so its answer always matches the
  schema; on the newest Claude models a refused request is retried on a fallback model (server-side).
- Default models change over time: if a provider retires one, the error appears in "could not be
  scored", and `LLM_MODEL` fixes it.
- Every score is stored with the model that produced it (`aiModel`, e.g. `groq:llama-3.3-70b-versatile`).

**Test setup (Groq free tier, fake data only).** Free tiers may use the data you send, so never send
real candidates' resumes to them. In `apps/api/.env`:

```
AI_MATCHING_ENABLED=true
LLM_PROVIDER=groq
LLM_API_KEY=<your Groq key>
```

**Production.** Needs TriMerge's approval and TriMerge's own paid API account (e.g. Claude), the privacy
policy update and the bias review below.

## AI matching safeguards (#33)

- **Off by default** (`AI_MATCHING_ENABLED=false`): no LLM is called at all. When on but the provider is
  not configured (no key), matching is skipped instead of failing with a 500.
- **Started by the recruiter**: scoring runs from the AI ranking button. Scoring every new application
  automatically needs `AI_MATCHING_ON_APPLY=true`. Applying never waits for the AI.
- **Monthly cap**: `AI_MATCHING_MONTHLY_LIMIT` (default 500) counts evaluations this calendar month
  and skips further calls. With a paid provider, also set a hard spending limit in its dashboard.
- **Retry** returns a clear 400 when AI is disabled.
- **Advisory only**: the AI ranking and candidate pages state that scores are advisory and humans decide.
- **Tests never call an API**: `tests/ai-ranking*.test.ts` mock the LLM SDKs (in-memory PostgreSQL with PGlite for the end-to-end test).
- **Estimated cost if enabled** (`gpt-4.1-mini`, ~3k input + 500 output tokens per application):
  roughly $0.002 per application, so 500 applications ≈ $1/month. Prices change; check before enabling.

## Before enabling any paid AI

- Approval from TriMerge, plus an individual API key with a spending limit.
- Update the Privacy Policy (the "Resume Processing and Automated Tools" section already says it will be updated first).
- Review bias risk: AI scores must never auto-reject; keep the human decision.
