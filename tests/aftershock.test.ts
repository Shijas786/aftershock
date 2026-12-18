import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { assemblePacket } from "@/src/corpus/assemble";
import { experiments, getExperiment } from "@/src/engine/experiments";
import { buildImpactGraph } from "@/src/engine/graph";
import { validatePrediction } from "@/src/engine/validatePrediction";
import { packetForMethod, runLiveSavantReview, verifyPredictionInputs } from "@/src/engine/savant";
import { evaluateExperiment } from "@/src/runner/evaluate";
import { isLocalRequest } from "@/src/runner/localRequest";
import { changedWorkflows } from "@/src/engine/replay";
import { verifyPredictionInWorker } from "@/src/runner/verifyPredictionExecute";
import { scoreAffected } from "@/src/runner/score";
import { materializeNormalizeOrderMigration } from "@/verifier/migrations/normalizeOrderMigration";
import type { ConsumerDefinition, ImpactPrediction } from "@/src/engine/types";

const require = createRequire(import.meta.url);

test("local browser requests use the original host, including port", () => {
  const check = (host: string, origin: string) =>
    isLocalRequest(new Request("http://localhost:3218/api/runs", { headers: { host, origin } }));
  assert.ok(check("127.0.0.1:3218", "http://127.0.0.1:3218"));
  assert.ok(check("localhost:3218", "http://localhost:3218"));
  assert.ok(!check("localhost:3218", "http://localhost:3219"));
  assert.ok(!check("127.0.0.1:3218", "http://example.org"));
  assert.ok(!check("example.org", "http://example.org"));
});

test("a migration cannot break an unaffected workflow and still pass", () => {
  const consumer = experiments["calendar-release"].consumers.find(c => c.id === "C-03")!;
  const altered = new Map([[consumer.id, { ...consumer, run: () => "value:broken" }]]);
  const report = evaluateExperiment("calendar-release", "library-release", "test", altered);
  assert.equal(report.repair.verified, false);
  assert.ok(report.repair.remainingMismatches.includes(`C-03/${consumer.cases[0].id}`));
  assert.deepEqual([...changedWorkflows(report, "repaired")!], ["C-03"]);
});

test("timeline distinguishes unrun, baseline, observed regressions and repair", () => {
  assert.equal(changedWorkflows(null, "candidate"), null);
  for (const id of ["calendar-release", "scheduling-window"] as const) {
    const report = evaluateExperiment(id);
    assert.equal(changedWorkflows(report, "base")?.size, 0);
    assert.equal(changedWorkflows(report, "candidate")?.size, 6);
    assert.equal(changedWorkflows(report, "repaired")?.size, 0);
  }
});

test("pinned date-fns control reproduces regression and repair", () => {
  const evaluate = (alias: string) => require(`${alias}/intervalToDuration`)({
    start: new Date("1970-01-02T00:00:00.000Z"),
    end: new Date("1970-01-01T00:00:00.000Z")
  });
  assert.equal(evaluate("date-base").days, 1);
  assert.throws(() => evaluate("date-candidate"), RangeError);
  assert.deepEqual(evaluate("date-repaired"), evaluate("date-base"));
});

test("calendar execution derives six affected consumers and verifies both repair paths", () => {
  const report = evaluateExperiment("calendar-release");
  assert.deepEqual(report.truth.affected, ["C-01", "C-02", "C-05", "C-06", "C-07", "C-10"]);
  assert.equal(report.truth.unaffected.length, 6);
  assert.equal(report.truth.exceptionCount, 5);
  assert.equal(report.truth.wrongValueCount, 1);
  assert.equal(report.repair.verified, true);
  assert.equal(report.negativeControlMismatches, 0);
});

test("reviewed consumer migration is applied only to an isolated fixture copy and verified", async () => {
  const migration = materializeNormalizeOrderMigration(process.cwd());
  const module = await import(pathToFileURL(migration.consumersFile).href) as { calendarConsumers: ConsumerDefinition[] };
  const repairConsumers = new Map(module.calendarConsumers.map((consumer) => [consumer.id, consumer]));
  const report = evaluateExperiment("calendar-release", "consumer-migration", "aftershock-seed-1970", repairConsumers);
  assert.equal(report.repair.mode, "consumer-migration");
  assert.equal(report.repair.verified, true);
  assert.equal(fs.existsSync(path.join(migration.directory, "MIGRATION.diff")), true);
  const originalShared = fs.readFileSync(path.join(process.cwd(), "fixtures", "calendar", "sharedCalendar.ts"), "utf8");
  assert.equal(originalShared.includes("endMs < startMs ? endMs"), false);
});

test("scheduling execution proves paired distant-configuration outcomes", () => {
  const report = evaluateExperiment("scheduling-window");
  assert.deepEqual(report.truth.affected, ["S-01", "S-04", "S-06", "S-08", "S-10", "S-12"]);
  assert.equal(report.truth.unaffected.length, 6);
  assert.equal(report.truth.wrongValueCount, 6);
  assert.equal(report.repair.verified, true);
  const direct = report.observations.find((obs) => obs.consumerId === "S-01" && obs.caseId === "boundary-direct");
  const paired = report.observations.find((obs) => obs.consumerId === "S-01" && obs.caseId === "boundary-paired");
  assert.equal(direct?.changed, true);
  assert.equal(paired?.changed, false);
});

test("graph edges resolve and at least one failure path is three edges deep", () => {
  const graph = buildImpactGraph("calendar-release");
  assert.equal(graph.cycles.length, 0);
  assert.ok(graph.nodes.every((node) => node.fileId.length > 0 && node.line >= 1));
  const logistics = graph.nodes.find((node) => node.id === "consumer:C-06");
  assert.equal(logistics?.depth, 3);
  assert.ok(graph.edges.some((edge) => edge.kind === "reachable-unused"));
  assert.ok((graph as unknown as { evidence: { importEdges: unknown[]; packageAliases: Record<string, string> } }).evidence.importEdges.length >= 4);
  assert.equal((graph as unknown as { evidence: { packageAliases: Record<string, string> } }).evidence.packageAliases["date-base"], "npm:date-fns@2.28.0");
});

test("sealed packet excludes oracle material, credentials and later repair release", () => {
  for (const id of Object.keys(experiments) as Array<"calendar-release" | "scheduling-window">) {
    const packet = assemblePacket(id);
    assert.doesNotMatch(packet.text, /date-repaired|2\.29\.2|pull\/3153|expectedStatus|willFail|SUBQ_API_KEY|normalizeOrder|normalize-order|consumer-migration|Bearer\s+[A-Za-z0-9]/i);
    assert.equal(packet.files.every((file) => !file.fileId.startsWith("verifier/")), true);
    const repeat = assemblePacket(id);
    assert.equal(packet.sha256, repeat.sha256);
  }
});

test("ablation removes exactly the distant config and changes packet hash", () => {
  const full = assemblePacket("scheduling-window");
  const ablated = assemblePacket("scheduling-window", { excludeFileId: "fixtures/scheduling/tenantPolicies.ts" });
  assert.deepEqual(ablated.omitted, ["fixtures/scheduling/tenantPolicies.ts"]);
  assert.notEqual(full.sha256, ablated.sha256);
  assert.ok(ablated.bytes < full.bytes);
});

function validPrediction(): ImpactPrediction {
  const experiment = getExperiment("calendar-release");
  return {
    assessments: experiment.consumers.map((consumer) => ({
      consumerId: consumer.id,
      verdict: consumer.id === "C-01" ? "regression" : "unaffected",
      failureKind: consumer.id === "C-01" ? "exception" : "none",
      input: consumer.id === "C-01" ? [
        { key: "cancellationAt", value: "1970-01-01T00:00:00.000Z" },
        { key: "renewalBoundaryAt", value: "1970-01-02T00:00:00.000Z" }
      ] : [],
      baselineExpected: consumer.id === "C-01" ? "credit_days:1" : "",
      candidateExpected: consumer.id === "C-01" ? "error:RangeError" : "",
      callPath: consumer.id === "C-01" ? consumer.callPath : [],
      citations: [{ fileId: "fixtures/calendar/calendarConsumers.ts", startLine: 1, endLine: 2 }],
      explanation: "evidence-based assessment",
      proposedRepair: consumer.id === "C-01" ? "preserve reverse-order compatibility" : ""
    }))
  };
}

test("diff-only and retrieval evidence methods produce distinct bounded packets", () => {
  const full = packetForMethod("calendar-release", "full", undefined, 2_000).packet;
  const diff = packetForMethod("calendar-release", "diff-only", undefined, 2_000).packet;
  const retrieval = packetForMethod("calendar-release", "retrieval", undefined, 2_000);
  assert.ok(diff.bytes < full.bytes);
  assert.equal(diff.files.some((file) => file.fileId === "fixtures/calendar/calendarConsumers.ts"), false);
  assert.ok(retrieval.retrieval);
  assert.ok(retrieval.retrieval.byteCap <= 22_000);
  assert.notEqual(full.sha256, diff.sha256);
});

test("prediction validation accepts complete valid output and verification reproduces exact input", () => {
  const experiment = getExperiment("calendar-release");
  const packet = assemblePacket("calendar-release");
  const prediction = validPrediction();
  const validation = validatePrediction(prediction, experiment, packet);
  assert.deepEqual(validation.errors, []);
  const verification = verifyPredictionInputs("calendar-release", prediction);
  const target = verification.find((item) => item.consumerId === "C-01");
  assert.equal(target?.reproduced, true);
  assert.equal(target?.repairVerified, true);
});

test("call-path validation accepts evidence-grounded references and rejects invented labels", () => {
  const experiment = getExperiment("calendar-release");
  const packet = assemblePacket("calendar-release");
  const prediction = validPrediction();
  const target = prediction.assessments.find((assessment) => assessment.consumerId === "C-01");
  assert.ok(target);
  target.callPath = [
    "fixtures/calendar/calendarConsumers.ts:0053 durationDaysBetween",
    "durationDaysBetween",
    "node_modules/date-candidate/intervalToDuration/index.js:0059"
  ];
  assert.deepEqual(validatePrediction(prediction, experiment, packet).errors, []);
  target.callPath = ["C-01.run", "inventedOraclePath"];
  const errors = validatePrediction(prediction, experiment, packet).errors;
  assert.ok(errors.some((error) => error.includes("unsupported call path step C-01.run")));
  assert.ok(errors.some((error) => error.includes("unsupported call path step inventedOraclePath")));
});

test("prediction verification also runs in a scrubbed worker process", async () => {
  const verification = await verifyPredictionInWorker("calendar-release", validPrediction());
  const target = verification.find((item) => item.consumerId === "C-01");
  assert.equal(target?.reproduced, true);
});

test("mock transport exercises the Savant request, sealed receipt and worker without a live key", async t => {
  const key = process.env.SUBQ_API_KEY;
  process.env.SUBQ_API_KEY = "offline-test";
  t.after(() => {
    if (key === undefined) delete process.env.SUBQ_API_KEY;
    else process.env.SUBQ_API_KEY = key;
  });
  const writes: string[] = [];
  t.mock.method(fs, "writeFileSync", (file: string, content: string) => {
    assert.equal(path.dirname(file), path.join(process.cwd(), "receipts"));
    writes.push(JSON.parse(content).kind);
  });
  const transport = t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "https://api.subq.ai/v1/chat/completions");
    const body = JSON.parse(String(options.body));
    assert.equal(body.model, "subq-savant-1.4");
    assert.equal(body.response_format.json_schema.strict, true);
    assert.match(body.messages[1].content, /calendarConsumers\.ts/);
    assert.equal(body.stream, true);
    assert.doesNotMatch(body.messages[1].content, /date-repaired|2\.29\.2|logisticsPolicy\.ts sha256=/);
    const content = JSON.stringify(validPrediction());
    const stream = [
      `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } })}\n\n`,
      "data: [DONE]\n\n"
    ].join("");
    return new Response(stream, { status: 200, headers: { "content-type": "text/event-stream" } });
  });
  const result = await runLiveSavantReview("calendar-release", {
    confirm: true, method: "full", excludeFileId: "fixtures/calendar/logisticsPolicy.ts"
  });
  assert.equal(transport.mock.callCount(), 1);
  assert.deepEqual(writes, ["prediction", "verdict"]);
  assert.equal(result.verification.find(v => v.consumerId === "C-01")?.reproduced, true);
});

test("wrong expected oracle cannot pass even when a separate input fails", () => {
  const prediction = validPrediction();
  const target = prediction.assessments.find((assessment) => assessment.consumerId === "C-01");
  assert.ok(target);
  target.candidateExpected = "error:TypeError";
  const verification = verifyPredictionInputs("calendar-release", prediction);
  assert.equal(verification.find((item) => item.consumerId === "C-01")?.reproduced, false);
});

test("validation rejects duplicate IDs, fake citations, unknown files and incomplete roster", () => {
  const experiment = getExperiment("calendar-release");
  const packet = assemblePacket("calendar-release");
  const duplicate = validPrediction();
  duplicate.assessments[1].consumerId = "C-01";
  assert.ok(validatePrediction(duplicate, experiment, packet).errors.some((error) => error.includes("duplicate consumerId")));
  const fake = validPrediction();
  fake.assessments[0].citations = [{ fileId: "verifier/secret.ts", startLine: 1, endLine: 2 }];
  assert.ok(validatePrediction(fake, experiment, packet).errors.some((error) => error.includes("not in packet")));
  const incomplete = { assessments: validPrediction().assessments.slice(0, 3) };
  assert.ok(validatePrediction(incomplete, experiment, packet).errors.some((error) => error.includes("omitted consumer")));
});

test("scoring uses raw counts and correct precision recall", () => {
  const score = scoreAffected(["a", "b"], ["a", "c"], ["a", "b", "c", "d"], [], ["a"]);
  assert.deepEqual([score.tp, score.fp, score.fn, score.tn], [1, 1, 1, 1]);
  assert.equal(score.precision, 0.5);
  assert.equal(score.recall, 0.5);
  assert.equal(score.exactWitnessRate, 0.5);
});

test("failed or unauthenticated live calls cannot appear as successful predictions", async () => {
  const receiptDir = path.join(process.cwd(), "receipts");
  const before = fs.existsSync(receiptDir) ? fs.readdirSync(receiptDir).filter((name) => name.startsWith("prediction-")).length : 0;
  const originalKey = process.env.SUBQ_API_KEY;
  delete process.env.SUBQ_API_KEY;
  await assert.rejects(() => runLiveSavantReview("calendar-release", { confirm: true }), /SUBQ_API_KEY is missing/);
  if (originalKey) process.env.SUBQ_API_KEY = originalKey;
  const after = fs.existsSync(receiptDir) ? fs.readdirSync(receiptDir).filter((name) => name.startsWith("prediction-")).length : 0;
  assert.equal(after, before);
});

test("offline report sample exists and contains no fabricated live winner", () => {
  const reportPath = path.join(process.cwd(), "reports", "offline-sample.json");
  assert.equal(fs.existsSync(reportPath), true);
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8")) as { results: Array<{ methods: { aftershockFullContext: { status: string } } }> };
  assert.equal(report.results[0].methods.aftershockFullContext.status, "not_run_offline");
});
