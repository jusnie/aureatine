# Aureatine AI — Google Gemini

## Current provider: Google Gemini (replaces Groq)
`api/chat.js` calls the Gemini API at `https://generativelanguage.googleapis.com/v1beta/models/<model>:streamGenerateContent?alt=sse` (or `:generateContent` for the non-streaming path). The key travels in the `x-goog-api-key` header, never in the URL. The frontend sends `provider: 'gemini'`; requests that still say `groq` or `nvidia` are rejected so users re-consent to Google processing.

Vercel project → Settings → Environment Variables:
- Add `GEMINI_API_KEY` (Sensitive, Production). It must be the real Google AI Studio API key.
- Optional: `GEMINI_MODEL`. Server default is `gemini-3.8-flash`. `gemini-3.5-flash-lite` is the cheaper stable alternative.
- Optional: `GEMINI_THINKING_LEVEL` (`low`/`medium`/`high`/`minimal`). Flash 3.x thinks for a variable amount of time before answering, which surfaced as an occasional 50s wait on a one-line question; `low` was set in production for that reason. Unset sends no `thinkingConfig` at all.
- Optional: `GEMINI_FALLBACK_MODEL`, default `gemini-3.5-flash-lite`. Gemini Flash answers `503 UNAVAILABLE` under demand spikes, so the single retry runs on this second model instead of repeating the overloaded one. Non-overload rejections (400/403/404) are returned immediately and do not consume the retry.
- Keep `CHAT_ENABLED=true`.
- Remove `GROQ_API_KEY`, `GROQ_MODEL`, `NVIDIA_API_KEY` and `NVIDIA_MODEL` once Gemini is working.
- Redeploy so the new `api/chat.js` and frontend go live. Saving variables alone does not switch providers.

Check: open `/api/chat` in a browser. It should show `"provider":"gemini"` and `"available":true`. That only checks the key is set, not that Gemini accepts it.

Notes on Gemini specifics:
- Message history is sent as `contents` with roles `user` / `model`; the system prompt is `systemInstruction`.
- `STOP` and `MAX_TOKENS` are normal finishes; `SAFETY`, `RECITATION`, `BLOCKLIST`, `PROHIBITED_CONTENT` and `SPII` are treated as refusals, and a blocked prompt arrives as `promptFeedback.blockReason`.
- Thought summaries (`parts[].thought === true`) are filtered out server-side and never streamed to the page.
- `MAX_TOKENS` is reported to the browser as `truncated`, the same way the earlier `length` finish reason was.

Production configuration (Vercel, Production target only — no VITE_ prefix):

| Key | Value | Why |
| --- | --- | --- |
| `GEMINI_API_KEY` | (sensitive) | Google AI Studio key. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | `gemini-3.8-flash` returned 503 UNAVAILABLE under demand spikes and produced intermittent 50s waits. Flash Lite answered every smoke run. |
| `GEMINI_FALLBACK_MODEL` | `gemini-3.8-flash` | Used when Lite is overloaded, so the retry buys a different queue. |
| `GEMINI_THINKING_LEVEL` | `low` | Caps thinking time on a chat UI that should answer in seconds. |
| `CHAT_ENABLED` | `true` | Existing flag. |

Smoke result on 2026-12-20: three consecutive live runs of the production endpoint returned HTTP 200 with incremental deltas and a completed stream, plus a 200 on the JSON path and a 400 for a stale `provider` value. `GROQ_API_KEY` was removed after those runs.

Terms: https://ai.google.dev/gemini-api/terms . Review them before public launch.

`node checks/gemini-api.mjs` exercises the provider contract with mocked transport: offline and available states, stale-provider rejection, origin checks, model override and id validation, thought filtering, history roles, streaming deltas, refusal, truncation, sanitized provider errors and throttling. It is not a live model call. `checks/chat-api.mjs` and `checks/nvidia-api.mjs` describe the retired NVIDIA/Groq providers and are kept as history.

The Groq and NVIDIA notes below are kept for history.

## Previous provider: Groq (historical)
`api/chat.js` now calls Groq's OpenAI-compatible endpoint `https://api.groq.com/openai/v1/chat/completions`. The frontend sends `provider: 'groq'`, and requests that still say `nvidia` are rejected so users re-consent to Groq processing.

Vercel project → Settings → Environment Variables:
- Add `GROQ_API_KEY` (Sensitive, Production). It must be the real Groq secret key.
- Optional: `GROQ_MODEL`. Default is `openai/gpt-oss-20b`. Other production options listed by Groq include `openai/gpt-oss-120b` and `qwen/qwen3.8-27b`.
- Keep `CHAT_ENABLED=true`.
- Remove `NVIDIA_API_KEY` and `NVIDIA_MODEL` once Groq is working.
- Redeploy so the new `api/chat.js` and frontend go live. Saving variables alone does not switch providers.

Check: open `/api/chat` in a browser. It should show `"provider":"groq"` and `"available":true`. That only checks the key is set, not that Groq accepts it.

Terms: https://groq.com/terms-of-use . Review them before public launch.

The NVIDIA notes below are kept for history.

## Previous provider: NVIDIA-hosted GLM (historical)

## Current provider
The server is configured for `z-ai/glm-5.3-flash`, exactly as shown in the owner's NVIDIA Build screenshot, using `https://integrate.api.nvidia.com/v1/chat/completions` (OpenAI-compatible request shape; no OpenAI account/key required). This replaces Gemini; there is no silent Gemini fallback.

The model configuration comes from the owner’s NVIDIA screenshot. Real requests on the deployed NVIDIA backend have succeeded, including two-turn conversations, but intermittent timeouts also occurred. Those successes do not establish reliable latency, quotas or production licensing rights.

## Activate on hosting
1. Deploy the updated frontend AND `api/chat.js` to a host that runs the API, such as the existing Vercel project.
2. In the project's server environment settings, add `NVIDIA_API_KEY` with the actual secret API key generated by NVIDIA. A key ID or key name is NOT the secret. Enter it directly in the hosting dashboard; do not paste it into chat, commit it or add a `VITE_` prefix.
3. Set `NVIDIA_MODEL=z-ai/glm-5.3-flash` and `CHAT_ENABLED=true`. The model is also the server default.
4. Keep the public flag `VITE_CHAT_ENABLED=true` and redeploy. Remove the obsolete `GEMINI_API_KEY`/`GEMINI_MODEL` variables from this app when no longer needed.
5. Open the deployed site, refresh, confirm adult access, then agree to NVIDIA processing before a test message. Check the user's NVIDIA account for model access/quotas if the backend reports a provider error. GET `/api/chat` reports configured availability, not a provider health test.

The assistant has not installed or accessed the NVIDIA secret. Benign live requests have been made through the website API to check deployments. Do not commit real keys to `.env.example`; it contains placeholders only. Local Vite supports the same server-only variables, but local credentials should be entered only through a secure facility on the owner's device.

## Existing behavior retained
- Aureatine AI branding and chat layout, immediate shortcut submission, session-only messages, stop/clear controls and reduced motion.
- Adult-only access remains a product choice; changing provider does not enable minors. Calculator accepts the existing 18–75 range and keeps editable-age validation.
- Calculator math runs locally; optional AI explanations require separate consent and server-side recalculation. Browser-supplied targets are not trusted.
- No account/balance access or point-awarding tools. No chat persistence or intentional prompt logging in this app. NVIDIA and hosting infrastructure have their own processing policies; this does NOT claim zero provider retention.
- Same-origin check, size/message limits, six requests/minute best-effort per-process IP throttle and a 20-second upstream timeout. Serverless instances do not share this throttle; production needs appropriate platform abuse controls.
- New requests must declare the NVIDIA provider; old cached Gemini clients are rejected before forwarding, requiring a refresh and new consent. This is not identity/age assurance.
- Only final `choices[0].message.content` is returned. Reasoning metadata and think blocks are not displayed; empty answers show a retry error. Provider errors do not reveal secrets or raw response bodies.

## Terms and hosting
Review NVIDIA's applicable account/model terms and licenses before public launch, particularly whether the selected trial endpoint permits the intended production use. The model page describes prototyping; do not promise unrestricted or permanently free service.
Provider terms link: https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf
Model page from screenshot: https://build.nvidia.com/z-ai/glm-5.3-flash

GitHub Pages hosts the UI only and cannot run this server API; the calculator still works locally. Use the backend-capable deployment for chat. Set `CHAT_ENABLED=false` to disable the server, or `VITE_CHAT_ENABLED=false` plus rebuild to hide the AI page entry points and route.

The assistant lives on its own page at `/ai` (header item and mobile tab both link there). There is no floating launcher.

## Verification
`node checks/chat-api.mjs`, `node checks/nvidia-api.mjs` and `node checks/nutrition-v2.mjs` exercise mocked provider requests, consent/age/calculator checks, final-answer parsing and errors. Builds validate the UI. These are NOT live model responses or authorization tests.

## Current hosting choice: Vercel
The owner switched back to Vercel. `.env.production` now uses `/api/chat`; no Supabase Edge Function deployment is needed. Supabase remains the account/database provider, not the AI host. The previously prepared Edge Function files are optional unused artifacts and are not deployed by a Vercel build.

For a phone: open the Vercel Aureatine project → Settings → Environment Variables. Add `NVIDIA_API_KEY` as a Sensitive Production variable, set `NVIDIA_MODEL=z-ai/glm-5.3-flash`, and `CHAT_ENABLED=true`. If `VITE_CHAT_API_URL` already exists in the dashboard, remove its Supabase override or change it to `/api/chat`; hosting environment settings override the file. Never prefix the NVIDIA secret with VITE_.

IMPORTANT: deploy the updated NVIDIA source as well as saving settings. Redeploying the old Gemini source will not switch providers. This workspace has no authorized Vercel deployment connector, and no GitHub push or live Vercel deployment has been made. The current release ZIP contains the prepared source. After deployment, refresh the website and renew NVIDIA processing consent before testing.

Any NVIDIA secret previously stored in Supabase is unused by this Vercel setup. Remove that unused secret if you no longer need it there; do not change membership SQL. No API credential is included in the release ZIP.

## Streaming latency fix — prepared after deployment 91b6d61
The preceding NVIDIA version was successfully published to GitHub/Vercel and a live greeting returned HTTP 200. A later live one-sentence request timed out at approximately 20.28 seconds. These observations do not establish constant model latency or identify the provider-side cause.

This new, NOT-YET-PUBLISHED fix uses real SSE streaming for the Vercel frontend/backend. It forwards only final-answer content deltas, never reasoning metadata; a split-tag filter suppresses think/analysis blocks across chunk boundaries. No simulated typewriter animation remains. The UI batches paints at 40ms, preserves/labells incomplete answers, handles Stop/Clear, and retains JSON compatibility for an older backend. Stop/disconnect aborts the upstream request when the host delivers the response-close event.

Ordinary requests now have a 384-token output budget, calculator explanations 768; repetitive system instructions were reduced while retaining medical/privacy/age and calculation safeguards. Length-limited answers are explicitly marked rather than presented as complete. NVIDIA may spend time before producing its first answer token: streaming improves time-to-visible-text once answer tokens exist but cannot guarantee a fast first token or prevent provider load delays. No unsupported model-specific reasoning switch or automatic provider fallback was added. Existing 20-second upstream and 25-second client limits remain; no silent retry consumes extra quota.

`checks/chat-stream.mjs` proves incremental backend chunks are written before completion, with filtering, truncation, malformed/ended stream handling and abort propagation. `checks/chat-stream-browser.cjs` proves early browser display, no typewriter delay, Stop, partial-answer labels, clear behavior, JSON fallback and 320/390/1440 layouts using mocked streams. AI Slop targeted scan: 0 errors, 4 remaining warnings (semantic roles, keyboard handler and fixed provider URL); the fixed NVIDIA endpoint is retained intentionally to avoid forwarding secrets to arbitrary URLs.

The optional Supabase single-file adapter was regenerated for parity but remains a buffered JSON transport. The selected production hosting remains Vercel. Publish this new code and confirm the live GET `/api/chat` reports `streaming:true`, then measure a real request. The previous temporary GitHub token is not reused; no live deployment of this fix has been performed.

## Empty follow-up recovery — prepared, not deployed
A reported second-turn “provider returned no answer” error is an empty final-answer outcome, not proof of a broken conversation payload. A benign live two-turn test on the deployed version succeeded (first 7.85s, follow-up 6.72s), so that specific failure was not reproduced live.

The prepared server now makes at most one recovery request after a completed, empty final answer. Initial token limits remain 384/768; recovery allows 1536 tokens while retaining the same short-answer instructions, selected model and exact conversation history. Both attempts share the original 20-second abort/deadline; retry is skipped when fewer than four seconds remain. No reasoning content is shown or stored. This mitigates empty final answers but does not establish their upstream cause or guarantee uptime/latency. A token cap is a ceiling, not a target reply length.

No automatic retries for partial answers, interrupted streams, refusals/content filtering or provider HTTP errors. SSE starts only once; a failed second request remains a proper SSE error rather than trying to send JSON headers mid-stream. A second empty completion produces an honest error. The optional buffered Supabase adapter was regenerated, but Vercel `/api/chat` remains the active hosting choice.

Validation: `checks/chat-empty-retry.mjs` tests successful one-time recovery, two-turn history preservation, budgets, deadline/signal reuse, reasoning omission, exhausted retry, no retry after partial/interrupted/refused responses, retry HTTP errors and JSON compatibility. Existing API/provider/calculator/streaming/browser suites and both builds pass. AI Slop API scan: 0 errors, 1 warning for the intentionally fixed NVIDIA endpoint. No live deployment of recovery code was performed.


## Current prepared timeout and login repair — not deployed
Supersedes the earlier timeout figures above. Shared settings in `shared/chatTiming.js` give the NVIDIA request 50 seconds, Vercel `api/chat.js` a 60-second execution limit, and the browser a 65-second wait. The server has ten seconds of platform headroom and the browser waits beyond the platform limit to receive the outcome. These are upper limits, not a delay added to fast responses. Stop/Clear/unmount still abort promptly. Vercel acceptance and live performance of this new configuration require deployment verification.

One empty-completion recovery attempt still uses the original shared server deadline; it is skipped unless at least twelve seconds remain. There is no automatic retry for timeout, partial, interrupted, refused or HTTP-error responses. Neither model identity nor secret configuration changes. A provider that takes longer than fifty seconds can still fail. Shorter calculator instructions request under 100 words and preserve the server-supplied maintenance/protein estimates and safety rules; initial/recovery token ceilings remain unchanged.

Error copy distinguishes a real server timeout from a disconnected stream, and only refers to an incomplete answer above if answer text was actually received. Calculator errors continue to remind members that their local estimates remain available. Applied installed Impeccable clarification/craft guidance to these states while preserving the existing layout and Stop control; complete implementation and regression coverage follow the installed full-output guidance. No new illustrations, scripts or screenshots were introduced.

The pending login repair adds the existing verified public Supabase project settings to `.env.production`, so production no longer depends on an uncommitted `.env.local`. Build configuration fails clearly if required public values are missing. Never put service-role or NVIDIA secrets in any VITE_ variable. Existing blank/stale Vercel overrides must be removed or corrected before a fresh deployment.

Validation: `checks/chat-timing.mjs` covers timeout alignment, accurate pre/post-header errors, partial preservation and cleanup. `checks/chat-timing-browser.cjs` uses simulated time to verify a reply after 30 seconds succeeds and the browser aborts at 65 seconds with accurate no-answer/partial-answer messages. These are mock tests, not live NVIDIA latency measurements. Existing streaming, recovery, API, calculator, optional Supabase adapter and member-card browser checks pass. Targeted AI Slop: 0 errors, 4 warnings for existing semantic markup/fixed endpoint patterns. Prior fresh production build without local env verified the correct Supabase URL; public Auth settings returned HTTP200. No member sign-in was attempted.
