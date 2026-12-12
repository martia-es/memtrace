import type { Finding } from "../../../domain/lesson.js";
import { openSource, type SourceOptions } from "./source.js";

export function findings(options: SourceOptions & { since?: string; until?: string } = {}): Promise<Finding[]> {
  return openSource(options).findings({ since: options.since, until: options.until });
}
