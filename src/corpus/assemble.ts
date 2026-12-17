import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { ExperimentId } from "@/src/engine/types";

export type CorpusFile = {
  fileId: string;
  relativePath: string;
  sha256: string;
  bytes: number;
  lineCount: number;
  content: string;
};

export type EvidencePacket = {
  experimentId: ExperimentId;
  revision: string;
  files: CorpusFile[];
  omitted: string[];
  bytes: number;
  sha256: string;
  text: string;
};

const forbidden = /(^|\/)(verifier|receipts|reports|docs-reference)(\/|$)|AFTERSHOCK_BUILD_PROMPT|README|BENCHMARK|DEMO|THIRD_PARTY|date-repaired|2\.29\.2|pull\/3153|expectedStatus|willFail|broken|target/i;
const secretPattern = /(api[_-]?key|secret|token|password|bearer\s+[a-z0-9._-]+)/i;

function numberLines(content: string): string {
  return content.split("\n").map((line, index) => `${String(index + 1).padStart(4, "0")} ${line}`).join("\n");
}

function readAllowlisted(root: string, relativePath: string): CorpusFile {
  if (forbidden.test(relativePath)) throw new Error(`forbidden corpus path: ${relativePath}`);
  const absolute = path.resolve(root, relativePath);
  const real = fs.realpathSync(absolute);
  if (!real.startsWith(fs.realpathSync(root) + path.sep)) throw new Error(`symlink escape rejected: ${relativePath}`);
  const stat = fs.statSync(real);
  if (!stat.isFile()) throw new Error(`not a file: ${relativePath}`);
  if (stat.size > 400_000) throw new Error(`corpus file too large: ${relativePath}`);
  const buffer = fs.readFileSync(real);
  if (buffer.includes(0)) throw new Error(`binary file rejected: ${relativePath}`);
  const content = buffer.toString("utf8");
  if (secretPattern.test(content)) throw new Error(`credential-like material rejected: ${relativePath}`);
  return {
    fileId: relativePath,
    relativePath,
    sha256: createHash("sha256").update(buffer).digest("hex"),
    bytes: buffer.byteLength,
    lineCount: content.split("\n").length,
    content
  };
}


function dependencyClosure(root: string, packageAlias: "date-base" | "date-candidate", entry: string): string[] {
  const packageRoot = path.join(root, "node_modules", packageAlias);
  const seen = new Set<string>();
  const visit = (relativeFile: string) => {
    if (seen.has(relativeFile)) return;
    seen.add(relativeFile);
    const absolute = path.join(packageRoot, relativeFile);
    if (!fs.existsSync(absolute)) return;
    const source = fs.readFileSync(absolute, "utf8");
    for (const match of source.matchAll(/require\(["'](\.\.?\/[^"']+)["']\)/g)) {
      const raw = path.posix.normalize(path.posix.join(path.posix.dirname(relativeFile), match[1]));
      const dependency = raw.endsWith(".js") ? raw : path.posix.join(raw, "index.js");
      visit(dependency);
    }
  };
  visit(entry);
  return [...seen].sort().map((file) => path.posix.join("node_modules", packageAlias, file));
}

export function corpusPaths(experimentId: ExperimentId, root = process.cwd()): string[] {
  const common = ["fixtures/contracts/inputContract.ts"];
  if (experimentId === "calendar-release") {
    return [
      ...common,
      "fixtures/calendar/preReleaseManifest.ts",
      "fixtures/calendar/sharedCalendar.ts",
      "fixtures/calendar/logisticsPolicy.ts",
      "fixtures/calendar/logisticsWrapper.ts",
      "fixtures/calendar/calendarConsumers.ts",
      ...dependencyClosure(root, "date-base", "intervalToDuration/index.js"),
      ...dependencyClosure(root, "date-candidate", "intervalToDuration/index.js")
    ];
  }
  return [
    ...common,
    "fixtures/scheduling/schedulingSdk.ts",
    "fixtures/scheduling/tenantPolicies.ts",
    "fixtures/scheduling/schedulingConsumers.ts"
  ];
}

export function assemblePacket(
  experimentId: ExperimentId,
  options: { excludeFileId?: string; root?: string } = {}
): EvidencePacket {
  const root = options.root || process.cwd();
  const omitted: string[] = [];
  const files = corpusPaths(experimentId, root)
    .filter((file) => {
      if (options.excludeFileId === file) {
        omitted.push(file);
        return false;
      }
      return true;
    })
    .sort()
    .map((file) => readAllowlisted(root, file));

  return buildPacket(experimentId, files, omitted, "packet-v1");
}

function buildPacket(experimentId: ExperimentId, files: CorpusFile[], omitted: string[], revision: string): EvidencePacket {
  const inventory = files
    .map((file) => `${file.fileId} sha256=${file.sha256} bytes=${file.bytes} lines=${file.lineCount}`)
    .join("\n");
  const body = files
    .map((file) => `\n--- FILE ${file.fileId} sha256=${file.sha256.slice(0, 12)} ---\n${numberLines(file.content)}`)
    .join("\n");
  const bytes = Buffer.byteLength(body, "utf8");
  const text = [
    `Experiment: ${experimentId}`,
    "Admissible pre-release evidence only. Line numbers are explicit. Inputs are bounded UTC ISO datetimes or documented enums.",
    `Files: ${files.length}; payload bytes: ${bytes}`,
    "Inventory:",
    inventory,
    body
  ].join("\n");
  return {
    experimentId,
    revision,
    files,
    omitted,
    bytes,
    sha256: createHash("sha256").update(text).digest("hex"),
    text
  };
}

export function filterPacket(packet: EvidencePacket, includeFileIds: string[], revision: string): EvidencePacket {
  const include = new Set(includeFileIds);
  const files = packet.files.filter((file) => include.has(file.fileId));
  const newlyOmitted = packet.files.filter((file) => !include.has(file.fileId)).map((file) => file.fileId);
  return buildPacket(packet.experimentId, files, [...packet.omitted, ...newlyOmitted], revision);
}
