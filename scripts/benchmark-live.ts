import fs from "node:fs";
import path from "node:path";
import { runLiveSavantReview, type LiveEvidenceMethod } from "@/src/engine/savant";
import { getExperiment } from "@/src/engine/experiments";
import { evaluateExperiment } from "@/src/runner/evaluate";
import { scoreAffected } from "@/src/runner/score";
import type { ExperimentId } from "@/src/engine/types";

if (!process.argv.includes("--yes")) {
  console.error("Opt in explicitly with: npm run benchmark:live -- --yes [experimentId]. This runs four potentially billable Savant requests.");
  process.exit(2);
}
if (!process.env.SUBQ_API_KEY) {
  console.error("SUBQ_API_KEY is missing. Offline benchmark remains available; no result was fabricated.");
  process.exit(1);
}
const experimentId = (process.argv.find((arg) => arg.endsWith("-release") || arg.endsWith("-window")) || "calendar-release") as ExperimentId;
const experiment = getExperiment(experimentId);
const truthRun = evaluateExperiment(experimentId);
const roster = experiment.consumers.map((consumer) => consumer.id);
const ablationFile = experimentId === "calendar-release" ? "fixtures/calendar/logisticsPolicy.ts" : "fixtures/scheduling/tenantPolicies.ts";
const methods: Array<{ method: LiveEvidenceMethod; label: string; excludeFileId?: string }> = [
  { method: "diff-only", label: "diff-only" },
  { method: "retrieval", label: "retrieval" },
  { method: "full", label: "full" },
  { method: "full", label: "full-ablation", excludeFileId: ablationFile }
];
const rows: Array<Record<string, unknown>> = [];

for (const item of methods) {
  const { method, label, excludeFileId } = item;
  console.error(`[live-benchmark] starting ${label}`);
  try {
    const result = await runLiveSavantReview(experimentId, { confirm: true, method, excludeFileId });
    const predictedAffected = result.prediction.assessments.filter((assessment) => assessment.verdict === "regression").map((assessment) => assessment.consumerId);
    const abstained = result.prediction.assessments.filter((assessment) => assessment.verdict === "uncertain").map((assessment) => assessment.consumerId);
    const exactWitnesses = result.verification.filter((item) => item.reproduced === true).map((item) => String(item.consumerId));
    console.error(`[live-benchmark] completed ${label}`);
    rows.push({
      method: label,
      status: "completed",
      packet: result.packet,
      retrieval: result.retrieval,
      predictedAffected,
      abstained,
      exactWitnesses,
      score: scoreAffected(truthRun.truth.affected, predictedAffected, roster, abstained, exactWitnesses),
      usage: result.usage || null,
      latencyMs: result.latencyMs,
      attempts: result.attempts,
      receipts: { prediction: result.receipts.prediction.id, verdict: result.receipts.verdict.id }
    });
  } catch (error) {
    console.error(`[live-benchmark] failed ${label}: ${(error as Error).message}`);
    const failure = error as Error & { usage?: Record<string, unknown>; latencyMs?: number; attempts?: number; invalidPredictionReceipt?: string };
    rows.push({
      method: label,
      status: "failed",
      error: failure.message,
      usage: failure.usage || null,
      latencyMs: failure.latencyMs || null,
      attempts: failure.attempts || null,
      invalidPredictionReceipt: failure.invalidPredictionReceipt || null
    });
  }
}

const output = {
  generatedAt: new Date().toISOString(),
  experimentId,
  model: "subq-savant-1.4",
  truth: truthRun.truth,
  note: "Live rows are real provider responses when completed. Failed rows are preserved and never converted into passes.",
  methods: rows
};
fs.mkdirSync(path.join(process.cwd(), "reports"), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), "reports", `live-benchmark-${experimentId}.json`), JSON.stringify(output, null, 2));
console.log(JSON.stringify(output, null, 2));
