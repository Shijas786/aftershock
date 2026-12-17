export type VersionId = "base" | "candidate" | "repaired";
export type InputEntry = { key: string; value: string };
export type InputValues = Record<string, string>;

export type Execution = {
  ok: boolean;
  canonical: string;
  value?: unknown;
  errorName?: string;
  errorMessage?: string;
  durationMs: number;
};

export type ConsumerCase = {
  id: string;
  label: string;
  input: InputValues;
};

export type ConsumerDefinition = {
  id: string;
  name: string;
  summary: string;
  businessContract: string;
  fileId: string;
  inputFields: string[];
  callPath: string[];
  cases: ConsumerCase[];
  run: (version: VersionId, input: InputValues) => unknown;
};

export type ConsumerObservation = {
  consumerId: string;
  caseId: string;
  input: InputValues;
  baseline: Execution;
  candidate: Execution;
  repaired: Execution;
  changed: boolean;
  contractBaseline: boolean;
  regressionKind: "exception" | "wrong_value" | "missing_event" | "none";
};

export type ExperimentId = "calendar-release" | "scheduling-window";

export type ExperimentDefinition = {
  id: ExperimentId;
  title: string;
  release: string;
  contract: string;
  consumers: ConsumerDefinition[];
};

export type RunReport = {
  runId: string;
  experimentId: ExperimentId;
  mode: "local-replay";
  createdAt: string;
  seed: string;
  observations: ConsumerObservation[];
  truth: {
    affected: string[];
    unaffected: string[];
    exceptionCount: number;
    wrongValueCount: number;
    totalCases: number;
  };
  repair: {
    mode: "library-release" | "consumer-migration";
    verified: boolean;
    remainingMismatches: string[];
  };
  negativeControlMismatches: number;
  comparison: {
    staticControl: {
      predictedAffected: string[];
      tp: number;
      fp: number;
      fn: number;
      tn: number;
      precision: number | null;
      recall: number | null;
    };
  };
  digest: string;
};

export type ImpactAssessment = {
  consumerId: string;
  verdict: "regression" | "unaffected" | "uncertain";
  failureKind: "exception" | "wrong_value" | "missing_event" | "none" | "unknown";
  input: InputEntry[];
  baselineExpected: string;
  candidateExpected: string;
  callPath: string[];
  citations: Array<{ fileId: string; startLine: number; endLine: number }>;
  explanation: string;
  proposedRepair: string;
};

export type ImpactPrediction = { assessments: ImpactAssessment[] };

export function entriesToInput(entries: InputEntry[]): InputValues {
  return Object.fromEntries(entries.map((entry) => [entry.key, entry.value]));
}

export function inputToEntries(input: InputValues): InputEntry[] {
  return Object.keys(input).sort().map((key) => ({ key, value: input[key] }));
}
