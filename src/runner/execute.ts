import { spawn } from "node:child_process";
import path from "node:path";
import type { ExperimentId, RunReport } from "@/src/engine/types";

export function runExperimentInWorker(
  experimentId: ExperimentId,
  repairMode: "library-release" | "consumer-migration" = "library-release",
  seed = "aftershock-seed-1970"
): Promise<RunReport> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", path.join("scripts", "runner-worker.ts"), experimentId, repairMode, seed],
      {
        cwd: process.cwd(),
        env: { PATH: process.env.PATH || "", TZ: "UTC", NODE_ENV: "production" },
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 10_000
      }
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      if (stdout.length > 1_000_000) child.kill();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      if (stderr.length > 100_000) child.kill();
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (code !== 0) {
        reject(new Error(`runner exited code=${code ?? "null"} signal=${signal ?? "none"}: ${stderr.slice(0, 500)}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as RunReport);
      } catch (error) {
        reject(new Error(`runner returned malformed output: ${(error as Error).message}`));
      }
    });
  });
}
