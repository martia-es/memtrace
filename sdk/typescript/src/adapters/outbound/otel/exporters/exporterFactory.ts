import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import type { SpanExporter } from "@opentelemetry/sdk-trace-base";
import { settings } from "../../../../application/settings.js";

const DEFAULT_ENDPOINT = "http://localhost:4318";

export function otlpExporter(endpoint: string | undefined, headers: Record<string, string> | undefined): SpanExporter {
  let url = (endpoint ?? settings.otlpEndpoint ?? DEFAULT_ENDPOINT).replace(/\/+$/, "");
  if (!url.endsWith("/v1/traces")) url += "/v1/traces";
  return new OTLPTraceExporter({ url, headers: { ...settings.otlpHeaders, ...headers }, timeoutMillis: settings.exportTimeoutMs });
}
