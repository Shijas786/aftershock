import fs from "node:fs";
import path from "node:path";
import { assemblePacket } from "@/src/corpus/assemble";
import { boundedRetrieval } from "@/src/corpus/retrieve";
import { experiments } from "@/src/engine/experiments";
import { evaluateExperiment } from "@/src/runner/evaluate";
import { materializeNormalizeOrderMigration } from "@/verifier/migrations/normalizeOrderMigration";
import { pathToFileURL } from "node:url";
import type { ConsumerDefinition } from "@/src/engine/types";
import { scoreAffected } from "@/src/runner/score";
import type { ExperimentId } from "@/src/engine/types";

const byteCap = 24_000;
const migration = materializeNormalizeOrderMigration(process.cwd());
const migratedModule = await import(pathToFileURL(migration.consumersFile).href) as { calendarConsumers: ConsumerDefinition[] };
const calendarMigrationConsumers = new Map(migratedModule.calendarConsumers.map((consumer) => [consumer.id, consumer]));
const results = (Object.keys(experiments) as ExperimentId[]).map((experimentId) => {
  const experiment = experiments[experimentId];
  const run = evaluateExperiment(experimentId);
  const migrationRun = experimentId === "calendar-release" ? evaluateExperiment(experimentId, "consumer-migration", run.seed, calendarMigrationConsumers) : null;
  const roster = experiment.consumers.map((consumer) => consumer.id);
  const staticPredicted = run.comparison.staticControl.predictedAffected;
  const staticScore = scoreAffected(run.truth.affected, staticPredicted, roster);
  const packet = assemblePacket(experimentId);
  const retrieval = boundedRetrieval(
    packet.files,
    "intervalToDuration containsWindow inclusive boundary duration tenant policy shared calendar booking input contract",
    byteCap
  );
  const ablationFile = experimentId === "calendar-release" ? "fixtures/calendar/logisticsPolicy.ts" : "fixtures/scheduling/tenantPolicies.ts";
  const ablated = assemblePacket(experimentId, { excludeFileId: ablationFile });
  return {
    experimentId,
    seed: run.seed,
    corpus: {
      files: packet.files.length,
      bytes: packet.bytes,
      sha256: packet.sha256,
      scaleNote: packet.bytes < 100_000 ? "Dataset fits within many short-context budgets; scale is insufficient for a broad long-context superiority claim." : "Dataset exceeds small byte-cap baseline."
    },
    truth: run.truth,
    repair: run.repair,
    consumerMigrationRepair: migrationRun?.repair || null,
    negativeControlMismatches: run.negativeControlMismatches,
    methods: {
      staticControl: {
        type: "mechanical reachability",
        predictedAffected: staticPredicted,
        score: staticScore,
        requestCount: 0,
        inputTokens: null,
        outputTokens: null
      },
      diffOnly: { status: "not_run_offline", reason: "requires authorized live Savant request; no fake outcome substituted" },
      boundedRetrieval: {
        status: "evidence_selection_only_offline",
        byteCap,
        selectedFiles: retrieval.selected,
        selectedBytes: retrieval.bytes,
        coverage: retrieval.bytes / packet.bytes,
        reason: "model predictions require authorized live Savant request"
      },
      aftershockFullContext: { status: "not_run_offline", reason: "requires authorized live Savant request; no fake outcome substituted" },
      ablation: {
        withheldFile: ablationFile,
        originalBytes: packet.bytes,
        ablatedBytes: ablated.bytes,
        status: "packet difference measured; prediction delta requires live matched runs"
      }
    }
  };
});

const output = {
  generatedAt: new Date().toISOString(),
  mode: "offline",
  note: "No model predictions are fabricated. Live-only methods remain N/A until SUBQ_API_KEY is supplied and a live run is explicitly approved.",
  results
};

fs.mkdirSync(path.join(process.cwd(), "reports"), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), "reports", "offline-sample.json"), JSON.stringify(output, null, 2));
const markdown = [
  "# Aftershock offline benchmark sample",
  "",
  output.note,
  "",
  ...results.flatMap((result) => [
    `## ${result.experimentId}`,
    `- Corpus: ${result.corpus.files} files, ${result.corpus.bytes} bytes, digest ${result.corpus.sha256.slice(0, 12)}`,
    `- Scale: ${result.corpus.scaleNote}`,
    `- Affected consumers: ${result.truth.affected.join(", ")}`,
    `- Static control: TP ${result.methods.staticControl.score.tp}, FP ${result.methods.staticControl.score.fp}, FN ${result.methods.staticControl.score.fn}; precision ${result.methods.staticControl.score.precision?.toFixed(2) ?? "N/A"}, recall ${result.methods.staticControl.score.recall?.toFixed(2) ?? "N/A"}`,
    `- Repair verified: ${result.repair.verified ? "yes" : "no"}; consumer migration: ${result.consumerMigrationRepair ? (result.consumerMigrationRepair.verified ? "verified" : "failed") : "N/A"}; placebo mismatches: ${result.negativeControlMismatches}`,
    `- Bounded retrieval evidence: ${result.methods.boundedRetrieval.selectedBytes}/${result.corpus.bytes} bytes; prediction N/A offline`,
    ""
  ])
].join("\n");
fs.writeFileSync(path.join(process.cwd(), "reports", "offline-sample.md"), markdown);
console.log(markdown);
