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

Live Savant rows are intentionally absent until an authorized real response exists. See `reports/offline-sample.json` for the machine-readable offline sample.

## Next experiment most likely to change the conclusion

Run one matched triplet on the scheduling experiment — diff-only, bounded retrieval and full context — with the tenant policy file present, then repeat the full-context ablation without that file. Because paired callers differ only through distant tenant configuration, this is the shortest experiment that can test whether full context preserves evidence retrieval loses.
