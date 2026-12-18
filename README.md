# Aftershock

**Change one line. See the fallout.**

Aftershock is a working release-impact simulator for maintainers of shared libraries. It answers: **if this library change ships, which downstream workflow breaks, with what input, and how was that proven?**

The project is aimed at the SubQ Contextmaxxing competition, especially Best Coding Application. It is deliberately evidence-first: static reachability, model prediction and independently observed execution are separate states. No AI outcome is fabricated when credentials are absent.

## What is implemented

- A Next.js App Router workspace with a dark dependency map built from fixture bindings, source files and explicit workflow routes.
- Two executable experiments:
  1. **Calendar duration release** — real pinned npm aliases for `date-fns` `2.28.0`, `2.29.1` and `2.29.2`.
  2. **Scheduling window boundary** — an original local SDK change in which `containsWindow` changes its upper endpoint from inclusive to exclusive.
- Twelve executable consumer workflows per experiment, including wrappers, regional or tenant policy indirection, protected callers, exception swallowing, equal endpoints, unused reachability and a path three dependency edges deep.
- A scrubbed subprocess runner using the same grading logic as the UI. Inputs are bounded key/value strings; no model-generated code is executed.
- Strict SubQ Savant Chat Completions integration for `subq-savant-1.4` with structured output validation, sealed prediction receipts, usage recording and independent verification.
- Offline benchmark infrastructure comparing mechanical reverse reachability with authorized live Savant methods; failed validation and ablation rows remain visible instead of being converted into passes.
- Exportable run evidence as JSON or Markdown.

## Current verified offline result

The offline runner, not a model, currently verifies:

| Experiment | Consumers | Actually affected | Unaffected in tested cases | Failure shape | Repair |
| --- | ---: | ---: | ---: | --- | --- |
| Calendar release | 12 | 6 | 6 | 5 exception cases, 1 silent wrong-value case | `date-fns@2.29.2` replay restores all tested baseline outputs |
| Scheduling boundary | 12 | 6 | 6 | 6 silent wrong-value cases | compatibility replay restores all tested baseline outputs |

The calendar result includes the documented reverse-ordered `intervalToDuration` regression in the pinned candidate release. The sample companies are synthetic fixtures; Aftershock does **not** claim real customer outages.

## Quick start

Requires Node.js 22 or newer.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. **Run analysis** starts a local replay without model predictions. The runner executes baseline, candidate and repair behavior for every documented fixture case.

Use **Play release timeline** or scrub between **Baseline**, **Candidate** and **Repair**. These stages replay the most recent observations without making network requests. The map and affected count follow the selected stage; **Comparison** evaluates the candidate. **Presentation mode** focuses on the current path and output; Escape returns to the workspace. **Inspect release change** shows excerpts from the installed library or scheduling source, and the source links open numbered files. Savant reviews are compared within the current experiment until reset, refresh or a change of experiment.

Select a workflow on the **Impact map** or in **Workflows**. Inspect the dependency path, switch test cases and compare the three outputs in **Execution evidence**. **Apply fix & retest** uses the isolated calendar migration or the scheduling compatibility replay. **Comparison** shows observed counts, static control scores and JSON/Markdown downloads. **Evidence** opens the full packet preview and Savant controls, including bounded retrieval, release files only, and withholding one configuration file from full context.

Useful commands:

```bash
npm test                  # Node test runner, offline
npm run typecheck         # strict TypeScript
npm run build             # production build
npm run benchmark:offline # writes reports/offline-sample.json and .md
npm run reproduce         # reproduce one selected consumer input
npm run benchmark:live -- --yes calendar-release   # explicit opt-in: four live Savant method runs
```

## Live Savant use

Create `.env.local` from `.env.example` and set `SUBQ_API_KEY` only on the server. Never use a `NEXT_PUBLIC_` variable.

A live review is intentionally explicit:

1. The UI or CLI asks for confirmation because API use can be billable.
2. Aftershock assembles the admissible evidence packet and records its SHA-256 digest.
3. A UI review makes **one** Chat Completions request to `https://api.subq.ai/v1/chat/completions` with model `subq-savant-1.4`. The explicit benchmark script runs one such request per evidence method and reports each separately.
4. The system prompt instructs Savant to use only the supplied pre-release evidence and return strict JSON.
5. The server validates completeness, consumer IDs, input fields, citation file IDs and line ranges, call-path steps and duplicate or missing assessments.
6. The exact validated prediction is written to `receipts/` **before** verification.
7. The runner executes the exact declarative inputs independently. Invalid or missed predictions remain visible and cannot be converted into passes.

Savant does not receive the verifier controls, the fixed release, this build prompt, generated reports, receipts, the official upstream repair discussion, expected labels or any file path containing oracle terms. The packet assembler rejects hidden credential-like material, binary files, symlink escapes and allowlist violations.

Authorized live API usage has now been recorded. In the final calendar trial, full-context Savant reached precision 1.00, recall 1.00 and exact-witness rate 5/6; removing the distant logistics policy dropped recall to 0.83 and exact witnesses to 1/6. In scheduling, bounded retrieval reached precision 1.00, recall 1.00 and exact-witness rate 6/6, while removing tenant policies dropped recall to 0.00. These are single stochastic trials, not proof of a general long-context advantage. Machine-readable rows are in `reports/live-benchmark-calendar-release.json` and `reports/live-benchmark-scheduling-window.json`; interpretation is in `BENCHMARK.md`.

## What Savant sees in one request

The full-context packet contains only allowlisted pre-release evidence:

- the baseline and candidate implementation of the changed API;
- the release manifest naming exact baseline/candidate package versions;
- executable consumer workflow source;
- shared calendar or scheduling wrappers;
- routing and tenant/regional policy files;
- the public input and canonical-output contract.

Files are deterministically sorted and include stable IDs, SHA-256 digests, UTF-8 byte counts and numbered lines. The Evidence tab previews the full packet's prefix, not a filtered review. Full mode does not silently truncate, chunk, retrieve or summarize; if a future corpus exceeds the available context, the run must fail explicitly or use a separately named smaller dataset.

## What the runner verifies

For each consumer and documented input case, the trusted fixture executes:

- baseline (`base`);
- candidate (`candidate`);
- repair compatibility behavior (`repaired`).

The verifier compares complete canonical outputs such as `credit_days:1`, `eligible:false`, or `error:RangeError`. It distinguishes thrown exceptions from wrong values, handles consumers that swallow exceptions, checks for baseline exceptions, executes placebo same-version controls and records all outputs. A repair is verified only when every tested case matches its baseline output, including previously unaffected workflows.

A separate low-privilege OS sandbox is **not** claimed. The fixture code is trusted, version-pinned and executed in a separate scrubbed worker process with no fixture access to secrets, bounded inputs, timeout and output caps. Arbitrary model-generated code, shell commands and patches are rejected by design.

## Honest long-context status

The current admissible corpora remain modest:

- calendar packet: 60 files, about 136 KB, including the executable dependency closure of both pinned calendar libraries;
- scheduling packet: 4 files, about 6.9 KB.

The calendar corpus now exceeds the 24 KB retrieval baseline, but both datasets are still far below Savant's advertised 4M-token context and insufficient for a broad claim that long context is necessary. Aftershock does not pad the corpus. The live calendar trial is consistent with the thesis because removing the distant logistics policy made Savant miss the deep logistics consumer, but a single stochastic trial does not establish causality. The scheduling corpus is too small for retrieval-versus-full comparison; its tenant-policy ablation shows the configuration is causally important, not that long context is inherently superior.

## Offline benchmark semantics

`npm run benchmark:offline` predeclares and writes `reports/offline-sample.json` and `.md`. It measures:

- true affected consumers by execution;
- static reachability control counts;
- corpus bytes, file coverage and retrieval byte-cap coverage;
- repair verification and placebo mismatches;
- ablation packet-size changes.

It does not run diff-only Savant, bounded-retrieval Savant or full-context Savant offline. Those methods require real model responses. This is intentional: canned predictions would make the benchmark meaningless.

## Privacy and licensing

- No real customer, payment, production or personal data is used.
- No network calls are made by local replay.
- Live SubQ requests are server-only, confirmation-gated and single-flight.
- Run receipts are local JSON files and are excluded from the evidence packet.
- `date-fns` is used through pinned npm packages; see `THIRD_PARTY_NOTICES.md`.

## Known limits and not tested

- The corpora are too small to prove a long-context advantage.
- The consumer ecosystem is a workspace simulation, not independent external repositories.
- Repair supports replaying the fixed upstream calendar release and one reviewed isolated consumer migration for unsigned calendar durations. Scheduling currently uses compatibility replay; a broader general migration framework is not implemented.
- Graph construction combines TypeScript compiler-extracted relative imports, package manifest aliases and explicit business-route bindings; it is not a full type-aware cross-package analyzer.
- Browser end-to-end validation is separate from unit/build validation and should be repeated after any UI change.

## Submission status

This repository is public source. No X post, deployment or contest entry has been submitted by Aftershock automation. A human entrant must review the current rules, post on X with the required tags and complete the official form.
