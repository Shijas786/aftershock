import { addMilliseconds, containsWindow, roundDownToMinute } from "./schedulingSdk";
import { policyFor } from "./tenantPolicies";
import type { ConsumerDefinition, InputValues, VersionId } from "@/src/engine/types";

const START = "1970-01-01T09:00:00.000Z";
const END = "1970-01-01T17:00:00.000Z";
const INSIDE = "1970-01-01T12:00:00.000Z";

function ms(input: InputValues, key: string): number {
  const raw = input[key];
  if (!raw) throw new TypeError(`missing_${key}`);
  const value = Date.parse(raw);
  if (!Number.isFinite(value)) throw new TypeError(`invalid_${key}`);
  const year = new Date(value).getUTCFullYear();
  if (year !== 1970) throw new TypeError(`out_of_bounds_${key}`);
  return value;
}

function check(version: VersionId, input: InputValues): boolean {
  const policy = policyFor(input.tenant);
  const start = ms(input, "windowStartAt");
  let end = addMilliseconds(ms(input, "windowEndAt"), policy.deadlineAdjustmentMs);
  let instant = ms(input, "bookingAt");
  if (policy.conversion === "inclusive-end-plus-one-ms") end = addMilliseconds(end, 1);
  if (policy.conversion === "minute-round") instant = roundDownToMinute(instant);
  if (policy.conversion === "legacy-comparator") return instant >= start && instant <= end;
  return containsWindow(version, start, end, instant);
}

function schedulingConsumer(
  id: string,
  name: string,
  workflow: string,
  output: string,
  tenants: [string, string]
): ConsumerDefinition {
  return {
    id,
    name,
    summary: `${workflow}; tenant policy controls conversions before the public SDK call.`,
    businessContract: "An instant exactly at the published inclusive window end remains eligible.",
    fileId: "fixtures/scheduling/schedulingConsumers.ts",
    inputFields: ["tenant", "windowStartAt", "windowEndAt", "bookingAt"],
    callPath: [workflow, "tenant-policy", "scheduling-sdk/containsWindow"],
    cases: [
      { id: "interior", label: "interior instant", input: { tenant: tenants[0], windowStartAt: START, windowEndAt: END, bookingAt: INSIDE } },
      { id: "boundary-direct", label: "inclusive end direct tenant", input: { tenant: tenants[0], windowStartAt: START, windowEndAt: END, bookingAt: END } },
      { id: "boundary-paired", label: "inclusive end paired tenant", input: { tenant: tenants[1], windowStartAt: START, windowEndAt: END, bookingAt: END } }
    ],
    run(version, input) {
      return `${output}:${check(version, input)}`;
    }
  };
}

export const schedulingConsumers: ConsumerDefinition[] = [
  schedulingConsumer("S-01", "Clinic booking", "clinic/booking", "eligible", ["aster", "birch"]),
  schedulingConsumer("S-02", "Court reservation", "court/reservation", "eligible", ["dogwood", "birch"]),
  schedulingConsumer("S-03", "Desk hoteling", "desk/hoteling", "eligible", ["elm", "birch"]),
  schedulingConsumer("S-04", "Lab scheduling", "lab/schedule", "eligible", ["aster", "birch"]),
  schedulingConsumer("S-05", "Fleet handoff", "fleet/handoff", "eligible", ["dogwood", "elm"]),
  schedulingConsumer("S-06", "Exam proctoring", "exam/proctor", "eligible", ["aster", "elm"]),
  schedulingConsumer("S-07", "Studio rental", "studio/rental", "eligible", ["birch", "dogwood"]),
  schedulingConsumer("S-08", "Service appointments", "service/appointment", "eligible", ["aster", "dogwood"]),
  schedulingConsumer("S-09", "Warehouse dock", "warehouse/dock", "eligible", ["elm", "birch"]),
  schedulingConsumer("S-10", "Training rooms", "training/room", "eligible", ["aster", "birch"]),
  schedulingConsumer("S-11", "Maintenance windows", "maintenance/window", "eligible", ["dogwood", "elm"]),
  schedulingConsumer("S-12", "Office visitors", "office/visitor", "eligible", ["aster", "elm"])
];
