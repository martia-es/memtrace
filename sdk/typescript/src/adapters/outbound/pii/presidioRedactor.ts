/**
 * Anonymization of personal data with Presidio (ADR-021, ADR-084, ADR-095).
 *
 *     import { initTracer, pii } from "@memtrace-ai/sdk";
 *     initTracer({ redact: await pii.PresidioRedactor.create({ language: "es", url: "http://localhost:5002" }) });
 *
 * Presidio has no JavaScript engine, so `PresidioRedactor` asks a Presidio **analyzer service** (the official
 * `mcr.microsoft.com/presidio-analyzer` image) which parts of a text are personal data, and masks them here with `****`.
 * The service runs the same recognizers and spaCy models as the Python SDK, so detection is the same. Run it where the agent
 * runs (a local container or a sidecar): the text of your spans is sent to it.
 *
 * Secrets (API keys, passwords...) are masked by the SDK itself, with or without this module.
 */
import { maskRanges } from "../../../domain/redaction.js";
import type { PiiRedactor } from "../../../ports/outbound/redaction.js";
import { TextRedactor } from "./textRedactor.js";

// Precise entity types. Noisy ones (LOCATION, ORGANIZATION, DATE_TIME, NRP, URL, AGE, ID) are left out on purpose: they mask
// "San Francisco" or "tomorrow" and make traces useless. Ask for them explicitly with `entities` if you need them.
export const DEFAULT_ENTITIES = [
  "PERSON", "EMAIL_ADDRESS", "PHONE_NUMBER", "CREDIT_CARD", "IBAN_CODE", "IP_ADDRESS", "CRYPTO", "MEDICAL_LICENSE", "US_SSN",
  "US_PASSPORT", "US_ITIN", "US_DRIVER_LICENSE", "US_BANK_NUMBER", "UK_NHS", "ES_NIF", "ES_NIE",
];

const MIN_TEXT_LENGTH = 3;
const CACHE_SIZE = 4096;

export interface PresidioOptions {
  /** Base URL of the Presidio analyzer service. Default `PRESIDIO_ANALYZER_URL`, else `http://localhost:5002`. */
  url?: string;
  /** Language of the text (the service must have a model for it). Default `"en"`. */
  language?: string;
  /** Presidio entity types to mask; default `DEFAULT_ENTITIES` (those the service supports for the language). */
  entities?: string[];
  /** Minimum confidence (0-1) to mask a finding; raise it to mask less. Default 0.4. */
  scoreThreshold?: number;
  /** Exact strings that must never be masked (your company or product name). */
  allowList?: string[];
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/**
 * Replaces personal data with `****` using a Presidio analyzer service. The mask is the same fixed `****` the SDK uses for
 * secrets, whatever the type or length of the data.
 */
export class PresidioRedactor implements PiiRedactor {
  private constructor(private readonly text: TextRedactor) {}

  redact(value: unknown): Promise<unknown> {
    return this.text.redact(value);
  }

  /**
   * Contacts the service now, so a wrong URL, a language without a model or no supported entity fails at startup. If the service
   * stops answering later, the content of the span is replaced by `[UNSERIALIZABLE]`: personal data is never exported unmasked.
   * Results are cached per text, so a conversation history resent on every turn is analyzed once.
   */
  static async create(options: PresidioOptions = {}): Promise<PresidioRedactor> {
    const base = (options.url ?? process.env.PRESIDIO_ANALYZER_URL ?? "http://localhost:5002").replace(/\/+$/, "");
    const language = options.language ?? "en";
    const threshold = options.scoreThreshold ?? 0.4;
    const allowList = options.allowList ?? [];
    const doFetch = options.fetch ?? fetch;
    const timeout = options.timeoutMs ?? 5000;

    const call = async (path: string, init?: RequestInit): Promise<any> => {
      const response = await doFetch(base + path, { ...init, signal: AbortSignal.timeout(timeout) });
      if (!response.ok) throw new Error(`Presidio answered ${response.status}`);
      return response.json();
    };

    let supported: string[];
    try {
      supported = await call(`/supportedentities?language=${encodeURIComponent(language)}`);
    } catch (error) {
      throw new Error(`Could not reach the Presidio analyzer at ${base}: ${(error as Error).message}. Run: docker run -p 5002:3000 mcr.microsoft.com/presidio-analyzer`);
    }
    const wanted = options.entities ?? DEFAULT_ENTITIES;
    const selected = wanted.filter((entity) => supported.includes(entity));
    if (selected.length === 0) throw new Error(`None of the requested entities are supported for ${JSON.stringify(language)}: ${JSON.stringify([...supported].sort())}`);

    const cache = new Map<string, Promise<string>>();
    const anonymize = (text: string): Promise<string> => {
      if (text.length < MIN_TEXT_LENGTH || !/[\p{L}\p{N}]/u.test(text)) return Promise.resolve(text);
      const hit = cache.get(text);
      if (hit) return hit;
      const pending = call("/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language, entities: selected, score_threshold: threshold, allow_list: allowList }),
      }).then((findings: Array<{ start: number; end: number }>) => maskRanges(text, findings));
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value as string);
      cache.set(text, pending);
      pending.catch(() => cache.delete(text)); // a failure is not remembered: the next span tries again
      return pending;
    };
    return new PresidioRedactor(new TextRedactor(anonymize));
  }
}
