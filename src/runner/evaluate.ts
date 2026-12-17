import { createHash, randomUUID } from "node:crypto";
import { experiments } from "@/src/engine/experiments";
import { scoreAffected } from "./score";
import type {
  ConsumerDefinition,
  ConsumerObservation,
  Execution,
  ExperimentId,
  InputValues,
  RunReport,
  VersionId
} from "@/src/engine/types";

function canonicalize(value: unknown): string {
  if (typeof value === "string") return value;
  return `value:${JSON.stringify(value)}`;
}

function executeOne(
  consumerRun: (version: VersionId, input: InputValues) => unknown,
  version: VersionId,
  input: InputValues
): Execution {
  const started = performance.now();
  try {
    const value = consumerRun(version, input);
    return {
      ok: true,
      canonical: canonicalize(value),
      value,
      durationMs: Math.round((performance.now() - started) * 100) / 100
    };
  } catch (error) {
    const err = error as Error;
    return {
      ok: false,
      canonical: `error:${err.name || "Error"}`,
      errorName: err.name || "Error",
      errorMessage: err.message || String(error),
      durationMs: Math.round((performance.now() - started) * 100) / 100
    };
  }
}

function regressionKind(baseline: Execution, candidate: Execution): ConsumerObservation["regressionKind"] {
  if (baseline.canonical === candidate.canonical) return "none";
  if (baseline.ok && !candidate.ok) return "exception";
  return "wrong_value";
}

export function evaluateExperiment(
  experimentId: ExperimentId,
  repairMode: "library-release" | "consumer-migration" = "library-release",
  seed = "aftershock-seed-1970",
  repairConsumers?: Map<string, ConsumerDefinition>
): RunReport {
  const experiment = experiments[experimentId];
  const observations: ConsumerObservation[] = [];
  let negativeControlMismatches = 0;

  for (const consumer of experiment.consumers) {
    for (const testCase of consumer.cases) {
      const baseline = executeOne(consumer.run, "base", testCase.input);
      const candidate = executeOne(consumer.run, "candidate", testCase.input);
      const placeboA = executeOne(consumer.run, "base", testCase.input);
      const placeboB = executeOne(consumer.run, "base", testCase.input);
      if (placeboA.canonical !== placeboB.canonical) negativeControlMismatches += 1;
      const repairVersion: VersionId = repairMode === "consumer-migration" ? "candidate" : "repaired";
      const repairConsumer = repairConsumers?.get(consumer.id) || consumer;
      const repaired = executeOne(repairConsumer.run, repairVersion, testCase.input);
      observations.push({
        consumerId: consumer.id,
        caseId: testCase.id,
        input: testCase.input,
        baseline,
        candidate,
        repaired,
        changed: baseline.canonical !== candidate.canonical,
        contractBaseline: baseline.ok,
        regressionKind: regressionKind(baseline, candidate)
      });
    }
  }

  const regressionKeys = new Set(observations.filter((obs) => obs.changed && obs.contractBaseline).map((obs) => obs.consumerId));
  const remainingMismatches = observations
    .filter((obs) => obs.changed && obs.contractBaseline && obs.repaired.canonical !== obs.baseline.canonical)
    .map((obs) => `${obs.consumerId}/${obs.caseId}`);
  const roster = experiment.consumers.map((consumer) => consumer.id);
  const staticPredicted = experiment.consumers
    .filter((consumer) => consumer.callPath.some((step) => step.includes("intervalToDuration") || step.includes("containsWindow") || step.includes("shared/calendar")))
    .map((consumer) => consumer.id)
    .sort();
  const staticScore = scoreAffected([...regressionKeys].sort(), staticPredicted, roster);
  const payload = {
    experimentId,
    seed,
    observations: observations.map((obs) => [obs.consumerId, obs.caseId, obs.baseline.canonical, obs.candidate.canonical, obs.repaired.canonical])
  };

  return {
    runId: randomUUID(),
    experimentId,
    mode: "local-replay",
    createdAt: new Date().toISOString(),
    seed,
    observations,
    truth: {
      affected: [...regressionKeys].sort(),
      unaffected: experiment.consumers.map((consumer) => consumer.id).filter((id) => !regressionKeys.has(id)).sort(),
      exceptionCount: observations.filter((obs) => obs.regressionKind === "exception").length,
      wrongValueCount: observations.filter((obs) => obs.regressionKind === "wrong_value").length,
      totalCases: observations.length
    },
    repair: {
      mode: repairMode,
      verified: remainingMismatches.length === 0,
      remainingMismatches
    },
    negativeControlMismatches,
    comparison: {
      staticControl: {
        predictedAffected: staticPredicted,
        tp: staticScore.tp,
        fp: staticScore.fp,
        fn: staticScore.fn,
        tn: staticScore.tn,
        precision: staticScore.precision,
        recall: staticScore.recall
      }
    },
    digest: createHash("sha256").update(JSON.stringify(payload)).digest("hex")
  };
}
