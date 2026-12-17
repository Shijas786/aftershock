import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { getExperiment } from "./experiments";
import type { ExperimentId } from "./types";

export type ImpactNode = {
  id: string;
  label: string;
  kind: "library" | "shared" | "policy" | "wrapper" | "consumer";
  fileId: string;
  line: number;
  depth: number;
};

export type ImpactEdge = {
  id: string;
  source: string;
  target: string;
  kind: "runtime-path" | "reachable-unused" | "guard";
};

function lineOf(root: string, fileId: string, needle: string): number {
  try {
    const lines = fs.readFileSync(path.join(root, fileId), "utf8").split("\n");
    const index = lines.findIndex((line) => line.includes(needle));
    return index >= 0 ? index + 1 : 1;
  } catch {
    return 1;
  }
}


function extractImportEdges(root: string, fileId: string): Array<{ source: string; target: string; specifier: string }> {
  const absolute = path.join(root, fileId);
  if (!fs.existsSync(absolute)) return [];
  const sourceFile = ts.createSourceFile(fileId, fs.readFileSync(absolute, "utf8"), ts.ScriptTarget.ES2022, true);
  const edges: Array<{ source: string; target: string; specifier: string }> = [];
  const resolve = (specifier: string): string | null => {
    if (specifier.startsWith("@/")) {
      const aliased = specifier.slice(2);
      return fs.existsSync(path.join(root, `${aliased}.ts`)) ? `${aliased}.ts` : null;
    }
    if (!specifier.startsWith(".")) return null;
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(fileId), specifier));
    for (const candidate of [`${base}.ts`, path.posix.join(base, "index.ts")]) {
      if (fs.existsSync(path.join(root, candidate))) return candidate;
    }
    return null;
  };
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      const target = resolve(specifier);
      if (target) edges.push({ source: fileId, target, specifier });
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return edges;
}

function compilerImportEvidence(root: string, fileIds: string[]) {
  return fileIds.flatMap((fileId) => extractImportEdges(root, fileId));
}

function packageReleaseEvidence(root: string) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as { dependencies?: Record<string, string> };
  return {
    "date-base": manifest.dependencies?.["date-base"] || null,
    "date-candidate": manifest.dependencies?.["date-candidate"] || null
  };
}

function detectCycles(edges: ImpactEdge[]): string[][] {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) adjacency.set(edge.source, [...(adjacency.get(edge.source) || []), edge.target]);
  const cycles: string[][] = [];
  const visiting = new Set<string>();
  const stack: string[] = [];
  function visit(node: string) {
    if (visiting.has(node)) {
      cycles.push([...stack.slice(stack.indexOf(node)), node]);
      return;
    }
    visiting.add(node);
    stack.push(node);
    for (const next of adjacency.get(node) || []) visit(next);
    visiting.delete(node);
    stack.pop();
  }
  for (const node of adjacency.keys()) if (!visiting.has(node)) visit(node);
  return cycles;
}

export function buildImpactGraph(experimentId: ExperimentId, root = process.cwd()) {
  const experiment = getExperiment(experimentId);
  const nodes: ImpactNode[] = [];
  const edges: ImpactEdge[] = [];
  const add = (node: ImpactNode) => nodes.push(node);
  const edge = (source: string, target: string, kind: ImpactEdge["kind"] = "runtime-path") =>
    edges.push({ id: `${source}->${target}:${kind}`, source, target, kind });

  if (experimentId === "calendar-release") {
    add({ id: "library:intervalToDuration", label: "date-fns intervalToDuration", kind: "library", fileId: "node_modules/date-candidate/intervalToDuration/index.js", line: 1, depth: 0 });
    add({ id: "shared:calendar", label: "shared calendar helper", kind: "shared", fileId: "fixtures/calendar/sharedCalendar.ts", line: lineOf(root, "fixtures/calendar/sharedCalendar.ts", "durationDaysBetween"), depth: 1 });
    add({ id: "policy:logistics", label: "regional SLA policy", kind: "policy", fileId: "fixtures/calendar/logisticsPolicy.ts", line: lineOf(root, "fixtures/calendar/logisticsPolicy.ts", "resolveSlaWindow"), depth: 1 });
    add({ id: "wrapper:sla", label: "SLA measurement wrapper", kind: "wrapper", fileId: "fixtures/calendar/logisticsWrapper.ts", line: lineOf(root, "fixtures/calendar/logisticsWrapper.ts", "measureSlaGap"), depth: 2 });
    edge("library:intervalToDuration", "shared:calendar");
    edge("shared:calendar", "wrapper:sla");
    edge("policy:logistics", "wrapper:sla", "guard");
    for (const consumer of experiment.consumers) {
      const nodeId = `consumer:${consumer.id}`;
      const line = lineOf(root, consumer.fileId, `id: "${consumer.id}"`);
      add({ id: nodeId, label: `${consumer.id} ${consumer.name}`, kind: "consumer", fileId: consumer.fileId, line, depth: consumer.id === "C-06" ? 3 : 2 });
      if (consumer.id === "C-06") edge("wrapper:sla", nodeId);
      else if (consumer.id === "C-09") edge("shared:calendar", nodeId, "guard");
      else if (consumer.id === "C-11") edge("shared:calendar", nodeId, "reachable-unused");
      else if (consumer.id === "C-12") edge("library:intervalToDuration", nodeId, "guard");
      else edge("shared:calendar", nodeId);
    }
  } else {
    add({ id: "library:containsWindow", label: "scheduling containsWindow", kind: "library", fileId: "fixtures/scheduling/schedulingSdk.ts", line: lineOf(root, "fixtures/scheduling/schedulingSdk.ts", "containsWindow"), depth: 0 });
    add({ id: "policy:tenants", label: "tenant routing policies", kind: "policy", fileId: "fixtures/scheduling/tenantPolicies.ts", line: lineOf(root, "fixtures/scheduling/tenantPolicies.ts", "tenantPolicies"), depth: 1 });
    edge("library:containsWindow", "policy:tenants");
    for (const consumer of experiment.consumers) {
      const nodeId = `consumer:${consumer.id}`;
      const line = lineOf(root, consumer.fileId, `"${consumer.id}"`);
      add({ id: nodeId, label: `${consumer.id} ${consumer.name}`, kind: "consumer", fileId: consumer.fileId, line, depth: 2 });
      edge("policy:tenants", nodeId);
    }
  }

  const sourceFiles = experimentId === "calendar-release"
    ? ["fixtures/calendar/calendarConsumers.ts", "fixtures/calendar/sharedCalendar.ts", "fixtures/calendar/logisticsPolicy.ts", "fixtures/calendar/logisticsWrapper.ts", "fixtures/calendar/versionedLibrary.ts"]
    : ["fixtures/scheduling/schedulingConsumers.ts", "fixtures/scheduling/schedulingSdk.ts", "fixtures/scheduling/tenantPolicies.ts"];
  return {
    nodes,
    edges,
    cycles: detectCycles(edges),
    evidence: {
      importEdges: compilerImportEvidence(root, sourceFiles),
      packageAliases: experimentId === "calendar-release" ? packageReleaseEvidence(root) : {}
    }
  };
}
