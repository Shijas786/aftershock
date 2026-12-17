import { pathToFileURL } from "node:url";
import { evaluateExperiment } from "@/src/runner/evaluate";
import { materializeNormalizeOrderMigration } from "@/verifier/migrations/normalizeOrderMigration";
import type { ConsumerDefinition, ExperimentId } from "@/src/engine/types";

const experimentId = process.argv[2] as ExperimentId;
const repairMode = (process.argv[3] === "consumer-migration" ? "consumer-migration" : "library-release") as "library-release" | "consumer-migration";
const seed = process.argv[4] || "aftershock-seed-1970";

let repairConsumers: Map<string, ConsumerDefinition> | undefined;
if (experimentId === "calendar-release" && repairMode === "consumer-migration") {
  const migration = materializeNormalizeOrderMigration(process.cwd());
  const module = await import(pathToFileURL(migration.consumersFile).href) as { calendarConsumers: ConsumerDefinition[] };
  repairConsumers = new Map(module.calendarConsumers.map((consumer) => [consumer.id, consumer]));
}

process.stdout.write(JSON.stringify(evaluateExperiment(experimentId, repairMode, seed, repairConsumers)));
