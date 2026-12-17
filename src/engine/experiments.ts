import { calendarConsumers } from "@/fixtures/calendar/calendarConsumers";
import { schedulingConsumers } from "@/fixtures/scheduling/schedulingConsumers";
import type { ExperimentDefinition, ExperimentId } from "./types";

export const experiments: Record<ExperimentId, ExperimentDefinition> = {
  "calendar-release": {
    id: "calendar-release",
    title: "Calendar duration release",
    release: "date-fns 2.28.0 → 2.29.1; repair replay uses 2.29.2",
    contract: "Consumer inputs are UTC ISO datetimes in the published bounded domain. Canonical outputs use value:key or error:Name.",
    consumers: calendarConsumers
  },
  "scheduling-window": {
    id: "scheduling-window",
    title: "Scheduling window boundary",
    release: "containsWindow upper bound inclusive → exclusive; unchanged release is the negative control",
    contract: "Window endpoints and booking instants are UTC ISO datetimes. An instant exactly at the published inclusive end remains eligible. Canonical outputs use eligible:true|false.",
    consumers: schedulingConsumers
  }
};

export function getExperiment(id: string): ExperimentDefinition {
  const experiment = experiments[id as ExperimentId];
  if (!experiment) throw new Error(`Unknown experiment: ${id}`);
  return experiment;
}
