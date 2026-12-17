# SubQ API

> SubQ serves its models over an HTTP API at `https://api.subq.ai/v1`. SubQ Snap 1.3 (`subq-snap-1.3`, available to every account) is the default Decision model and returns typed decisions with probabilities from the Decisions API. SubQ Savant (`subq-savant-1.4`, preview) is a long-context model with a 4M-token context window that takes text and images and generates text behind OpenAI-compatible Chat Completions and Responses endpoints.

- Send `Authorization: Bearer <API key>` on every request. The examples read the key from the `SUBQ_API_KEY` environment variable.
- The Decisions API (`POST /v1/systemone`) has its own typed contract: noul (yes/no), choice, and score questions, with errors in a `detail` object. It is not OpenAI-compatible.
- Chat Completions and Responses are OpenAI-compatible. Use an OpenAI SDK with its base URL set to `https://api.subq.ai/v1`.
- SubQ Savant samples at temperature `1` and always reasons before it answers. On Chat Completions, omit `temperature` or send `1`, and do not send `reasoning_effort: "none"`: either returns `400` `unsupported_value`.
- Preview features are live and may change before general availability. `GET /v1/models` lists the models your key can use.
- Every link below is the page as Markdown. A page with a release stage starts with a `Status:` line.

## Get started

- [Quickstart](https://docs.subq.ai/markdown/index.md): Make your first SubQ API request, a decision with SubQ Snap or text with SubQ Savant.
- [Models](https://docs.subq.ai/markdown/using-the-api/models.md): Supported SubQ model IDs and what each one accepts.
- [Rate limits](https://docs.subq.ai/markdown/using-the-api/rate-limits.md): Default request and token limits for each model.
- [Data retention](https://docs.subq.ai/markdown/using-the-api/data-retention.md): How long SubQ stores prompts, completions, and conversation history.
- [Release notes](https://docs.subq.ai/markdown/using-the-api/release-notes.md): New SubQ models, API changes, and model retirements, newest first.
- [FAQ](https://docs.subq.ai/markdown/using-the-api/faq.md): Answers to common questions about account setup, models, pricing, rate limits, and data retention.
- [Support](https://docs.subq.ai/markdown/using-the-api/support.md): Get help with the SubQ API, billing, or your account.

## Coding agents (preview)

- [Use Savant in a coding agent](https://docs.subq.ai/markdown/cookbook/coding-agents.md): Use SubQ Savant as the model in OpenCode, VS Code, Codex, Claude Code, Hermes Agent, Pi, omp, Ghosty, ZCode, DeepSeek Harness, Conductor, T3 Code, iTerm2, and other coding agents.
- [Use Savant in OpenCode](https://docs.subq.ai/markdown/cookbook/coding-agents/opencode.md): Connect OpenCode to SubQ Savant with its built-in SubQ provider.
- [Use Savant in VS Code](https://docs.subq.ai/markdown/cookbook/coding-agents/vs-code.md): Use SubQ Savant as a custom model in GitHub Copilot Chat in VS Code.
- [Use Savant in Codex](https://docs.subq.ai/markdown/cookbook/coding-agents/codex.md): Add SubQ Savant as a model provider in the Codex CLI.
- [Use Savant in Claude Code](https://docs.subq.ai/markdown/cookbook/coding-agents/claude-code.md): Run Claude Code on SubQ Savant through claude-code-router or a LiteLLM proxy.
- [Use Savant in Hermes Agent](https://docs.subq.ai/markdown/cookbook/coding-agents/hermes-agent.md): Connect Hermes Agent to SubQ Savant through a custom endpoint.
- [Use Savant in Pi](https://docs.subq.ai/markdown/cookbook/coding-agents/pi.md): Add SubQ Savant as a custom provider in Pi.
- [Use Savant in omp](https://docs.subq.ai/markdown/cookbook/coding-agents/omp.md): Add SubQ Savant as a custom provider in omp.
- [Use Savant in Ghosty](https://docs.subq.ai/markdown/cookbook/coding-agents/ghosty.md): Add SubQ Savant as an OpenAI-compatible provider in Ghosty.
- [Use Savant in ZCode](https://docs.subq.ai/markdown/cookbook/coding-agents/zcode.md): Add SubQ Savant as a custom provider in the ZCode desktop app.
- [Use Savant in DeepSeek Harness](https://docs.subq.ai/markdown/cookbook/coding-agents/deepseek-harness.md): Add SubQ Savant as a custom model API in DeepSeek Harness Desktop.
- [Use Savant in Conductor](https://docs.subq.ai/markdown/cookbook/coding-agents/conductor.md): Run SubQ Savant in Conductor through Codex.
- [Use Savant in T3 Code](https://docs.subq.ai/markdown/cookbook/coding-agents/t3-code.md): Run SubQ Savant in T3 Code through OpenCode or Codex.
- [Use Savant in iTerm2](https://docs.subq.ai/markdown/cookbook/coding-agents/iterm2.md): Use SubQ Savant for AI chat and command drafting in iTerm2.

## SubQ Snap

- [Make a decision](https://docs.subq.ai/markdown/using-the-api/make-a-decision.md): Ask yes/no, choice, and score questions about text, and get typed answers with probabilities.
- [Documents and images](https://docs.subq.ai/markdown/using-the-api/documents-and-images.md): Ask SubQ Snap about a document's text, or about up to 16 images alongside it.

## SubQ Savant (preview)

- [Generate text](https://docs.subq.ai/markdown/using-the-api/generate-text.md): Generate text with SubQ Savant on Chat Completions or the Responses API.
- [Sending files](https://docs.subq.ai/markdown/using-the-api/file-inputs.md): Send documents inline as base64, or upload once and reference them by file_id on Chat Completions or Responses.
- [Structured outputs](https://docs.subq.ai/markdown/using-the-api/structured-outputs.md): Return JSON that matches your schema, from the Responses API or Chat Completions.
- [Function calling](https://docs.subq.ai/markdown/using-the-api/function-calling.md): Connect SubQ models to your application with OpenAI-compatible tools, on Chat Completions or the Responses API.

## Integrations

- [Use Savant on Vercel AI Gateway](https://docs.subq.ai/markdown/cookbook/integrations/vercel-ai-gateway.md): Call SubQ Savant through Vercel AI Gateway with the AI SDK or an OpenAI-compatible client.

## API reference

- [Decisions API](https://docs.subq.ai/markdown/endpoints/decisions-api.md): Turn text or structured state into typed decisions with probabilities and confidence.
- [Chat Completions API](https://docs.subq.ai/markdown/endpoints/chat-completions-api.md): Create OpenAI-compatible chat completions with SubQ. Preview.
- [Responses API](https://docs.subq.ai/markdown/endpoints/responses-api.md): Stateful inference with system instructions, web search, and server-managed conversation history. Preview.
- [Conversations API](https://docs.subq.ai/markdown/endpoints/conversations-api.md): Manage conversation history as a stored resource — create, retrieve, update, delete, and manage the items inside it. Preview.
- [Files API](https://docs.subq.ai/markdown/endpoints/files-api.md): Upload, list, retrieve, and delete org-scoped files for use with Chat Completions and Responses. Preview.
- [Models API](https://docs.subq.ai/markdown/endpoints/models-api.md): List the model IDs available to your API key.

## Optional

- [All pages in one file](https://docs.subq.ai/llms-full.txt): Every page above as Markdown, in this order.
