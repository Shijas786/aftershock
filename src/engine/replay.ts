import type { RunReport, VersionId } from "./types";

export const stages: VersionId[] = ["base", "candidate", "repaired"];
export const versions = { base: "Baseline", candidate: "Candidate", repaired: "Repair" };

export function changedWorkflows(report: RunReport | null, version: VersionId) {
  if (!report) return null;
  if (version === "base") return new Set<string>();
  if (version === "candidate") return new Set(report.truth.affected);
  return new Set(report.observations
    .filter(row => row.repaired.canonical !== row.baseline.canonical)
    .map(row => row.consumerId));
}
