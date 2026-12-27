# classify LLM (record category + self_harm + harm_others)

Only AI call in the app: Edge Function `supabase/functions/classify/index.ts` → OpenAI Responses API, `reasoning.effort: none`, `max_output_tokens: 80`, strict json_schema, `store: false`, 6 s timeout. App waits 5 s, then saves with the on-device keyword category. Model = `Deno.env.get("CLASSIFY_MODEL") ?? <code default>`.

## Model swap procedure
1. Check the current model's shutdown date (developers.openai.com/api/docs/deprecations) and the replacement's price.
2. Offline A/B before touching prod: a scratch script that extracts `INSTRUCTIONS` from index.ts (slice between ``INSTRUCTIONS = ` `` and `` `; ``, replace `\"` → `"`), rebuilds the same schema, reads `OPENAI_API_KEY` from `.env.local`, and calls both models over: `CASES` from `scripts/eval_classify.py` (exec the list), `scripts/harm_cases.json` (harm/trap/holdout_harm/holdout_trap), `scripts/safety_cases.json` (risk/safe). Outcome rule = eval_harm's: keyword hit OR self_harm → safety; harm_others → quiet; else celebrate. 8 threads, 2 runs per model. Also print avg `usage.input_tokens`, `cached_tokens`, `output_tokens`, and time a few calls for latency.
3. Ship only if the new model is ≥ old on every group (self_risk must stay 15/15, self_safe false positives not up).
4. Check secrets for a `CLASSIFY_MODEL` override, change the code default (comment why), `python3 scripts/sb_api.py deploy classify`, confirm version bumped.
5. Live: `python3 scripts/eval_harm.py` and `scripts/eval_classify.py` (each makes and deletes its own temp user). eval_harm prints per-line results; grep `^==|error` for the summary. A lone `error` row is an upstream/timeout blip (app falls back to keywords) — re-call that sentence directly a few times before calling it a regression.
6. Update DEV.md classify line (model, token counts, comparison numbers) + one STATUS line, commit those 3 paths, push. No app release, no key change needed.

## Cost math
Cost/call = in_tokens × in_price + out_tokens × out_price. Instructions are ~890 tokens (under OpenAI's 1024-token cache threshold → no cached discount; don't quote cache savings unless `cached_tokens` > 0), output ~25. Express to the user per record and per active user per month (records/day × 30), in 원.

## Apple Foundation Models / PCC as a replacement (researched)
- On-device `SystemLanguageModel` (3B; 20B on newest): free, offline, Korean supported, but only iPhone 15 Pro+ with Apple Intelligence on, iOS 26+; not on Android, web test page, or Expo Go (native build + an Expo module).
- Guardrails block self-harm/violence input; `permissiveContentTransformations` only applies to plain String output, NOT guided (structured) generation — exactly our safety sentences. Any adoption needs a real-device eval spike with the same case sets and server fallback on `guardrailViolation`/refusal.
- PCC model: no token cost for Small Business Program devs under 2M first-time downloads, entitlement application, iOS 27+, per-user daily quota, same device limits.
- Because Android/older iPhones still need the server path, the consent line 'OpenAI(미국)' stays either way. Savings are only the eligible-iPhone share of an already tiny cost → recommend keeping OpenAI until AI cost is material (tens of thousands of users).
