import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const normalizeOrderMigration = {
  id: "consumer-migration",
  name: "Normalize unsigned duration endpoint order",
  sourceFile: "fixtures/calendar/sharedCalendar.ts",
  rationale: "Reviewed fixture-only migration for consumers whose business contract requires an unsigned whole-day duration. It is not applied to direction-sensitive arithmetic such as usage metering.",
  diff: `--- a/fixtures/calendar/sharedCalendar.ts
+++ b/fixtures/calendar/sharedCalendar.ts
@@
 export function durationDaysBetween(version: CalendarVersion, startMs: number, endMs: number): number {
-  const duration = intervalToDuration(version, startMs, endMs);
+  const start = endMs < startMs ? endMs : startMs;
+  const end = endMs < startMs ? startMs : endMs;
+  const duration = intervalToDuration(version, start, end);
   return (duration.years ?? 0) * 365 + (duration.months ?? 0) * 30 + (duration.weeks ?? 0) * 7 + (duration.days ?? 0);
 }`
} as const;

export function materializeNormalizeOrderMigration(root = process.cwd()): { directory: string; consumersFile: string; digest: string } {
  const sourceDir = path.join(root, "fixtures", "calendar");
  const original = fs.readFileSync(path.join(sourceDir, "sharedCalendar.ts"), "utf8");
  const needle = "  const duration = intervalToDuration(version, startMs, endMs);";
  if (!original.includes(needle)) throw new Error("migration source no longer matches reviewed patch");
  const patched = original.replace(
    needle,
    "  const start = endMs < startMs ? endMs : startMs;\n  const end = endMs < startMs ? startMs : endMs;\n  const duration = intervalToDuration(version, start, end);"
  );
  const digest = createHash("sha256").update(patched).digest("hex").slice(0, 16);
  const directory = path.join(root, ".aftershock", "migrations", `normalize-order-${digest}`);
  fs.rmSync(directory, { recursive: true, force: true });
  fs.mkdirSync(directory, { recursive: true });
  for (const name of fs.readdirSync(sourceDir).filter((file) => file.endsWith(".ts"))) {
    fs.copyFileSync(path.join(sourceDir, name), path.join(directory, name));
  }
  fs.writeFileSync(path.join(directory, "sharedCalendar.ts"), patched);
  fs.writeFileSync(path.join(directory, "MIGRATION.diff"), normalizeOrderMigration.diff);
  return { directory, consumersFile: path.join(directory, "calendarConsumers.ts"), digest };
}
