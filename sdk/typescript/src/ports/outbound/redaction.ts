/**
 * Anonymizes personal data in span content before it leaves the process (ADR-021). Secrets are masked by the SDK itself; this is
 * for data with no recognizable shape (names, emails...). `redact` receives text or JSON-compatible data and returns what to
 * keep, and may be asynchronous. If it throws, the content is dropped.
 */
export interface PiiRedactor {
  redact(value: unknown): unknown;
}
