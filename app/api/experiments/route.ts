import { NextResponse } from "next/server";
import { assemblePacket } from "@/src/corpus/assemble";
import { experiments } from "@/src/engine/experiments";
import { buildImpactGraph } from "@/src/engine/graph";
import type { ExperimentId } from "@/src/engine/types";
import { normalizeOrderMigration } from "@/verifier/migrations/normalizeOrderMigration";

export const runtime = "nodejs";

export async function GET() {
  const data = Object.values(experiments).map((experiment) => {
    const packet = assemblePacket(experiment.id as ExperimentId);
    return {
      id: experiment.id,
      title: experiment.title,
      release: experiment.release,
      contract: experiment.contract,
      consumers: experiment.consumers.map(({ run: _run, ...consumer }) => consumer),
      graph: buildImpactGraph(experiment.id as ExperimentId),
      migration: experiment.id === "calendar-release" ? normalizeOrderMigration : null,
      packet: {
        sha256: packet.sha256,
        bytes: packet.bytes,
        files: packet.files.map(({ content: _content, ...file }) => file),
        omitted: packet.omitted,
        preview: packet.text.slice(0, 6000)
      }
    };
  });
  return NextResponse.json({ experiments: data, liveAvailable: Boolean(process.env.SUBQ_API_KEY) });
}
