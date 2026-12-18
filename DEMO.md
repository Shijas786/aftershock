# Aftershock 60-second demo script

Use a local run unless a real recorded Savant response exists. If inference takes longer than the demo, replay only an authentic receipt with its original digest and timestamp and label it **Recorded Savant run**. Never read canned metrics into the narration.

## 0–7 seconds — release decision

**Say:** “Would you ship this update?”

Show the experiment selector and release evidence card. Point to the dependency map: library, wrappers, policy and twelve consumer workflows.

## 7–16 seconds — admissible evidence

Open the evidence preview. Show file count, byte count and packet digest. Point out that repair material and verifier labels are excluded. If using local mode, say clearly: “This is local replay; no model prediction has been fabricated.”

## 16–26 seconds — select a causal path

Select **C-06 Logistics SLA** in the calendar experiment or **S-01 Clinic booking** in the scheduling experiment. Trace the path across consumer route, policy, wrapper/shared utility and library API. Contrast it with a protected paired consumer.

If a real Savant run exists, freeze the sealed prediction here and show its digest before execution. Do not imply the sealed output is verified yet.

## 26–39 seconds — replay the exact input

Click **Run analysis** or **Replay failure**. Show the exact input and the three execution panes:

- baseline canonical output;
- candidate exception or wrong value;
- repaired compatibility output.

For the calendar demo, emphasize that the trial dashboard does not throw outward: it silently falls back to zero remaining days. For scheduling, an endpoint booking silently becomes ineligible.

## 39–49 seconds — repair and controls

Click **Apply fix & retest**. Show repair verification and placebo mismatch count. Select a similar but protected consumer and show why it does not fail: sorted inputs, form validation, tenant conversion, alternate API or unused reachability.

## 49–60 seconds — comparison and export

Open the independent comparison. Show raw affected counts, exception and silent wrong-value counts, repair status, placebo controls and run digest. Export JSON or Markdown.

**End:** “Aftershock. See the fallout before you ship.”

## Honest live-mode narration template

Only use this after a real SubQ response exists:

> “Savant received [actual byte count] bytes of admissible evidence in one request and returned a sealed structured prediction. Aftershock then executed [actual case count] independent cases. It reproduced [actual exact-witness count] affected workflows, missed [actual count], and produced [actual count] false alarms. The comparison table shows whether retrieval did better or worse.”

Do not fill placeholders with imagined values.

## Recorded live reference points — 2026-12-18

These may be cited only as single-trial recorded results, with raw counts beside them:

- Calendar full context: 136,207 evidence bytes; packet `9b85fc9471934682…`; prediction receipt `f3ce0b99-befc-4e2b-bd07-4396d6621a83`; TP 6, FP 0, FN 0; exact witnesses 5/6; 65,843 total tokens; 184.0 seconds.
- Calendar full ablation without logistics policy: TP 5, FP 0, FN 1; exact witnesses 1/6; C-06 abstained.
- Scheduling bounded retrieval: 6,829 evidence bytes; packet `3a42b513ad3c94e6…`; prediction receipt `6f8b37a2-04f7-47bd-bf2a-455c12ea323b`; TP 6, FP 0, FN 0; exact witnesses 6/6; 19,807 total tokens; 186.0 seconds.
- Scheduling ablation without tenant policies: recall 0.00 because every consumer was uncertain; do not present this as proof beyond the single trial.

Receipt files remain local runtime artifacts and are not committed. The committed machine-readable summaries are `reports/live-benchmark-calendar-release.json` and `reports/live-benchmark-scheduling-window.json`.
