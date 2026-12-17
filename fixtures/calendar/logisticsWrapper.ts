import { durationDaysBetween } from "./sharedCalendar";
import type { CalendarVersion } from "./versionedLibrary";

export function measureSlaGap(version: CalendarVersion, startMs: number, endMs: number): number {
  return durationDaysBetween(version, startMs, endMs);
}
