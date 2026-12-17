import type { VersionId } from "@/src/engine/types";

export function containsWindow(version: VersionId, startMs: number, endMs: number, instantMs: number): boolean {
  if (startMs > endMs) throw new RangeError("window_start_after_end");
  if (version === "candidate") {
    return instantMs >= startMs && instantMs < endMs;
  }
  return instantMs >= startMs && instantMs <= endMs;
}

export function addMilliseconds(atMs: number, deltaMs: number): number {
  return atMs + deltaMs;
}

export function roundDownToMinute(atMs: number): number {
  return Math.floor(atMs / 60_000) * 60_000;
}
