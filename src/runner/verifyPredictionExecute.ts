import { spawn } from "node:child_process";
import path from "node:path";
import type { ExperimentId, ImpactPrediction } from "@/src/engine/types";

export type PredictionVerification = Array<{ reproduced?: boolean | null; [key: string]: unknown }>;

export function verifyPredictionInWorker(experimentId: ExperimentId, prediction: ImpactPrediction): Promise<PredictionVerification> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", path.join("scripts", "prediction-verify-worker.ts")], {
      cwd: process.cwd(),
      env: { PATH: process.env.PATH || "", TZ: "UTC", NODE_ENV: "production" },
      stdio: ["pipe", "pipe", "pipe"],
      timeout: 10_000
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      if (stdout.length > 500_000) child.kill();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      if (stderr.length > 50_000) child.kill();
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (code !== 0) {
        reject(new Error(`prediction verifier exited code=${code ?? "null"} signal=${signal ?? "none"}: ${stderr.slice(0, 400)}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as PredictionVerification);
      } catch (error) {
        reject(new Error(`prediction verifier returned malformed output: ${(error as Error).message}`));
      }
    });
    child.stdin.end(JSON.stringify({ experimentId, prediction }));
  });
}
