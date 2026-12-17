import { verifyPredictionInputs } from "@/src/engine/savant";
import type { ExperimentId, ImpactPrediction } from "@/src/engine/types";

let input = "";
process.stdin.on("data", (chunk) => {
  input += chunk;
  if (input.length > 300_000) process.exit(2);
});
process.stdin.on("end", () => {
  try {
    const payload = JSON.parse(input) as { experimentId: ExperimentId; prediction: ImpactPrediction };
    process.stdout.write(JSON.stringify(verifyPredictionInputs(payload.experimentId, payload.prediction)));
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
});
