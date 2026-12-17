import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";

const receiptDir = path.join(process.cwd(), "receipts");

export function stableHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export function writeReceipt(kind: "prediction" | "verdict" | "run", payload: unknown): { id: string; digest: string; file: string } {
  fs.mkdirSync(receiptDir, { recursive: true });
  const id = randomUUID();
  const receipt = { id, kind, createdAt: new Date().toISOString(), payload };
  const digest = stableHash(receipt);
  const file = path.join(receiptDir, `${kind}-${id}.json`);
  fs.writeFileSync(file, JSON.stringify({ ...receipt, digest }, null, 2));
  return { id, digest, file };
}

export function readReceipts(): Array<Record<string, unknown>> {
  if (!fs.existsSync(receiptDir)) return [];
  return fs.readdirSync(receiptDir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(fs.readFileSync(path.join(receiptDir, name), "utf8")) as Record<string, unknown>);
}
