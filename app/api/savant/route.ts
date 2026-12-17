import { NextRequest, NextResponse } from "next/server";
import { runLiveSavantReview } from "@/src/engine/savant";
import type { ExperimentId } from "@/src/engine/types";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  try {
    const host = request.headers.get("host") || "";
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) {
      return NextResponse.json({ error: "live review is restricted to loopback local operation" }, { status: 403 });
    }
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      return NextResponse.json({ error: "cross-origin live review rejected" }, { status: 403 });
    }
    const body = await request.json();
    if (!body.confirm) return NextResponse.json({ error: "Live review requires explicit confirmation because it may bill API usage." }, { status: 412 });
    if (!process.env.SUBQ_API_KEY) return NextResponse.json({ error: "SUBQ_API_KEY is missing; offline local replay remains available." }, { status: 412 });
    const method = ["full", "diff-only", "retrieval"].includes(body.method) ? body.method : "full";
    const result = await runLiveSavantReview(body.experimentId as ExperimentId, {
      confirm: true,
      excludeFileId: typeof body.excludeFileId === "string" ? body.excludeFileId : undefined,
      method
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
