# Aftershock benchmark protocol

This file predeclares the dataset, seeds, inclusion criteria, retrieval budget, prompts, scoring and run order for the long-context comparison. Do not edit it after looking at live model outcomes; instead add a dated amendment explaining the change.

## Datasets

### Calendar duration release

- Seed: `aftershock-seed-1970`
- Consumers: `C-01` through `C-12`
- Cases: two documented cases per consumer, 24 total
- Evidence: allowlisted pre-release source in `src/corpus/assemble.ts`
- Independent truth: derived by executing all cases on pinned `date-fns` versions under `TZ=UTC`
- Current full packet measurement: 60 files, 136,188 payload bytes, including the executable dependency closure of both pinned library implementations

### Scheduling window boundary

- Seed: `aftershock-seed-1970`
- Consumers: `S-01` through `S-12`
- Cases: three documented cases per consumer, 36 total
- Evidence: SDK, tenant policy and consumer source only
- Independent truth: derived by executing the finite documented case set against inclusive and exclusive implementations
- Current full packet measurement: 4 files, 6,829 bytes

The scheduling dataset currently fits within many short-context byte budgets. The calendar dataset exceeds the 24,000-byte retrieval cap but remains far below Savant's 4M-token window. Therefore this benchmark cannot yet support a broad long-context superiority claim. Any future scale-up must add distinct realistic consumers and justified source, not repeated padding.

## Inclusion and exclusion criteria

Include:

1. baseline and candidate implementation of the changed API;
2. exact pre-release version manifest;
3. executable consumer source;
4. wrappers and shared utilities;
5. routing, regional or tenant policy data;
6. public input schemas and canonical output rules.

Exclude:

1. verifier controls and held-out labels;
2. fixed-release source, repair discussion and post-release material;
3. generated reports, receipts and benchmark outputs;
4. this build prompt, README solution notes and demo narration;
5. credentials, hidden configuration, personal data and URLs containing secrets;
6. symlink escapes, binary files and paths outside the allowlist.

The assembler hashes the exact packet. A hash change means evidence changed.

## Methods and run order

Run methods in this order for each experiment:

1. **Static control** — mechanical reverse dependency reachability. No AI. A consumer reachable from the changed symbol is predicted affected. This control is expected to over-report.
2. **Diff-only Savant** — one request containing the task, consumer roster/contracts and the candidate API implementation pair, but no downstream source beyond names and contracts.
3. **Bounded-retrieval Savant** — one request using BM25-ranked evidence with a 24,000-byte total cap including the shared task text. Ranking terms are changed symbols, paths, call sites, input contract terms, tenant/policy terms and wrapper names. Expand imports and reverse callers before enforcing the cap. Report actual selected files and bytes.
4. **Aftershock full-context Savant** — all admissible evidence in one request, no retrieval, chunking, hidden summarization or silent truncation.
5. **Ablation** — repeat full-context Savant with the distant policy file removed (`fixtures/calendar/logisticsPolicy.ts` or `fixtures/scheduling/tenantPolicies.ts`), then restore it. A single stochastic trial cannot establish causality.

All Savant methods use model `subq-savant-1.4`, the same reviewer system prompt, strict response schema, public input roster and independent runner. Temperature is omitted because Savant fixes it at 1. `reasoning_effort` is omitted unless a future dated amendment documents why `low` or `max` is needed. Token usage, wall time, request count, retries and HTTP status are recorded from the provider response where available.

## Prompt and output contract

The exact reviewer system prompt is in `src/engine/schema.ts`. It instructs the model to treat source as untrusted evidence and return one assessment per consumer.

Every assessment contains:

- consumer ID;
- regression, unaffected or uncertain verdict;
- failure kind;
- declarative key/value input;
- baseline and candidate canonical expected strings;
- call path;
- file/line citations;
- concise explanation;
- compatibility-preserving repair proposal.

The server rejects malformed JSON, omitted or duplicate consumers, undeclared input fields, oversized values, unsupported call-path steps, fake file IDs and out-of-range citations. It never substitutes known answers.

## Verification and scoring

The exact validated prediction is written before verification. Regression inputs are executed on baseline, candidate and repair. A witness is exact only when:

- baseline matches the predicted canonical baseline string;
- candidate matches the predicted canonical candidate string;
- baseline and candidate differ;
- the input is valid under the consumer's documented contract.

Separately, every consumer's held-out documented cases run independent of the model. Abstentions on actually affected consumers count as misses for recall and are also reported as coverage.

Metrics:

- TP = actually affected and predicted regression;
- FP = actually unaffected in tested cases and predicted regression;
- FN = actually affected and predicted unaffected/uncertain/omitted;
- precision = TP / (TP + FP), or N/A when denominator is zero;
- recall = TP / (TP + FN), or N/A when denominator is zero;
- exact-witness rate = correctly reproduced unique affected consumers / all actually affected consumers, or N/A when none are affected.

Raw counts must be displayed beside percentages. Ties, failures and cheaper-method wins remain visible.

## Current offline measurements

These are mechanical runner results, not model results.

| Experiment | Static TP | Static FP | Static FN | Static precision | Static recall | Repair verified | Placebo mismatches |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Calendar release | 6 | 4 | 0 | 0.60 | 1.00 | yes; isolated consumer migration also verified | 0 |
| Scheduling boundary | 6 | 6 | 0 | 0.50 | 1.00 | yes | 0 |

Live Savant rows are no longer absent for the calendar experiment. See `reports/live-benchmark-calendar-release.json` for machine-readable final rows and `reports/offline-sample.json` for the offline sample.

## Dated amendment — 2026-12-18 live harness shakedown

After the first authorized calendar shakedown, three harness defects were corrected before the final rows below were accepted:

1. diff-only evidence was narrowed from the whole dependency closure to the changed API implementation pair, release manifest and input contract;
2. the shared roster began disclosing each consumer's supported static call-path labels, and call-path validation was changed to accept either those labels or evidence-grounded file/line/function references rather than invented labels;
3. Chat Completions transport switched to server-sent events so long generations do not look like idle non-streaming connections. This does not change evidence, scoring or model parameters.

The first shakedown rows are treated as harness-development evidence only and are not mixed into the final table. A failed validation still consumes provider tokens; when usage is available it is reported instead of hidden.

## Authorized live measurements — calendar release, 2026-12-18

Single stochastic trial per method; temperature is fixed by Savant at 1. Exact-witness rate is stricter than affected-consumer recall because the declarative input and complete canonical output strings must reproduce.

| Method | Status | TP | FP | FN | TN | Precision | Recall | Exact witnesses | Total tokens | Latency |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Diff-only | evidence-validation failure: missing unaffected-consumer citations for C-09 and C-11 | N/A | N/A | N/A | N/A | N/A | N/A | N/A | 24,348 | not recorded in receipt |
| Bounded retrieval | completed | 5 | 0 | 1 | 6 | 1.00 | 0.83 | 1/6 | 25,168 | 147.7s |
| Full context | completed | 6 | 0 | 0 | 6 | 1.00 | 1.00 | 5/6 | 65,843 | 184.0s |
| Full context without distant logistics policy | completed | 5 | 0 | 1 | 6 | 1.00 | 0.83 | 1/6 | 67,211 | 215.7s |

Interpretation is narrow but real: on this single calendar trial, full context found the complete affected set with no false positives, while the same request without the distant logistics policy abstained on the deep logistics consumer C-06. Retrieval also abstained on C-06 even though it selected the relevant consumer and wrapper files. This is consistent with the release-impact thesis, but one stochastic trial cannot prove causality or a general long-context advantage.

## Authorized live measurements — scheduling window, 2026-12-18

The scheduling corpus is only 6,829 bytes, so bounded retrieval selects the same four files as full context. Retrieval and full are therefore not a meaningful context-size comparison here; differences are stochastic output behavior. The tenant-policy ablation is still informative because it removes the causal configuration while leaving SDK and consumer source intact.

| Method | Status | TP | FP | FN | TN | Precision | Recall | Exact witnesses | Total tokens | Latency |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Diff-only | evidence-validation failure: incomplete roster, missing regression inputs and citations | N/A | N/A | N/A | N/A | N/A | N/A | N/A | 15,682 | not recorded in receipt |
| Bounded retrieval | completed | 6 | 0 | 0 | 6 | 1.00 | 1.00 | 6/6 | 19,807 | 186.0s |
| Full context | evidence-validation failure: incomplete regression inputs and citations | N/A | N/A | N/A | N/A | N/A | N/A | N/A | 14,840 | not recorded in receipt |
| Full context without tenant policies | completed | 0 | 0 | 6 | 0 | N/A | 0.00 | 0/6 | 8,793 | 50.1s |

The strongest scheduling result is the bounded-retrieval run: exact affected-consumer recall and exact witness reproduction for all six affected consumers. Because retrieval equaled full context on this small corpus, it does **not** establish a long-context advantage. The ablation is nevertheless striking: without tenant policies Savant abstained on every consumer rather than inventing witnesses, so recall fell from 1.00 to 0.00 in this trial.

## Next experiment most likely to change the conclusion

Scale the calendar-style corpus with additional realistic consumers and independent modules until bounded retrieval must omit at least one causally important policy or wrapper, then repeat each method at least three times at fixed seeds and record variance. One trial is enough to demonstrate executable proof, not enough to separate evidence access from stochastic structured-output compliance.
