import { createRequire } from "node:module";

export type CalendarVersion = "base" | "candidate" | "repaired";

export type DurationParts = {
  years?: number;
  months?: number;
  weeks?: number;
  days?: number;
  hours?: number;
  minutes?: number;
  seconds?: number;
};

const require = createRequire(import.meta.url);
const implementations = {
  base: require("date-base/intervalToDuration") as (args: { start: Date; end: Date }) => DurationParts,
  candidate: require("date-candidate/intervalToDuration") as (args: { start: Date; end: Date }) => DurationParts,
  repaired: require("date-repaired/intervalToDuration") as (args: { start: Date; end: Date }) => DurationParts
};

const formatters = {
  base: require("date-base/format") as (date: Date, pattern: string) => string,
  candidate: require("date-candidate/format") as (date: Date, pattern: string) => string,
  repaired: require("date-repaired/format") as (date: Date, pattern: string) => string
};

export const versionAliases: Record<CalendarVersion, string> = {
  base: "date-fns@2.28.0",
  candidate: "date-fns@2.29.1",
  repaired: "date-fns@2.29.2"
};

export function intervalToDuration(version: CalendarVersion, startMs: number, endMs: number): DurationParts {
  return implementations[version]({ start: new Date(startMs), end: new Date(endMs) });
}

export function formatUtc(version: CalendarVersion, atMs: number): string {
  return formatters[version](new Date(atMs), "yyyy-MM-dd HH:mm");
}
