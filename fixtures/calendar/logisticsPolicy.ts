export type Region = "apac" | "emea";

export function resolveSlaWindow(region: Region, promisedAtMs: number, milestoneAtMs: number): { startMs: number; endMs: number } {
  if (region === "apac") {
    return { startMs: promisedAtMs, endMs: milestoneAtMs };
  }
  return { startMs: milestoneAtMs, endMs: promisedAtMs };
}
