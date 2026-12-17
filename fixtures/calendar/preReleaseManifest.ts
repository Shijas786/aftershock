export const calendarReleaseManifest = {
  package: "date-fns",
  baseline: { alias: "date-base", version: "2.28.0" },
  candidate: { alias: "date-candidate", version: "2.29.1" },
  changedApi: "intervalToDuration",
  executionTimezone: "UTC"
} as const;
