import { intervalToDuration, type CalendarVersion } from "./versionedLibrary";

export function durationDaysBetween(version: CalendarVersion, startMs: number, endMs: number): number {
  const duration = intervalToDuration(version, startMs, endMs);
  return (duration.years ?? 0) * 365 + (duration.months ?? 0) * 30 + (duration.weeks ?? 0) * 7 + (duration.days ?? 0);
}

export function normalizePair(startMs: number, endMs: number): [number, number] {
  return endMs < startMs ? [endMs, startMs] : [startMs, endMs];
}
