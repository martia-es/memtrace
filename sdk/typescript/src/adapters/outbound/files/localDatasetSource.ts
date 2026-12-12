import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { toItem } from "../../../domain/dataset.js";
import type { EvalItem } from "../../../domain/evaluation.js";
import type { DatasetSource } from "../../../ports/outbound/evaluation.js";

/** Reads a `.json` (list of rows) or `.jsonl` (one row per line) file. `version` is a content fingerprint (`sha256:<12 hex>`). */
export class LocalFileDatasetSource implements DatasetSource {
  version?: string;
  constructor(private readonly path: string) {}

  async fetch(): Promise<EvalItem[]> {
    const raw = await readFile(this.path);
    this.version = `sha256:${createHash("sha256").update(raw).digest("hex").slice(0, 12)}`;
    const text = raw.toString("utf8");
    const rows = extname(this.path).toLowerCase() === ".jsonl"
      ? text.split(/\r?\n/).filter((line) => line.trim()).map((line) => JSON.parse(line))
      : JSON.parse(text);
    if (!Array.isArray(rows)) throw new Error(`${this.path}: expected a JSON list of rows`);
    return rows.map(toItem);
  }
}
