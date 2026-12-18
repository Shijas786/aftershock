"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, ArrowRight, CheckCircle2, ChevronRight, CircleDashed, Cpu,
  Download, FileCode2, GitCompareArrows, GitFork, List, LoaderCircle, Play,
  Maximize2, Minimize2, RotateCcw, ScanLine, ShieldCheck, Sparkles, Wrench, XCircle
} from "lucide-react";
import type { ConsumerDefinition, ExperimentDefinition, ImpactPrediction, RunReport, VersionId } from "@/src/engine/types";
import type { buildImpactGraph } from "@/src/engine/graph";
import ImpactMap from "./ImpactMap";
import ReleaseTimeline from "./ReleaseTimeline";
import SourceViewer, { type Location, type PacketFile } from "./SourceViewer";
import { changedWorkflows, versions } from "@/src/engine/replay";
import { scoreAffected } from "@/src/runner/score";

type Experiment = Omit<ExperimentDefinition, "consumers"> & {
  consumers: Omit<ConsumerDefinition, "run">[];
  graph: ReturnType<typeof buildImpactGraph>;
  migration: { name: string; rationale: string; diff: string } | null;
  packet: {
    sha256: string; bytes: number; preview: string;
    files: PacketFile[];
  };
};

type LiveResult = {
  prediction: ImpactPrediction;
  verification: { consumerId: string; reproduced: boolean | null; repairVerified?: boolean }[];
  packet: { sha256: string; bytes: number; files: number; method: string; omitted: string[] };
  usage?: { prompt_tokens?: number };
  receipts: { prediction: { digest: string } };
};

const tabs = [
  { name: "Impact map", icon: GitFork },
  { name: "Workflows", icon: List },
  { name: "Evidence", icon: FileCode2 },
  { name: "Comparison", icon: GitCompareArrows }
] as const;
type Tab = typeof tabs[number]["name"];
type Action = "analysis" | "repair" | "replay" | "review";
const methods = {full: "Full context", retrieval: "Bounded retrieval", "diff-only": "Release files only"};

async function request<T>(url: string, payload?: object): Promise<T> {
  const response = await fetch(url, payload && {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function exportReport(format: "json" | "md", experiment: Experiment, report: RunReport, live: LiveResult | null) {
  const content = format === "json"
    ? JSON.stringify({ experiment: experiment.id, report, liveResult: live }, null, 2)
    : [
        `# Aftershock · ${experiment.title}`, experiment.release,
        live ? `Savant ${live.packet.method} · prediction ${live.receipts.prediction.digest}` : "Local replay · no model prediction",
        `Affected: ${report.truth.affected.join(", ") || "None"}`,
        `Repair: ${report.repair.mode} · ${report.repair.verified ? "verified" : "failed"}`,
        `Digest: ${report.digest}`,
        ["| Workflow | Case | Baseline | Candidate | Repair |", "|---|---|---|---|---|",
          ...report.observations.map(o => `| ${o.consumerId} | ${o.caseId} | ${o.baseline.canonical} | ${o.candidate.canonical} | ${o.repaired.canonical} |`)].join("\n")
      ].join("\n\n");
  const url = URL.createObjectURL(new Blob([content], {type: format === "json" ? "application/json" : "text/markdown"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = `aftershock-${experiment.id}.${format}`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function AftershockWorkspace() {
  const [data, setData] = useState<{experiments: Experiment[]; liveAvailable: boolean}>();
  const [loadError, setLoadError] = useState("");
  const [index, setIndex] = useState(0);
  useEffect(() => {
    request<NonNullable<typeof data>>("/api/experiments").then(setData).catch(error => setLoadError(error.message));
  }, []);
  if (!data?.experiments.length) return (
    <main className="loading" role="status">{loadError
      ? <>{loadError}<button onClick={() => location.reload()}>Try again</button></>
      : <><LoaderCircle className="spin"/> Loading release evidence…</>}</main>
  );
  return <Workspace key={index} {...data} index={index} onSwitch={setIndex}/>;
}

function Workspace({experiments, liveAvailable, index, onSwitch}: {
  experiments: Experiment[]; liveAvailable: boolean; index: number; onSwitch: (index: number) => void;
}) {
  const experiment = experiments[index];
  const {consumers, packet} = experiment;
  const calendar = experiment.id === "calendar-release";
  const distant = calendar ? "fixtures/calendar/logisticsPolicy.ts" : "fixtures/scheduling/tenantPolicies.ts";
  const [selected, setSelected] = useState(consumers[0].id);
  const [report, setReport] = useState<RunReport | null>(null);
  const [live, setLive] = useState<LiveResult | null>(null);
  const [reviews, setReviews] = useState<LiveResult[]>([]);
  const [present, setPresent] = useState(false);
  const [source, setSource] = useState<Location | "release" | null>(null);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) setPresent(false);
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [exclude, setExclude] = useState(false);
  const [method, setMethod] = useState<keyof typeof methods>("full");
  const [tab, setTab] = useState<Tab>("Impact map");
  const [caseId, setCaseId] = useState("");
  const [version, setVersion] = useState<VersionId>("candidate");
  const [failures, setFailures] = useState(false);
  const consumer = consumers.find(c => c.id === selected)!;
  const rows = report?.observations.filter(o => o.consumerId === selected) || [];
  const current = rows.find(o => o.caseId === caseId) || rows.find(o => o.changed) || rows[0];
  const chosen = consumer.cases.find(c => c.id === current?.caseId) || consumer.cases.at(-1)!;
  const prediction = live?.prediction.assessments.find(a => a.consumerId === selected);
  const verification = live?.verification.find(a => a.consumerId === selected);
  const busy = action !== null;
  const changed = useMemo(() => changedWorkflows(report, version), [report, version]);
  const affected = (id: string) => changed?.has(id);
  const state = (id: string) => !report || version === "base" ? "pending" : affected(id) ? "bad" : "ok";
  const label = (id: string) => !report ? "Not tested" : version === "base" ? "Reference" : affected(id) ? "Affected" : "Unchanged";
  const output = current?.[version === "base" ? "baseline" : version];
  const view = (id: string) => {
    setSelected(id);
    setCaseId("");
  };
  function reset() {
    setReport(null);
    setLive(null);
    setReviews([]);
    setPresent(false);
    setError("");
    setExclude(false);
    setMethod("full");
    setFailures(false);
    setTab("Impact map");
    setVersion("candidate");
    view(consumers[0].id);
  }

  async function run(intent: Action) {
    if (busy) return;
    const reviewing = intent === "review";
    if (reviewing && !window.confirm(`Send ${methods[method]} to SubQ Savant${exclude ? ` without ${distant}` : ""}? This can use billable API capacity.`)) return;
    setAction(intent);
    setError("");
    try {
      if (reviewing) {
        const result = await request<LiveResult>("/api/savant", {
          experimentId: experiment.id, confirm: true, method, excludeFileId: exclude ? distant : undefined
        });
        setLive(result);
        setReviews(previous => [...previous, result]);
        setReport(null);
        setAction("analysis");
      }
      const {report: next} = await request<{report: RunReport}>("/api/runs", {
        experimentId: experiment.id,
        repairMode: intent === "repair" && calendar ? "consumer-migration" : "library-release"
      });
      setReport(next);
      if (intent === "analysis") setLive(null);
      setFailures(false);
      setCaseId("");
      setVersion(intent === "repair" ? "repaired" : "candidate");
      if (intent === "replay" && !next.truth.affected.includes(selected)) {
        view(next.truth.affected[0] || selected);
      }
      if (reviewing || tab === "Evidence" || intent === "replay" || intent === "repair") setTab("Impact map");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAction(null);
    }
  }

  const savantControls = (
    <div className="review-box">
      <h3><Sparkles size={15}/> Savant review</h3>
      <p>{liveAvailable ? "One confirmed request. Only the selected fixture evidence is sent." : "Set SUBQ_API_KEY in .env.local and restart to run a live review. Local replay works without a key."}</p>
      <select aria-label="Review method" disabled={busy} value={method} onChange={e => {
        setMethod(e.target.value as keyof typeof methods);
        setExclude(false);
      }}>
        {Object.entries(methods).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      {method === "full" && <label><input type="checkbox" checked={exclude} disabled={busy} onChange={e => setExclude(e.target.checked)}/> Withhold {distant.split("/").at(-1)}</label>}
      <button disabled={!liveAvailable || busy} onClick={() => run("review")}><Sparkles size={14}/>Run Savant review</button>
    </div>
  );

  return (
    <main className={present ? "present" : ""}>
      {source && <SourceViewer files={packet.files} location={source} close={() => setSource(null)}/>}
      <header className="bar">
        <div className="brand"><Activity size={25} strokeWidth={2.7}/> Aftershock</div>
        <div className="divider"/>
        <select aria-label="Experiment" disabled={busy} value={index} onChange={e => onSwitch(Number(e.target.value))}>
          {experiments.map((e,i) => <option key={e.id} value={i}>{e.title}</option>)}
        </select>
        <div className="actions">
          <span className="mode" title={live ? live.packet.method : "No model prediction"}><i/>{live ? "Recorded Savant run" : "Local replay"}</span>
          <button className="plain" aria-label="Presentation mode" title="Presentation mode (Esc to exit)" aria-pressed={present}
            onClick={() => {setTab("Impact map"); setPresent(!present); window.scrollTo(0,0);}}>
            {present ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}
          </button>
          <button className="plain" title="Reset workspace" aria-label="Reset" disabled={busy} onClick={reset}><RotateCcw size={16}/></button>
          <button className="primary" disabled={busy} onClick={() => run("analysis")}>
            {busy ? <LoaderCircle className="spin" size={15}/> : <Play size={14} fill="currentColor"/>}
            {busy ? action === "review" ? "Reviewing…" : "Testing…" : "Run analysis"}
          </button>
        </div>
      </header>
      <div className="shell">
        <div className="intro">
          <div>
            <small className="kicker">Release impact</small>
            <h1>{calendar ? "date-fns" : "Scheduling SDK"} <code>{calendar ? "2.28.0" : "Inclusive"}</code>
              <ArrowRight size={17}/><code className="highlight">{calendar ? "2.29.1" : "Exclusive"}</code>
            </h1>
            <p role="status">{report ? version === "base" ? `Baseline · ${report.truth.totalCases} reference cases across ${consumers.length} workflows.` :
              `${versions[version]} · ${changed?.size} of ${consumers.length} workflows changed across ${report.truth.totalCases} test cases.`
              : `Check ${consumers.length} downstream workflows before shipping this release.`}</p>
          </div>
          <div className="stats">
            <div><small>Workflows</small><b>{consumers.length}</b></div>
            <div><small>Affected</small><b className={changed?.size ? "bad" : ""}>{changed?.size ?? "—"}</b></div>
            <div><small>Unchanged</small><b className={report && version !== "base" ? "ok" : ""}>{changed ? consumers.length - changed.size : "—"}</b></div>
            <div><small>Repair</small><b className={!report ? "" : report.repair.verified ? "ok" : "bad"}>{!report ? "—" : report.repair.verified ? "Verified" : "Failed"}</b></div>
          </div>
        </div>
        {error && <div className="alert" role="alert"><AlertTriangle size={17}/>{error}</div>}
        <div className="workspace">
          <section className="surface board">
            <nav>{tabs.map(({name,icon: Icon}) =>
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}><Icon size={15}/>{name}</button>)}
            </nav>
            {tab === "Impact map" && <>
              <ReleaseTimeline key={`${report?.runId}-${busy}`} version={version} change={setVersion} disabled={busy || !report} count={changed?.size}/>
              <ImpactMap key={String(present)} graph={experiment.graph} selected={selected} changed={changed} version={version} onSelect={view}/>
              <div className="legend">
                <span><i className="trace"/>Selected path</span>
                {report && version === "base" ? <span>Reference</span> : report ? <><span className="bad"><XCircle size={13}/>Affected</span><span className="ok"><CheckCircle2 size={13}/>Unchanged</span></>
                  : <span><CircleDashed size={13}/>Not tested</span>}
                <button className="plain" onClick={() => setTab("Evidence")}><FileCode2 size={13}/>{packet.files.length} files<ChevronRight size={12}/></button>
              </div>
            </>}
            {tab === "Workflows" && <div className="sheet">
              <div className="row"><h2>{versions[version]} workflows</h2><label><input type="checkbox" disabled={!report} checked={failures} onChange={e => setFailures(e.target.checked)}/>Affected only</label></div>
              {failures && !changed?.size && <p>No differences from baseline in this stage.</p>}
              {consumers.filter(c => !failures || affected(c.id)).map(c => (
                <button key={c.id} className="workflow" aria-pressed={selected === c.id} onClick={() => view(c.id)}>
                  <code>{c.id}</code>{c.name}<span className={state(c.id)}>{label(c.id)}</span><ChevronRight size={14}/>
                </button>
              ))}
            </div>}
            {tab === "Evidence" && <div className="sheet evidence">
              <h2>Release evidence</h2><p>{experiment.release}</p><p>{experiment.contract}</p>
              <div className="mobile-review">{savantControls}</div>
              <h3>Full packet · {packet.files.length} files · {packet.bytes.toLocaleString()} bytes</h3>
              <code>SHA-256 {packet.sha256}</code>
              <details><summary>Evidence preview · first 6,000 characters</summary><pre>{packet.preview}</pre></details>
              {packet.files.map(f => <button key={f.fileId} className="file" onClick={() => setSource(f)}><code>{f.fileId}</code><span>{f.bytes.toLocaleString()} B</span></button>)}
            </div>}
            {tab === "Comparison" && <div className="sheet">
              <div className="row"><h2>Independent comparison</h2>
                <div className="actions">{(["json","md"] as const).map(f => <button key={f} disabled={!report} onClick={() => report && exportReport(f, experiment, report, live)}><Download size={14}/>{f === "json" ? "JSON" : "Markdown"}</button>)}</div>
              </div>
              {report ? <Comparison report={report} reviews={reviews}/> : <p>Run analysis to compare static reachability with actual workflow results.</p>}
            </div>}
          </section>
          <aside className="surface inspector">
            <div className="row"><h2><ScanLine size={16}/>Inspector</h2><span className={`pill ${state(selected)}`}>{label(selected)}</span></div>
            <select aria-label="Selected workflow" value={selected} onChange={e => view(e.target.value)}>
              {consumers.map(c => <option key={c.id} value={c.id}>{c.id} · {c.name}</option>)}
            </select>
            <p>{consumer.summary}</p>
            {current && <div className="outcome">
              <small>{chosen.id} · {versions[version]}</small>
              {version !== "base" && <><code>{current.baseline.canonical}</code><ArrowRight size={13}/></>}
              <code className={output?.canonical !== current.baseline.canonical ? "bad" : ""}>{output?.canonical}</code>
            </div>}
            <button className="source-button" onClick={() => setSource("release")}><FileCode2 size={14}/>Inspect release change<ChevronRight size={14}/></button>
            {tab === "Evidence" ? <div className="desktop-review">{savantControls}</div> : <>
              <small>Business contract</small><p>{consumer.businessContract}</p>
              <small>Call path</small>
              <ol>{consumer.callPath.map(step => <li key={step}><code>{step}</code></li>)}</ol>
              <small>Source</small><button className="source-link" onClick={() => setSource({
                fileId:consumer.fileId, startLine:experiment.graph.nodes.find(n => n.id === `consumer:${selected}`)?.line
              })}>{consumer.fileId}</button>
              {prediction && <div className="prediction">
                <h3><ShieldCheck size={16}/>Sealed · {prediction.verdict}</h3><p>{prediction.explanation}</p>
                {verification?.reproduced != null && <span className={verification.reproduced ? "ok" : "bad"}>{verification.reproduced ? "Reproduced exactly" : "Prediction missed"}</span>}
                {prediction.citations.map(c => <button className="source-link" onClick={() => setSource(c)} key={`${c.fileId}:${c.startLine}`}>{c.fileId}:{c.startLine}–{c.endLine}</button>)}
                {prediction.proposedRepair && <p>{prediction.proposedRepair}</p>}
              </div>}
              <button className="review-link" onClick={() => setTab("Evidence")}><Sparkles size={14}/>Savant review <span>{liveAvailable ? "Configure" : "Key required"}</span><ChevronRight size={13}/></button>
            </>}
          </aside>
          <section className="surface execution">
            <div className="row"><h2><GitCompareArrows size={17}/>Execution evidence</h2>
              <div className="actions">
                <button disabled={busy} onClick={() => run("replay")}><Play size={13}/>Replay failure</button>
                <button disabled={busy || !report} onClick={() => run("repair")}><Wrench size={13}/>Apply fix & retest</button>
              </div>
            </div>
            <div className="case-controls">
              <strong>{consumer.name}</strong>
              {current && <select aria-label="Test case" value={current.caseId} onChange={e => setCaseId(e.target.value)}>
                {rows.map(o => <option key={o.caseId} value={o.caseId}>{o.caseId} · {o.changed ? "Changed" : "Matched"}</option>)}
              </select>}
              {current && <span className={current.changed ? "bad" : "ok"}>{current.changed ? current.regressionKind.replaceAll("_", " ") : "No change"}</span>}
            </div>
            <div className="inputs">{Object.entries(chosen.input).map(([k,v]) => <code key={k}><span>{k}</span> {v}</code>)}</div>
            {current ? <div className="panes">
              {(Object.keys(versions) as VersionId[]).map(id => {
                const output = current[id === "base" ? "baseline" : id];
                const same = output.canonical === current.baseline.canonical;
                return <button key={id} aria-pressed={version === id} className={same ? "ok" : "bad"} onClick={() => setVersion(id)}>
                  <small>{versions[id]}{same ? <CheckCircle2 size={15}/> : <XCircle size={15}/>}</small><code>{output.canonical}</code>
                  {version === id && output.errorMessage && <p>{output.errorMessage}</p>}
                </button>;
              })}
            </div> : <p>Run analysis to compare baseline, candidate and repair outputs for this input.</p>}
            {report && <div className="row repair-note">
              <span className={report.repair.verified ? "ok" : "bad"}>{report.repair.mode === "consumer-migration" ? "Consumer migration" : calendar ? "Library 2.29.2" : "Compatibility replay"} · {report.repair.verified ? "Verified" : "Failed"}</span>
              <span>{report.negativeControlMismatches} placebo mismatches</span>
              <button className="plain" onClick={() => setTab("Comparison")}>Compare & export<ChevronRight size={14}/></button>
            </div>}
            {report?.repair.mode === "consumer-migration" && experiment.migration && <details>
              <summary>Reviewed migration diff · {experiment.migration.name}</summary><p>{experiment.migration.rationale}</p><pre>{experiment.migration.diff}</pre>
            </details>}
          </section>
        </div>
      </div>
    </main>
  );
}

function Comparison({report, reviews}: {report: RunReport; reviews: LiveResult[]}) {
  const score = report.comparison.staticControl;
  const count = report.truth.affected.length + report.truth.unaffected.length;
  return <>
    <p>Static reachability flags possible dependencies. Observed changes come from running each workflow.</p>
    {[
      ["Static flags", score.predictedAffected.length],
      ["Observed changes", report.truth.affected.length],
      ["Unchanged", report.truth.unaffected.length]
    ].map(([label,value]) => <div className="meter" key={label}>{label}<div><i style={{width:`${Number(value)/count*100}%`}}/></div>{value}</div>)}
    <h3>Static control</h3>
    <p>Precision {score.precision?.toFixed(2) ?? "N/A"} · Recall {score.recall?.toFixed(2) ?? "N/A"}</p>
    <code>TP {score.tp} · FP {score.fp} · FN {score.fn} · TN {score.tn}</code>
    <h3>Observed candidate results</h3>
    <p>Exceptions: {report.truth.exceptionCount} · Silent wrong values: {report.truth.wrongValueCount} · Cases: {report.truth.totalCases}</p>
    <code>{report.truth.affected.join(", ") || "No affected workflows"}</code>
    <h3>Run receipt</h3><code>{report.digest}</code>
    <h3><Cpu size={15}/>Savant</h3>
    {!reviews.length && <p>Not run. Local replay contains no model predictions.</p>}
    {reviews.map(live => {
      const ids = (verdict: string) => live.prediction.assessments.filter(a => a.verdict === verdict).map(a => a.consumerId);
      const exact = live.verification.filter(v => v.reproduced).map(v => v.consumerId);
      const result = scoreAffected(report.truth.affected, ids("regression"), [...report.truth.affected,...report.truth.unaffected], ids("uncertain"), exact);
      return <details key={live.receipts.prediction.digest} open>
        <summary>{live.packet.method} · {live.packet.files} files · {live.packet.omitted.length} omitted · {live.usage?.prompt_tokens ?? "N/A"} input tokens</summary>
        <p>Precision {result.precision?.toFixed(2) ?? "N/A"} · Recall {result.recall?.toFixed(2) ?? "N/A"} · {exact.length} exact reproductions</p>
        <code>TP {result.tp} · FP {result.fp} · FN {result.fn} · TN {result.tn} · {ids("uncertain").length} abstentions</code>
        <p>Evidence · {live.packet.bytes.toLocaleString()} bytes</p><code>{live.packet.sha256}</code>
        <p>Prediction</p><code>{live.receipts.prediction.digest}</code>
      </details>;
    })}
  </>;
}
