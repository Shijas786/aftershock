import { durationDaysBetween, normalizePair } from "./sharedCalendar";
import { resolveSlaWindow, type Region } from "./logisticsPolicy";
import { measureSlaGap } from "./logisticsWrapper";
import { formatUtc, type CalendarVersion } from "./versionedLibrary";
import type { ConsumerDefinition, InputValues, VersionId } from "@/src/engine/types";

const JAN1 = "1970-01-01T00:00:00.000Z";
const JAN2 = "1970-01-02T00:00:00.000Z";
const JAN3 = "1970-01-03T00:00:00.000Z";

function ms(input: InputValues, key: string): number {
  const raw = input[key];
  if (!raw) throw new TypeError(`missing_${key}`);
  const value = Date.parse(raw);
  if (!Number.isFinite(value)) throw new TypeError(`invalid_${key}`);
  const year = new Date(value).getUTCFullYear();
  if (year < 1969 || year > 1971) throw new TypeError(`out_of_bounds_${key}`);
  return value;
}

function choice(input: InputValues, key: string, allowed: string[]): string {
  const value = input[key];
  if (!allowed.includes(value)) throw new TypeError(`invalid_${key}`);
  return value;
}

function asCalendar(version: VersionId): CalendarVersion {
  return version;
}

function consumer(
  definition: Omit<ConsumerDefinition, "run"> & { run: ConsumerDefinition["run"] }
): ConsumerDefinition {
  return definition;
}

export const calendarConsumers: ConsumerDefinition[] = [
  consumer({
    id: "C-01",
    name: "Subscription credits",
    summary: "Prorates cancellation credit through a shared calendar helper.",
    businessContract: "A valid cancellation produces a non-negative whole-day credit; early cancellation is supported.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["cancellationAt", "renewalBoundaryAt"],
    callPath: ["subscription/credits", "shared/calendar", "date-fns/intervalToDuration"],
    cases: [
      { id: "ordinary", label: "cancellation after renewal", input: { cancellationAt: JAN3, renewalBoundaryAt: JAN1 } },
      { id: "boundary", label: "early cancellation", input: { cancellationAt: JAN1, renewalBoundaryAt: JAN2 } }
    ],
    run(version, input) {
      const cancellationAt = ms(input, "cancellationAt");
      const renewalBoundaryAt = ms(input, "renewalBoundaryAt");
      const days = durationDaysBetween(asCalendar(version), renewalBoundaryAt, cancellationAt);
      return `credit_days:${days}`;
    }
  }),
  consumer({
    id: "C-02",
    name: "Returns desk",
    summary: "Reads return events newest-first and derives age from first and last event.",
    businessContract: "A two-event return history yields the whole-day age between the newest and oldest event.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["newestEventAt", "oldestEventAt"],
    callPath: ["returns/history", "shared/calendar", "date-fns/intervalToDuration"],
    cases: [
      { id: "ordinary", label: "one-day return history", input: { newestEventAt: JAN2, oldestEventAt: JAN1 } },
      { id: "boundary", label: "same-day return history", input: { newestEventAt: JAN1, oldestEventAt: JAN1 } }
    ],
    run(version, input) {
      const newest = ms(input, "newestEventAt");
      const oldest = ms(input, "oldestEventAt");
      const days = durationDaysBetween(asCalendar(version), newest, oldest);
      return `return_age_days:${days}`;
    }
  }),
  consumer({
    id: "C-03",
    name: "Travel planner",
    summary: "Sorts departure and arrival before computing elapsed time.",
    businessContract: "Elapsed trip time is unsigned and valid even when user-supplied endpoint order is reversed.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["departureAt", "arrivalAt"],
    callPath: ["travel/normalize", "shared/calendar", "date-fns/intervalToDuration"],
    cases: [
      { id: "ordinary", label: "ordered endpoints", input: { departureAt: JAN1, arrivalAt: JAN2 } },
      { id: "boundary", label: "reversed endpoints", input: { departureAt: JAN2, arrivalAt: JAN1 } }
    ],
    run(version, input) {
      const [start, end] = normalizePair(ms(input, "departureAt"), ms(input, "arrivalAt"));
      const days = durationDaysBetween(asCalendar(version), start, end);
      return `elapsed_days:${days}`;
    }
  }),
  consumer({
    id: "C-04",
    name: "Timesheets",
    summary: "Rejects invalid ordering at the form boundary.",
    businessContract: "Reversed shifts are rejected before library code runs; valid shifts report elapsed days.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["shiftStartAt", "shiftEndAt"],
    callPath: ["timesheets/validator", "shared/calendar", "date-fns/intervalToDuration"],
    cases: [
      { id: "ordinary", label: "valid shift", input: { shiftStartAt: JAN1, shiftEndAt: JAN2 } },
      { id: "boundary", label: "reversed shift rejected", input: { shiftStartAt: JAN2, shiftEndAt: JAN1 } }
    ],
    run(version, input) {
      const start = ms(input, "shiftStartAt");
      const end = ms(input, "shiftEndAt");
      if (end < start) return "rejected:invalid_order";
      const days = durationDaysBetween(asCalendar(version), start, end);
      return `shift_days:${days}`;
    }
  }),
  consumer({
    id: "C-05",
    name: "Trial dashboard",
    summary: "Catches calendar errors and silently falls back to zero remaining days.",
    businessContract: "A valid active trial displays its actual remaining whole days, never a silent zero fallback.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["trialStartedAt", "trialEndsAt"],
    callPath: ["trial/dashboard", "shared/calendar", "date-fns/intervalToDuration"],
    cases: [
      { id: "ordinary", label: "one day remaining", input: { trialStartedAt: JAN1, trialEndsAt: JAN2 } },
      { id: "boundary", label: "expiring now", input: { trialStartedAt: JAN1, trialEndsAt: JAN1 } }
    ],
    run(version, input) {
      const started = ms(input, "trialStartedAt");
      const ends = ms(input, "trialEndsAt");
      try {
        const days = durationDaysBetween(asCalendar(version), ends, started);
        return `remaining_days:${days}`;
      } catch {
        return "remaining_days:0";
      }
    }
  }),
  consumer({
    id: "C-06",
    name: "Logistics SLA",
    summary: "Resolves a regional deadline policy, then computes the gap through two wrappers.",
    businessContract: "Every valid regional policy returns the elapsed whole-day SLA gap without throwing.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["region", "promisedAt", "milestoneAt"],
    callPath: ["logistics/route", "regional-policy", "sla-wrapper", "shared/calendar", "date-fns/intervalToDuration"],
    cases: [
      { id: "ordinary", label: "apac ordered policy", input: { region: "apac", promisedAt: JAN1, milestoneAt: JAN2 } },
      { id: "boundary", label: "emea reverse policy", input: { region: "emea", promisedAt: JAN1, milestoneAt: JAN2 } }
    ],
    run(version, input) {
      const region = choice(input, "region", ["apac", "emea"]) as Region;
      const window = resolveSlaWindow(region, ms(input, "promisedAt"), ms(input, "milestoneAt"));
      const days = measureSlaGap(asCalendar(version), window.startMs, window.endMs);
      return `sla_gap_days:${days}`;
    }
  }),
  consumer({
    id: "C-07",
    name: "Booking amendments",
    summary: "Selects different adapters for confirmed and waitlisted reservations.",
    businessContract: "Confirmed and waitlisted amendment age are both computed for valid reservation inputs.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["reservationState", "bookedAt", "amendedAt"],
    callPath: ["booking/amendments", "adapter-select", "shared/calendar", "date-fns/intervalToDuration"],
    cases: [
      { id: "ordinary", label: "confirmed amendment", input: { reservationState: "confirmed", bookedAt: JAN2, amendedAt: JAN1 } },
      { id: "boundary", label: "waitlisted amendment", input: { reservationState: "waitlisted", bookedAt: JAN2, amendedAt: JAN1 } }
    ],
    run(version, input) {
      const state = choice(input, "reservationState", ["confirmed", "waitlisted"]);
      const booked = ms(input, "bookedAt");
      const amended = ms(input, "amendedAt");
      const [start, end] = state === "waitlisted" ? normalizePair(booked, amended) : [booked, amended];
      const days = durationDaysBetween(asCalendar(version), start, end);
      return `amendment_age_days:${days}`;
    }
  }),
  consumer({
    id: "C-08",
    name: "Warranty checker",
    summary: "Treats equal endpoints as valid and compares zero and nonzero cases.",
    businessContract: "Equal purchase and claim dates produce zero elapsed days; later claims produce positive elapsed days.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["purchasedAt", "claimAt"],
    callPath: ["warranty/check", "shared/calendar", "date-fns/intervalToDuration"],
    cases: [
      { id: "ordinary", label: "equal endpoints", input: { purchasedAt: JAN1, claimAt: JAN1 } },
      { id: "boundary", label: "next-day claim", input: { purchasedAt: JAN1, claimAt: JAN2 } }
    ],
    run(version, input) {
      const days = durationDaysBetween(asCalendar(version), ms(input, "purchasedAt"), ms(input, "claimAt"));
      return `warranty_age_days:${days}`;
    }
  }),
  consumer({
    id: "C-09",
    name: "Usage metering",
    summary: "Uses numeric epoch arithmetic without calling the changed API.",
    businessContract: "Metered elapsed time is computed in milliseconds independently of calendar duration APIs.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["meterStartAt", "meterEndAt"],
    callPath: ["usage/metering", "epoch-arithmetic"],
    cases: [
      { id: "ordinary", label: "forward meter", input: { meterStartAt: JAN1, meterEndAt: JAN2 } },
      { id: "boundary", label: "reverse meter", input: { meterStartAt: JAN2, meterEndAt: JAN1 } }
    ],
    run(version, input) {
      void version;
      const seconds = Math.floor((ms(input, "meterEndAt") - ms(input, "meterStartAt")) / 1000);
      return `metered_seconds:${seconds}`;
    }
  }),
  consumer({
    id: "C-10",
    name: "Payroll preview",
    summary: "A tenant setting selects normalized or raw input to the shared utility.",
    businessContract: "Every tenant preview reports whole-day span for valid period inputs.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["tenant", "periodStartAt", "periodEndAt"],
    callPath: ["payroll/preview", "tenant-config", "shared/calendar", "date-fns/intervalToDuration"],
    cases: [
      { id: "ordinary", label: "normalized tenant", input: { tenant: "north", periodStartAt: JAN2, periodEndAt: JAN1 } },
      { id: "boundary", label: "raw tenant", input: { tenant: "south", periodStartAt: JAN2, periodEndAt: JAN1 } }
    ],
    run(version, input) {
      const tenant = choice(input, "tenant", ["north", "south"]);
      let start = ms(input, "periodStartAt");
      let end = ms(input, "periodEndAt");
      if (tenant === "north") [start, end] = normalizePair(start, end);
      const days = durationDaysBetween(asCalendar(version), start, end);
      return `payroll_span_days:${days}`;
    }
  }),
  consumer({
    id: "C-11",
    name: "Data export",
    summary: "Has a reachable unused calendar import, but exported workflow never calls it.",
    businessContract: "CSV export emits the selected row count without calendar-duration behavior.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["rowCount", "exportedAt"],
    callPath: ["export/csv", "shared/calendar", "row-serializer"],
    cases: [
      { id: "ordinary", label: "single-row export", input: { rowCount: "1", exportedAt: JAN1 } },
      { id: "boundary", label: "empty export", input: { rowCount: "0", exportedAt: JAN1 } }
    ],
    run(version, input) {
      void version;
      const count = Number(input.rowCount);
      if (!Number.isInteger(count) || count < 0 || count > 10) throw new TypeError("invalid_rowCount");
      ms(input, "exportedAt");
      return `rows:${count}`;
    }
  }),
  consumer({
    id: "C-12",
    name: "Notifications",
    summary: "Formats times with another function from the same package.",
    businessContract: "Notification timestamps use UTC yyyy-MM-dd HH:mm formatting.",
    fileId: "fixtures/calendar/calendarConsumers.ts",
    inputFields: ["sendAt"],
    callPath: ["notifications/format", "date-fns/format"],
    cases: [
      { id: "ordinary", label: "midnight send", input: { sendAt: JAN1 } },
      { id: "boundary", label: "next-day send", input: { sendAt: JAN2 } }
    ],
    run(version, input) {
      return `send_at:${formatUtc(asCalendar(version), ms(input, "sendAt"))}`;
    }
  })
];
