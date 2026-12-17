import { getExperiment } from "@/src/engine/experiments";
import type { ExperimentId, InputValues, VersionId } from "@/src/engine/types";

function usage(): never {
  console.error("Usage: npm run reproduce -- <experimentId> <consumerId> [caseId] [--set key=value ...]");
  console.error("Example: npm run reproduce -- calendar-release C-01 boundary");
  process.exit(2);
}

const [, , experimentId, consumerId, caseId, ...rest] = process.argv;
if (!experimentId || !consumerId) usage();
const experiment = getExperiment(experimentId as ExperimentId);
const foundConsumer = experiment.consumers.find((item) => item.id === consumerId);
if (!foundConsumer) throw new Error(`unknown consumer ${consumerId}`);
const consumer = foundConsumer;
const fixtureCase = consumer.cases.find((item) => item.id === caseId) || consumer.cases.at(-1);
if (!fixtureCase) throw new Error("consumer has no cases");
const input: InputValues = { ...fixtureCase.input };
for (let index = 0; index < rest.length; index += 1) {
  if (rest[index] !== "--set" || !rest[index + 1]?.includes("=")) usage();
  const [key, ...valueParts] = rest[index + 1].split("=");
  input[key] = valueParts.join("=");
  index += 1;
}

function execute(version: VersionId) {
  try {
    return { version, ok: true, canonical: String(consumer.run(version, input)) };
  } catch (error) {
    return { version, ok: false, canonical: `error:${(error as Error).name}`, message: (error as Error).message };
  }
}

console.log(JSON.stringify({
  experimentId,
  consumerId,
  caseId: fixtureCase.id,
  input,
  results: [execute("base"), execute("candidate"), execute("repaired")]
}, null, 2));
