import { createHash } from "node:crypto";
import { assemblePacket, filterPacket, type EvidencePacket } from "@/src/corpus/assemble";
import { boundedRetrieval } from "@/src/corpus/retrieve";
import { writeReceipt } from "@/src/runner/receipts";
import { evaluateExperiment } from "@/src/runner/evaluate";
import { verifyPredictionInWorker } from "@/src/runner/verifyPredictionExecute";
import { entriesToInput } from "./types";
import { getExperiment } from "./experiments";
import { impactSchema, reviewerInstructions } from "./schema";
import { validatePrediction } from "./validatePrediction";
import type { ExperimentId, ImpactPrediction } from "./types";

type ChatResponse = {
  choices?: Array<{ message?: { content?: string | null }; finish_reason?: string }>;
  usage?: Record<string, unknown>;
};

export type LiveEvidenceMethod = "full" | "diff-only" | "retrieval";

type LiveSavantResult = {
  packet: { sha256: string; bytes: number; files: number; omitted: string[]; method: LiveEvidenceMethod };
  prediction: ImpactPrediction;
  verification: Array<{ reproduced?: boolean | null; [key: string]: unknown }>;
  truth: unknown;
  receipts: { prediction: { id: string; digest: string; file: string }; verdict: { id: string; digest: string; file: string } };
  retrieval: { byteCap: number; selectedBytes: number; selectedFiles: string[] } | null;
  usage?: Record<string, unknown>;
  latencyMs: number;
  attempts: number;
};
let activeRun: Promise<LiveSavantResult> | null = null;

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}


async function readStreamingChatResponse(response: Response): Promise<ChatResponse> {
  if (!response.body) throw new Error("SubQ stream had no response body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  let finishReason = "";
  let usage: Record<string, unknown> | undefined;
  let doneSeen = false;

  const handleEvent = (event: string) => {
    for (const line of event.split("\n")) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") {
        doneSeen = true;
        continue;
      }
      const chunk = JSON.parse(payload) as {
        choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
        usage?: Record<string, unknown>;
      };
      const choice = chunk.choices?.[0];
      if (typeof choice?.delta?.content === "string") content += choice.delta.content;
      if (choice?.finish_reason) finishReason = choice.finish_reason;
      if (chunk.usage) usage = chunk.usage;
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let separator = buffer.indexOf("\n\n");
    while (separator >= 0) {
      handleEvent(buffer.slice(0, separator));
      buffer = buffer.slice(separator + 2);
      separator = buffer.indexOf("\n\n");
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) handleEvent(buffer);
  if (!doneSeen) throw new Error("SubQ stream ended before [DONE]");
  return { choices: [{ message: { content }, finish_reason: finishReason }], usage };
}

async function postChatCompletion(body: unknown): Promise<{ status: number; json: ChatResponse; latencyMs: number; attempts: number }> {
  const started = performance.now();
  let attempts = 0;
  let lastStatus = 0;
  let lastText = "";
  for (const waitMs of [0, 1200, 3600]) {
    if (waitMs) await sleep(waitMs + Math.floor(Math.random() * 500));
    attempts += 1;
    const response = await fetch("https://api.subq.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.SUBQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(600_000),
      body: JSON.stringify({ ...(body as Record<string, unknown>), stream: true })
    });
    lastStatus = response.status;
    if (response.status !== 429) {
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`SubQ API ${response.status}: ${text.slice(0, 500)}`);
      }
      const json = await readStreamingChatResponse(response);
      return { status: response.status, json, latencyMs: Math.round(performance.now() - started), attempts };
    }
    lastText = await response.text();
  }
  throw new Error(`SubQ API rate limited after ${attempts} attempts (${lastStatus}): ${lastText.slice(0, 240)}`);
}

export function verifyPredictionInputs(experimentId: ExperimentId, prediction: ImpactPrediction) {
  const experiment = getExperiment(experimentId);
  const consumers = new Map(experiment.consumers.map((consumer) => [consumer.id, consumer]));
  return prediction.assessments.map((assessment) => {
    const consumer = consumers.get(assessment.consumerId);
    if (!consumer || assessment.verdict !== "regression") {
      return { consumerId: assessment.consumerId, verdict: assessment.verdict, reproduced: null as boolean | null, reason: consumer ? "not_a_regression_prediction" : "unknown_consumer" };
    }
    const input = entriesToInput(assessment.input);
    const runVersion = (version: "base" | "candidate" | "repaired") => {
      try {
        return { ok: true, canonical: String(consumer.run(version, input)) };
      } catch (error) {
        return { ok: false, canonical: `error:${(error as Error).name || "Error"}` };
      }
    };
    const baseline = runVersion("base");
    const candidate = runVersion("candidate");
    const repaired = runVersion("repaired");
    const reproduced = baseline.canonical !== candidate.canonical && baseline.canonical === assessment.baselineExpected && candidate.canonical === assessment.candidateExpected;
    return {
      consumerId: assessment.consumerId,
      verdict: assessment.verdict,
      input,
      baseline,
      candidate,
      repaired,
      reproduced,
      repairVerified: repaired.canonical === baseline.canonical
    };
  });
}

export function packetForMethod(
  experimentId: ExperimentId,
  method: LiveEvidenceMethod,
  excludeFileId: string | undefined,
  sharedTaskBytes: number
): { packet: EvidencePacket; retrieval?: { byteCap: number; selectedBytes: number; selectedFiles: string[] } } {
  const full = assemblePacket(experimentId, { excludeFileId });
  if (method === "full") return { packet: full };
  if (method === "diff-only") {
    const include = full.files.filter((file) => (
      file.fileId === "fixtures/contracts/inputContract.ts" ||
      file.fileId === "fixtures/calendar/preReleaseManifest.ts" ||
      file.fileId === "fixtures/scheduling/schedulingSdk.ts" ||
      file.fileId === "node_modules/date-base/intervalToDuration/index.js" ||
      file.fileId === "node_modules/date-candidate/intervalToDuration/index.js"
    )).map((file) => file.fileId);
    return { packet: filterPacket(full, include, "packet-v1-diff-only") };
  }
  const byteCap = Math.max(2_000, 24_000 - sharedTaskBytes);
  const retrieval = boundedRetrieval(
    full.files,
    "intervalToDuration containsWindow inclusive boundary duration tenant policy wrapper adapter input contract regression",
    byteCap
  );
  return {
    packet: filterPacket(full, retrieval.selected, "packet-v1-bounded-retrieval"),
    retrieval: { byteCap, selectedBytes: retrieval.bytes, selectedFiles: retrieval.selected }
  };
}

export async function runLiveSavantReview(
  experimentId: ExperimentId,
  options: { excludeFileId?: string; confirm?: boolean; method?: LiveEvidenceMethod } = {}
) {
  if (!options.confirm) throw new Error("Live review requires explicit confirmation because it may bill API usage.");
  if (!process.env.SUBQ_API_KEY) throw new Error("SUBQ_API_KEY is missing; offline local replay remains available.");
  if (activeRun) throw new Error("A live Savant run is already active.");
  activeRun = (async () => {
    const experiment = getExperiment(experimentId);
    const method = options.method || "full";
    const roster = experiment.consumers.map((consumer) => ({
      consumerId: consumer.id,
      inputFields: consumer.inputFields,
      businessContract: consumer.businessContract,
      supportedCallPath: consumer.callPath
    }));
    const sharedTask = `Consumer roster and canonical output contract:\n${JSON.stringify(roster, null, 2)}\nReturn one assessment for every consumerId.`;
    const selection = packetForMethod(experimentId, method, options.excludeFileId, Buffer.byteLength(sharedTask, "utf8"));
    const packet = selection.packet;
    const userPacket = `${packet.text}\n\n${sharedTask}`;
    const body = {
      model: "subq-savant-1.4",
      messages: [
        { role: "system", content: reviewerInstructions },
        { role: "user", content: userPacket }
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "release_impact", strict: true, schema: impactSchema }
      }
    };
    const response = await postChatCompletion(body);
    const content = response.json.choices?.[0]?.message?.content;
    if (!content) throw new Error("Savant returned empty content; no successful prediction was recorded.");
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error("Savant returned malformed JSON; no successful prediction was recorded.");
    }
    const validation = validatePrediction(parsed, experiment, packet);
    if (!validation.prediction) {
      const invalidReceipt = writeReceipt("prediction", {
        status: "invalid",
        experimentId,
        evidenceMethod: method,
        packetSha256: packet.sha256,
        packetBytes: packet.bytes,
        responseSha256: sha256(content),
        errors: validation.errors,
        usage: response.json.usage,
        latencyMs: response.latencyMs,
        attempts: response.attempts
      });
      const error = new Error(`Savant prediction failed validation: ${validation.errors.slice(0, 5).join("; ")}`);
      Object.assign(error, { usage: response.json.usage, latencyMs: response.latencyMs, attempts: response.attempts, invalidPredictionReceipt: invalidReceipt.id });
      throw error;
    }
    const predictionReceipt = writeReceipt("prediction", {
      status: "sealed",
      experimentId,
      model: "subq-savant-1.4",
      evidenceMethod: method,
      promptRevision: packet.revision,
      packetSha256: packet.sha256,
      packetBytes: packet.bytes,
      responseSha256: sha256(content),
      prediction: validation.prediction,
      usage: response.json.usage,
      latencyMs: response.latencyMs,
      attempts: response.attempts
    });
    const verification = await verifyPredictionInWorker(experimentId, validation.prediction);
    const truth = evaluateExperiment(experimentId);
    const verdictReceipt = writeReceipt("verdict", {
      predictionReceipt: predictionReceipt.id,
      predictionDigest: predictionReceipt.digest,
      verification,
      truth: truth.truth
    });
    return {
      packet: { sha256: packet.sha256, bytes: packet.bytes, files: packet.files.length, omitted: packet.omitted, method },
      retrieval: selection.retrieval || null,
      prediction: validation.prediction,
      verification,
      truth: truth.truth,
      receipts: { prediction: predictionReceipt, verdict: verdictReceipt },
      usage: response.json.usage,
      latencyMs: response.latencyMs,
      attempts: response.attempts
    };
  })();
  try {
    return await activeRun;
  } finally {
    activeRun = null;
  }
}
