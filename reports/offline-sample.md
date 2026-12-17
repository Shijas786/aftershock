# Aftershock offline benchmark sample

No model predictions are fabricated. Live-only methods remain N/A until SUBQ_API_KEY is supplied and a live run is explicitly approved.

## calendar-release
- Corpus: 60 files, 136207 bytes, digest 9b85fc947193
- Scale: Dataset exceeds small byte-cap baseline.
- Affected consumers: C-01, C-02, C-05, C-06, C-07, C-10
- Static control: TP 6, FP 4, FN 0; precision 0.60, recall 1.00
- Repair verified: yes; consumer migration: verified; placebo mismatches: 0
- Bounded retrieval evidence: 23612/136207 bytes; prediction N/A offline

## scheduling-window
- Corpus: 4 files, 6829 bytes, digest 3a42b513ad3c
- Scale: Dataset fits within many short-context budgets; scale is insufficient for a broad long-context superiority claim.
- Affected consumers: S-01, S-04, S-06, S-08, S-10, S-12
- Static control: TP 6, FP 6, FN 0; precision 0.50, recall 1.00
- Repair verified: yes; consumer migration: N/A; placebo mismatches: 0
- Bounded retrieval evidence: 5936/6829 bytes; prediction N/A offline
