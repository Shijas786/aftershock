---
title: Models
description: Supported SubQ model IDs and what each one accepts.
---

Pass the model ID in the `model` field. IDs are case-sensitive. To list the IDs
available to your API key, use the [Models API](/endpoints/models-api/).

Each model has a versioned ID and a `-latest` alias. The alias points to the
newest version of that model and moves when a new version is released. Use the
versioned ID to stay on one version.

## SubQ Snap 1.3

The default Decision model for fast, structured decisions.

- Model ID: `subq-snap-1.3`
- Alias: `subq-snap-latest`
- Endpoint: [Decisions](/endpoints/decisions-api/)
- Modalities: Text (input and output), Image (input only)
- Context window: 384K tokens
- Features: [Images](/using-the-api/documents-and-images/#images)
- Pricing: Text input (Free), Image input (Free), Output (Free)

## SubQ Savant 1.4

The long-context model for text generation. It reads up to 4M tokens in one
request and reasons before it answers.

Savant is available in preview. The [Models API](/endpoints/models-api/) lists
the models your API key can use.

Savant is also on Vercel AI Gateway as `subquadratic/subq-savant-1.4`. See
[Use Savant on Vercel AI Gateway](/cookbook/integrations/vercel-ai-gateway/).

- Model ID: `subq-savant-1.4`
- Alias: `subq-savant-latest`
- Status: Preview
- Endpoint: [Chat Completions](/endpoints/chat-completions-api/), [Responses](/endpoints/responses-api/)
- Modalities: Text (input and output), Image (input only)
- Context window: 4M tokens
- Features: [Reasoning](/endpoints/chat-completions-api/#reasoning-effort), [Files](/using-the-api/file-inputs/), [Images](/using-the-api/file-inputs/#format-support), [Function calling](/using-the-api/function-calling/), [Structured outputs](/using-the-api/structured-outputs/)
- Pricing: Text input (Free), Image input (Free), Cached input (Free), Output (Free)

Rates are the same at any prompt length.

- **Reasoning bills as output.** Reasoning tokens are part of
  `completion_tokens`. See [Reasoning effort](/endpoints/chat-completions-api/#reasoning-effort).
- **Cached input bills at the cached rate.** `usage.prompt_tokens_details.cached_tokens`
  reports how many input tokens were served from cache. See
  [Usage fields](/endpoints/chat-completions-api/#usage-fields). To get more
  cache hits in a multi-turn session, send the same `prompt_cache_key` (or
  `x-session-id` header) on every turn.

Reading a 1M-token contract set and returning 2,000 output tokens, reasoning
included, costs the input price once plus 0.2% of the output price.

### Defaults and restrictions

Savant always reasons before it answers and always samples at temperature `1`.

| Setting     | Default              | What you can send                                                                     |
| ----------- | -------------------- | ------------------------------------------------------------------------------------- |
| Reasoning   | On, at `high` effort | `low`, `high`, or `max` effort. Reasoning cannot be turned off: `none` returns `400`. |
| Temperature | `1`                  | Omit it or send `1`. Chat Completions returns `400` for any other value.              |

See [Restricted parameters](/endpoints/chat-completions-api/#restricted-parameters)
for every restricted parameter and the error it returns, and
[Reasoning effort](/endpoints/chat-completions-api/#reasoning-effort) for
choosing an effort.

## Deprecated models

A deprecated model ID works as before until its shutdown date. Update your
requests to the recommended replacement, or to its `-latest` alias, before
then.

| Deprecated model    | Shutdown date     | Recommended replacement |
| ------------------- | ----------------- | ----------------------- |
| `subq-snap-1.2`     | December 7, 2026  | `subq-snap-1.3`         |
| `subq-preview`      | November 25, 2026 | `subq-savant-1.4`       |
| `subq-1p2-medium`   | November 25, 2026 | `subq-savant-1.4`       |
| `subq-snap-1.1`     | November 11, 2026 | `subq-snap-1.3`         |
| `subq-snap-preview` | November 11, 2026 | `subq-snap-1.3`         |
