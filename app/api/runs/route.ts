import { NextRequest, NextResponse } from "next/server";
import { runExperimentInWorker } from "@/src/runner/execute";
import { writeReceipt } from "@/src/runner/receipts";
import type { ExperimentId } from "@/src/engine/types";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const host = request.headers.get("host") || "";
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) {
      return NextResponse.json({ error: "runner is restricted to loopback local operation" }, { status: 403 });
    }
    if (new URL(request.url).origin !== request.headers.get("origin") && request.headers.get("origin")) {
      return NextResponse.json({ error: "cross-origin run rejected" }, { status: 403 });
    }
    const body = await request.json();
    const experimentId = body.experimentId as ExperimentId;
    const repairMode = body.repairMode === "consumer-migration" && experimentId === "calendar-release" ? "consumer-migration" as const : "library-release" as const;
    if (!["calendar-release", "scheduling-window"].includes(experimentId)) {
      return NextResponse.json({ error: "unknown experiment" }, { status: 400 });
    }
    const report = await runExperimentInWorker(experimentId, repairMode);
    const receipt = writeReceipt("run", report);
    return NextResponse.json({ report, receipt: { id: receipt.id, digest: receipt.digest } });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
