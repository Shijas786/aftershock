import type { EvidencePacket } from "@/src/corpus/assemble";
import type { ExperimentDefinition, ImpactPrediction } from "./types";

const verdicts = new Set(["regression", "unaffected", "uncertain"]);
const failureKinds = new Set(["exception", "wrong_value", "missing_event", "none", "unknown"]);


function evidenceGroundedCallStep(step: string, canonical: string[], packet: EvidencePacket): boolean {
  if (canonical.includes(step)) return true;
  if (step.length > 180) return false;
  if (packet.files.some((file) => step === file.fileId || step.startsWith(`${file.fileId}:`))) return true;
  return step.length >= 6 && /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(step) && packet.text.includes(step);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validatePrediction(
  raw: unknown,
  experiment: ExperimentDefinition,
  packet: EvidencePacket
): { prediction?: ImpactPrediction; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(raw) || !Array.isArray(raw.assessments)) return { errors: ["top-level assessments array missing"] };
  const roster = new Map(experiment.consumers.map((consumer) => [consumer.id, consumer]));
  const seen = new Set<string>();
  const files = new Map(packet.files.map((file) => [file.fileId, file.lineCount]));
  const assessments: ImpactPrediction["assessments"] = [];

  for (const [index, item] of raw.assessments.entries()) {
    if (!isRecord(item)) {
      errors.push(`assessment ${index} is not an object`);
      continue;
    }
    const consumerId = String(item.consumerId || "");
    const consumer = roster.get(consumerId);
    if (!consumer) errors.push(`unknown consumerId ${consumerId || "<missing>"}`);
    if (seen.has(consumerId)) errors.push(`duplicate consumerId ${consumerId}`);
    seen.add(consumerId);
    if (!verdicts.has(String(item.verdict))) errors.push(`${consumerId}: invalid verdict`);
    if (!failureKinds.has(String(item.failureKind))) errors.push(`${consumerId}: invalid failureKind`);
    if (!Array.isArray(item.input)) errors.push(`${consumerId}: input is not an array`);
    if (!Array.isArray(item.callPath)) errors.push(`${consumerId}: callPath is not an array`);
    if (!Array.isArray(item.citations)) errors.push(`${consumerId}: citations is not an array`);

    const inputEntries: Array<{ key: string; value: string }> = [];
    if (Array.isArray(item.input)) {
      const keys = new Set<string>();
      for (const entry of item.input) {
        if (!isRecord(entry) || typeof entry.key !== "string" || typeof entry.value !== "string") {
          errors.push(`${consumerId}: malformed input entry`);
          continue;
        }
        if (consumer && !consumer.inputFields.includes(entry.key)) errors.push(`${consumerId}: undeclared input field ${entry.key}`);
        if (entry.value.length > 120) errors.push(`${consumerId}: oversized input value`);
        if (keys.has(entry.key)) errors.push(`${consumerId}: duplicate input key ${entry.key}`);
        keys.add(entry.key);
        inputEntries.push({ key: entry.key, value: entry.value });
      }
      if (item.verdict === "regression" && consumer) {
        for (const required of consumer.inputFields) {
          if (!keys.has(required)) errors.push(`${consumerId}: missing regression input ${required}`);
        }
      }
    }

    const callPath = Array.isArray(item.callPath) ? item.callPath.map(String) : [];
    if (item.verdict === "regression" && consumer) {
      if (callPath.length === 0) errors.push(`${consumerId}: regression callPath empty`);
      for (const step of callPath) {
        if (!evidenceGroundedCallStep(step, consumer.callPath, packet)) errors.push(`${consumerId}: unsupported call path step ${step}`);
      }
    }

    const citations: ImpactPrediction["assessments"][number]["citations"] = [];
    if (Array.isArray(item.citations)) {
      for (const citation of item.citations) {
        if (!isRecord(citation) || typeof citation.fileId !== "string") {
          errors.push(`${consumerId}: malformed citation`);
          continue;
        }
        const lineCount = files.get(citation.fileId);
        const startLine = Number(citation.startLine);
        const endLine = Number(citation.endLine);
        if (!lineCount) errors.push(`${consumerId}: citation file not in packet ${citation.fileId}`);
        else if (!Number.isInteger(startLine) || !Number.isInteger(endLine) || startLine < 1 || endLine < startLine || endLine > lineCount) {
          errors.push(`${consumerId}: citation lines out of range ${citation.fileId}:${startLine}-${endLine}`);
        }
        citations.push({ fileId: citation.fileId, startLine, endLine });
      }
    }
    if (item.verdict !== "uncertain" && citations.length === 0) errors.push(`${consumerId}: missing citations`);

    assessments.push({
      consumerId,
      verdict: item.verdict as ImpactPrediction["assessments"][number]["verdict"],
      failureKind: item.failureKind as ImpactPrediction["assessments"][number]["failureKind"],
      input: inputEntries,
      baselineExpected: String(item.baselineExpected || ""),
      candidateExpected: String(item.candidateExpected || ""),
      callPath,
      citations,
      explanation: String(item.explanation || ""),
      proposedRepair: String(item.proposedRepair || "")
    });
  }

  for (const consumer of experiment.consumers) {
    if (!seen.has(consumer.id)) errors.push(`omitted consumer ${consumer.id}`);
  }
  if (errors.length) return { errors };
  return { prediction: { assessments }, errors: [] };
}
