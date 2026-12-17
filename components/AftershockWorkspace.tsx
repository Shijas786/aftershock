"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Background, Controls, ReactFlow, type Edge, type Node } from "@xyflow/react";
import { AlertTriangle, CheckCircle2, Download, FileCode2, FlaskConical, Play, RotateCcw, ShieldCheck, XCircle } from "lucide-react";
import type { ConsumerObservation, RunReport } from "@/src/engine/types";

type ConsumerClient = {
  id: string;
  name: string;
  summary: string;
  businessContract: string;
  fileId: string;
  inputFields: string[];
  callPath: string[];
  cases: Array<{ id: string; label: string; input: Record<string, string> }>;
};

type ExperimentPayload = {
  id: "calendar-release" | "scheduling-window";
  title: string;
  release: string;
  contract: string;
  consumers: ConsumerClient[];
  graph: {
    nodes: Array<{ id: string; label: string; kind: string; fileId: string; line: number; depth: number }>;
    edges: Array<{ id: string; source: string; target: string; kind: string }>;
    cycles: string[][];
  };
  migration: { name: string; rationale: string; diff: string } | null;
  packet: {
    sha256: string;
    bytes: number;
    omitted: string[];
    preview: string;
    files: Array<{ fileId: string; bytes: number; lineCount: number; sha256: string }>;
  };
};

type LiveResult = {
  prediction?: { assessments: Array<{ consumerId: string; verdict: string; failureKind: string; explanation: string; input: Array<{ key: string; value: string }>; baselineExpected: string; candidateExpected: string; citations: Array<{ fileId: string; startLine: number; endLine: number }> }> };
  verification?: Array<{ consumerId: string; reproduced: boolean | null; repairVerified?: boolean; reason?: string }>;
  usage?: Record<string, unknown>;
  packet?: { sha256: string; bytes: number; files: number; omitted: string[] };
};

type Status = "ready" | "packet built" | "reviewing" | "prediction sealed" | "verifying" | "results" | "repair tested";

function outcomeTone(canonical: string): string {
  if (canonical.startsWith("error:")) return "border-coral/50 bg-coral/10 text-coral";
  if (canonical.includes(":0") || canonical.includes(":false")) return "border-amber/50 bg-amber/10 text-amber";
  return "border-mint/50 bg-mint/10 text-mint";
}

function canonicalInput(input: Record<string, string>): string {
  return Object.entries(input).map(([key, value]) => `${key}=${value}`).join("\n");
}

function makeFlowNodes(experiment: ExperimentPayload, selectedConsumer: string | null): Node[] {
  const byDepth = new Map<number, number>();
  return experiment.graph.nodes.map((node) => {
    const index = byDepth.get(node.depth) || 0;
    byDepth.set(node.depth, index + 1);
    const isSelected = node.id === `consumer:${selectedConsumer}`;
    return {
      id: node.id,
      position: { x: node.depth * 230, y: index * 76 },
      data: { label: `${node.kind === "consumer" ? "" : "◆ "}${node.label}` },
      style: {
        width: 190,
        border: `1px solid ${isSelected ? "#8b5cf6" : node.kind === "library" ? "#f59e0b66" : "#334155"}`,
        background: isSelected ? "#221638" : "#10131c",
        color: "#dbe2ef",
        borderRadius: 12,
        padding: 8,
        boxShadow: isSelected ? "0 0 0 2px #8b5cf633" : "0 8px 24px rgba(0,0,0,.3)"
      }
    };
  });
}

function makeFlowEdges(experiment: ExperimentPayload): Edge[] {
  return experiment.graph.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    animated: edge.kind === "runtime-path",
    className: edge.kind,
    label: edge.kind === "reachable-unused" ? "reachable, unused" : edge.kind === "guard" ? "guard/alternate" : undefined,
    style: { stroke: edge.kind === "runtime-path" ? "#8b5cf6" : "#64748b", strokeDasharray: edge.kind === "reachable-unused" ? "5 5" : undefined },
    labelStyle: { fill: "#94a3b8", fontSize: 10 },
    labelBgStyle: { fill: "#10131c" }
  }));
}

function ImpactGraph({ experiment, selectedConsumer, onSelect }: { experiment: ExperimentPayload; selectedConsumer: string | null; onSelect: (id: string) => void }) {
  const nodes = useMemo(() => makeFlowNodes(experiment, selectedConsumer), [experiment, selectedConsumer]);
  const edges = useMemo(() => makeFlowEdges(experiment), [experiment]);
  return (
    <div className="h-[520px] overflow-hidden rounded-2xl border border-line bg-panel/80 lg:h-[620px]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        minZoom={0.35}
        maxZoom={1.4}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        onNodeClick={(_, node) => {
          if (node.id.startsWith("consumer:")) onSelect(node.id.replace("consumer:", ""));
        }}
      >
        <Background color="#263044" gap={22} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

export default function AftershockWorkspace() {
  const [experiments, setExperiments] = useState<ExperimentPayload[]>([]);
  const [experimentId, setExperimentId] = useState<"calendar-release" | "scheduling-window">("calendar-release");
  const [selectedConsumerId, setSelectedConsumerId] = useState<string | null>(null);
  const [report, setReport] = useState<RunReport | null>(null);
  const [liveResult, setLiveResult] = useState<LiveResult | null>(null);
  const [liveAvailable, setLiveAvailable] = useState(false);
  const [status, setStatus] = useState<Status>("ready");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [excludeDistantConfig, setExcludeDistantConfig] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [versionView, setVersionView] = useState<"base" | "candidate" | "repaired">("candidate");
  const [failureOnly, setFailureOnly] = useState(false);

  useEffect(() => {
    fetch("/api/experiments").then((response) => response.json()).then((data) => {
      setExperiments(data.experiments);
      setLiveAvailable(Boolean(data.liveAvailable));
    }).catch((fetchError) => setError((fetchError as Error).message));
  }, []);

  const experiment = experiments.find((item) => item.id === experimentId) || experiments[0];
  const consumers = experiment?.consumers || [];
  const selectedConsumer = consumers.find((consumer) => consumer.id === selectedConsumerId) || consumers[0];
  const observations = useMemo(() => {
    if (!report || !selectedConsumer) return [];
    return report.observations.filter((observation) => observation.consumerId === selectedConsumer.id && (!failureOnly || observation.changed));
  }, [report, selectedConsumer, failureOnly]);
  const prediction = liveResult?.prediction?.assessments.find((assessment) => assessment.consumerId === selectedConsumer?.id);
  const verification = liveResult?.verification?.find((item) => item.consumerId === selectedConsumer?.id);

  const runLocal = useCallback(async (intent: "analyze" | "failure" | "repair" = "analyze", preserveLiveResult = false) => {
    if (!experiment) return;
    setBusy(true);
    setError("");
    if (!preserveLiveResult) setLiveResult(null);
    setStatus("packet built");
    try {
      setStatus("verifying");
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          experimentId: experiment.id,
          repairMode: intent === "repair" && experiment.id === "calendar-release" ? "consumer-migration" : "library-release"
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "local run failed");
      setReport(data.report);
      setFailureOnly(intent === "failure");
      setVersionView(intent === "repair" ? "repaired" : intent === "failure" ? "candidate" : "base");
      setStatus(intent === "repair" ? "repair tested" : "results");
    } catch (runError) {
      setError((runError as Error).message);
      setStatus("ready");
    } finally {
      setBusy(false);
    }
  }, [experiment]);

  const runLive = useCallback(async () => {
    if (!experiment) return;
    if (!window.confirm("Run one live SubQ Savant Chat Completions request? This may use billable API capacity.")) return;
    setBusy(true);
    setError("");
    setStatus("reviewing");
    try {
      const ablationFile = experiment.id === "calendar-release" ? "fixtures/calendar/logisticsPolicy.ts" : "fixtures/scheduling/tenantPolicies.ts";
      const response = await fetch("/api/savant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ experimentId: experiment.id, confirm: true, excludeFileId: excludeDistantConfig ? ablationFile : undefined })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "live review failed");
      setLiveResult(data);
      setStatus("prediction sealed");
      await runLocal("analyze", true);
    } catch (liveError) {
      setError((liveError as Error).message);
      setStatus(report ? "results" : "ready");
    } finally {
      setBusy(false);
    }
  }, [experiment, excludeDistantConfig, report, runLocal]);

  function reset() {
    setReport(null);
    setLiveResult(null);
    setError("");
    setStatus("ready");
    setShowCompare(false);
    setFailureOnly(false);
    setVersionView("candidate");
  }

  function exportReport(format: "json" | "md") {
    if (!report || !experiment) return;
    const content = format === "json"
      ? JSON.stringify({ experiment: experiment.id, report, liveResult }, null, 2)
      : `# Aftershock report\n\nExperiment: ${experiment.title}\n\nMode: ${liveResult ? "Recorded Savant run" : "Local replay · no model prediction"}\n\nAffected: ${report.truth.affected.join(", ")}\n\nDigest: ${report.digest}\n`;
    const url = URL.createObjectURL(new Blob([content], { type: format === "json" ? "application/json" : "text/markdown" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `aftershock-${experiment.id}.${format === "json" ? "json" : "md"}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (!experiment) {
    return <main className="flex min-h-screen items-center justify-center p-6"><div className="rounded-xl border border-line bg-panel p-6 text-sm text-slate-300">Loading executable fixture metadata…</div></main>;
  }

  const affected = new Set(report?.truth.affected || []);
  const distantConfig = experiment.id === "calendar-release" ? "fixtures/calendar/logisticsPolicy.ts" : "fixtures/scheduling/tenantPolicies.ts";

  return (
    <main className="min-h-screen p-3 text-slate-200 sm:p-5">
      <header className="mb-4 flex flex-col gap-3 rounded-2xl border border-line bg-panel/90 p-4 shadow-2xl lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet/20 text-violet"><FlaskConical size={21} /></div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">Aftershock</h1>
              <p className="text-xs text-slate-400">Change one line. See the fallout.</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Experiment"
            className="rounded-lg border border-line bg-ink px-3 py-2"
            value={experiment.id}
            onChange={(event) => {
              setExperimentId(event.target.value as typeof experimentId);
              reset();
              setSelectedConsumerId(null);
            }}
          >
            {experiments.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <select aria-label="Version view" className="rounded-lg border border-line bg-ink px-3 py-2" value={versionView} onChange={(event) => setVersionView(event.target.value as typeof versionView)}>
            <option value="base">Baseline</option>
            <option value="candidate">Candidate</option>
            <option value="repaired">Repair</option>
          </select>
          <span className={`rounded-full border px-3 py-2 ${liveResult ? "border-violet/50 bg-violet/10 text-violet" : "border-slate-600 bg-slate-900 text-slate-300"}`}>
            {liveResult ? "Recorded Savant run" : "Local replay · no model prediction"}
          </span>
          <button disabled={busy} onClick={() => runLocal("analyze")} className="inline-flex items-center gap-2 rounded-lg bg-violet px-4 py-2 font-medium text-white disabled:opacity-50">
            <Play size={15} /> Run analysis
          </button>
          <button disabled={busy || !liveAvailable} onClick={runLive} title={liveAvailable ? "Run one confirmed live Savant request" : "SUBQ_API_KEY is not configured"} className="rounded-lg border border-violet/50 px-4 py-2 text-violet disabled:border-slate-700 disabled:text-slate-500">
            Run Savant review
          </button>
        </div>
      </header>

      {error && <div className="mb-4 flex items-start gap-2 rounded-xl border border-coral/50 bg-coral/10 p-3 text-sm text-coral"><AlertTriangle size={17} className="mt-0.5" />{error}</div>}

      <div className="grid gap-4 xl:grid-cols-[310px_minmax(0,1fr)_340px]">
        <aside className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-line bg-panel/90 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-medium text-white"><FileCode2 size={16} className="text-amber" /> Release evidence</div>
            <dl className="space-y-3 text-xs">
              <div><dt className="text-slate-500">Release</dt><dd className="mt-1 text-slate-200">{experiment.release}</dd></div>
              <div><dt className="text-slate-500">Business contract</dt><dd className="mt-1 leading-5 text-slate-300">{experiment.contract}</dd></div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-ink p-2"><dt className="text-slate-500">Files</dt><dd className="text-lg text-white">{experiment.packet.files.length}</dd></div>
                <div className="rounded-lg bg-ink p-2"><dt className="text-slate-500">Bytes</dt><dd className="text-lg text-white">{experiment.packet.bytes.toLocaleString()}</dd></div>
                <div className="rounded-lg bg-ink p-2"><dt className="text-slate-500">Digest</dt><dd className="truncate pt-1 font-mono text-white">{experiment.packet.sha256.slice(0, 10)}</dd></div>
              </div>
            </dl>
            <label className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-ink p-3 text-xs leading-5 text-slate-300">
              <input type="checkbox" className="mt-1 accent-violet" checked={excludeDistantConfig} onChange={(event) => setExcludeDistantConfig(event.target.checked)} />
              <span>Withhold distant config <span className="font-mono text-slate-400">{distantConfig}</span> for the next live ablation request.</span>
            </label>
          </section>

          <section className="rounded-2xl border border-line bg-panel/90 p-4">
            <div className="mb-2 text-sm font-medium text-white">Evidence preview</div>
            <pre className="scrollbar-thin max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-ink p-3 font-mono text-[10px] leading-4 text-slate-400">{experiment.packet.preview}</pre>
            <div className="mt-3 space-y-1 text-[11px] text-slate-400">
              {experiment.packet.files.map((file) => <div key={file.fileId} className="flex min-w-0 items-start justify-between gap-2"><span className="min-w-0 flex-1 break-all font-mono">{file.fileId}</span><span className="shrink-0">{file.bytes}b</span></div>)}
            </div>
          </section>
        </aside>

        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-panel/90 px-4 py-3 text-xs">
            <div className="flex items-center gap-2"><ShieldCheck size={16} className="text-mint" /> State: <span className="text-white">{status}</span></div>
            <div className="text-slate-400">Static reachability is violet; observed outcomes appear only after execution.</div>
          </div>
          <ImpactGraph experiment={experiment} selectedConsumer={selectedConsumer?.id || null} onSelect={setSelectedConsumerId} />
          <details className="rounded-2xl border border-line bg-panel/90 p-4 text-sm lg:hidden">
            <summary className="cursor-pointer text-white">Accessible consumer list</summary>
            <div className="mt-3 grid gap-2">
              {consumers.map((consumer) => <button key={consumer.id} onClick={() => setSelectedConsumerId(consumer.id)} className="rounded-lg border border-line bg-ink p-2 text-left">{consumer.id} · {consumer.name}</button>)}
            </div>
          </details>

          <section className="rounded-2xl border border-line bg-panel/90 p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-medium text-white">Execution evidence</h2>
                <p className="text-xs text-slate-500">Exact inputs run against baseline, candidate and repair in a scrubbed fixture worker.</p>
              </div>
              <div className="flex gap-2 text-xs">
                <button disabled={busy} onClick={() => runLocal("failure")} className="rounded-lg border border-coral/50 px-3 py-2 text-coral disabled:opacity-40">Replay failure</button>
                <button disabled={busy} onClick={() => runLocal("repair")} className="rounded-lg border border-mint/50 px-3 py-2 text-mint disabled:opacity-40">Apply fix & retest</button>
                <button onClick={reset} className="rounded-lg border border-line px-3 py-2 text-slate-300"><RotateCcw size={14} className="inline" /> Reset</button>
              </div>
            </div>
            {!report && <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-slate-500">No run yet. Local replay executes the real pinned fixtures without credentials.</div>}
            {report && observations.length > 0 && (
              <div className="space-y-4">
                {observations.map((observation) => <ExecutionCase key={`${observation.consumerId}-${observation.caseId}`} observation={observation} versionView={versionView} />)}
                {report.repair.mode === "consumer-migration" && experiment.migration && (
                  <details className="rounded-xl border border-mint/40 bg-mint/5 p-3 text-xs">
                    <summary className="cursor-pointer text-mint">Reviewed migration diff · {experiment.migration.name}</summary>
                    <p className="mt-2 leading-5 text-slate-400">{experiment.migration.rationale}</p>
                    <pre className="scrollbar-thin mt-3 overflow-auto rounded-lg bg-black/40 p-3 font-mono text-[10px] leading-4 text-slate-300">{experiment.migration.diff}</pre>
                  </details>
                )}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-panel/90 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-white">Independent comparison</h2>
              <div className="flex gap-2 text-xs">
                <button onClick={() => setShowCompare(!showCompare)} className="rounded-lg border border-line px-3 py-2">{showCompare ? "Hide" : "Show"} comparison</button>
                <button disabled={!report} onClick={() => exportReport("json")} className="rounded-lg border border-line px-3 py-2 disabled:opacity-40"><Download size={13} className="inline" /> JSON</button>
                <button disabled={!report} onClick={() => exportReport("md")} className="rounded-lg border border-line px-3 py-2 disabled:opacity-40"><Download size={13} className="inline" /> Markdown</button>
              </div>
            </div>
            {showCompare && report && (
              <div className="grid gap-3 text-xs md:grid-cols-4">
                <Metric label="Affected" value={`${report.truth.affected.length}/12`} tone="text-coral" />
                <Metric label="Exceptions" value={String(report.truth.exceptionCount)} tone="text-coral" />
                <Metric label="Silent wrong values" value={String(report.truth.wrongValueCount)} tone="text-amber" />
                <Metric label="Repair" value={report.repair.verified ? "verified" : "failed"} tone="text-mint" />
                <Metric label="Static precision" value={report.comparison.staticControl.precision?.toFixed(2) ?? "N/A"} tone="text-amber" />
                <Metric label="Static recall" value={report.comparison.staticControl.recall?.toFixed(2) ?? "N/A"} tone="text-amber" />
                <div className="rounded-xl bg-ink p-3 md:col-span-2"><div className="text-slate-500">Affected consumers</div><div className="mt-1 font-mono text-slate-200">{report.truth.affected.join(", ")}</div></div>
                <div className="rounded-xl bg-ink p-3 md:col-span-2"><div className="text-slate-500">Static control raw counts</div><div className="mt-1 font-mono text-slate-200">TP {report.comparison.staticControl.tp} · FP {report.comparison.staticControl.fp} · FN {report.comparison.staticControl.fn} · TN {report.comparison.staticControl.tn}</div></div>
                <div className="rounded-xl bg-ink p-3"><div className="text-slate-500">Placebo mismatches</div><div className="mt-1 text-white">{report.negativeControlMismatches}</div></div>
                <div className="rounded-xl bg-ink p-3"><div className="text-slate-500">Run digest</div><div className="mt-1 truncate font-mono text-white">{report.digest}</div></div>
              </div>
            )}
          </section>
        </section>

        <aside className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-line bg-panel/90 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-white">Consumer evidence</h2>
              {selectedConsumer && <span className={`rounded-full border px-2 py-1 text-[10px] ${affected.has(selectedConsumer.id) ? "border-coral/50 bg-coral/10 text-coral" : "border-mint/50 bg-mint/10 text-mint"}`}>{report ? (affected.has(selectedConsumer.id) ? "observed fallout" : "passed tested cases") : "not run"}</span>}
            </div>
            {selectedConsumer && (
              <div className="space-y-4 text-xs">
                <div>
                  <div className="text-lg font-medium text-white">{selectedConsumer.id} · {selectedConsumer.name}</div>
                  <p className="mt-1 leading-5 text-slate-400">{selectedConsumer.summary}</p>
                </div>
                <div className="rounded-xl bg-ink p-3"><div className="text-slate-500">Contract</div><div className="mt-1 leading-5 text-slate-200">{selectedConsumer.businessContract}</div></div>
                <div className="rounded-xl bg-ink p-3"><div className="text-slate-500">Causal path</div><div className="mt-2 flex flex-wrap gap-1">{selectedConsumer.callPath.map((step, index) => <span key={step} className="rounded-full bg-violet/10 px-2 py-1 text-violet">{index + 1}. {step}</span>)}</div></div>
                <div className="rounded-xl bg-ink p-3"><div className="text-slate-500">Exact boundary input</div><pre className="mt-2 whitespace-pre-wrap font-mono text-[10px] leading-4 text-slate-300">{canonicalInput(selectedConsumer.cases.at(-1)?.input || {})}</pre></div>
                {prediction ? (
                  <div className="rounded-xl border border-violet/40 bg-violet/10 p-3">
                    <div className="mb-1 flex items-center gap-2 text-violet"><ShieldCheck size={14} /> Prediction sealed before verification</div>
                    <div className="text-white">{prediction.verdict} · {prediction.failureKind}</div>
                    <p className="mt-2 leading-5 text-slate-300">{prediction.explanation}</p>
                    {verification && <div className={`mt-2 flex items-center gap-2 ${verification.reproduced ? "text-mint" : "text-coral"}`}>{verification.reproduced ? <CheckCircle2 size={14} /> : <XCircle size={14} />}{verification.reproduced ? "Reproduced exactly" : verification.reason || "Prediction missed"}</div>}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-line p-3 text-slate-500">Local replay · no model prediction. Savant outcomes are never fabricated in no-key mode.</div>
                )}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-panel/90 p-4">
            <h2 className="mb-3 text-sm font-medium text-white">Inspect consumers</h2>
            <div className="scrollbar-thin max-h-[520px] space-y-2 overflow-auto pr-1">
              {consumers.map((consumer) => (
                <button key={consumer.id} onClick={() => setSelectedConsumerId(consumer.id)} className={`w-full rounded-xl border p-3 text-left text-xs transition ${selectedConsumer?.id === consumer.id ? "border-violet bg-violet/10" : "border-line bg-ink hover:border-slate-500"}`}>
                  <div className="flex items-center justify-between gap-2"><span className="font-medium text-white">{consumer.id} · {consumer.name}</span>{report && <span className={affected.has(consumer.id) ? "text-coral" : "text-mint"}>{affected.has(consumer.id) ? "break" : "pass"}</span>}</div>
                  <div className="mt-1 line-clamp-2 text-slate-500">{consumer.summary}</div>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return <div className="rounded-xl bg-ink p-3"><div className="text-slate-500">{label}</div><div className={`mt-1 text-lg font-medium ${tone}`}>{value}</div></div>;
}

function ExecutionCase({ observation, versionView }: { observation: ConsumerObservation; versionView: "base" | "candidate" | "repaired" }) {
  const panes = [
    ["baseline", observation.baseline],
    ["candidate", observation.candidate],
    ["repair", observation.repaired]
  ] as const;
  return (
    <article className="rounded-xl border border-line bg-ink/70 p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-white">{observation.caseId} · {observation.changed ? "observed behavior change" : "matching behavior"}</div>
        <span className={`rounded-full px-2 py-1 text-[10px] ${observation.changed ? "bg-coral/10 text-coral" : "bg-mint/10 text-mint"}`}>{observation.regressionKind.replace("_", " ")}</span>
      </div>
      <pre className="mb-3 whitespace-pre-wrap rounded-lg bg-black/30 p-2 font-mono text-[10px] text-slate-400">{canonicalInput(observation.input)}</pre>
      <div className="grid gap-2 md:grid-cols-3">
        {panes.map(([label, execution]) => (
          <div key={label} className={`rounded-lg border p-3 ${outcomeTone(execution.canonical)} ${versionView === (label === "repair" ? "repaired" : label === "baseline" ? "base" : "candidate") ? "ring-1 ring-violet" : ""}`}>
            <div className="mb-1 text-[10px] uppercase tracking-wide opacity-80">{label}</div>
            <div className="font-mono text-xs">{execution.canonical}</div>
            {execution.errorMessage && <div className="mt-1 text-[10px] opacity-80">{execution.errorMessage}</div>}
          </div>
        ))}
      </div>
    </article>
  );
}
