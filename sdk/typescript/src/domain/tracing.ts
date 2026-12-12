/** Values of the tracing lifecycle, shared by the ports and the application. */
export type TracingState = "not_initialized" | "disabled" | "active" | "initialization_error" | "shutdown";
export type TracingError = "initialization_failed" | "export_failed" | "export_exception" | "flush_failed";

export interface TracingStatus {
  state: TracingState;
  exportSuccesses: number;
  exportFailures: number;
  lastError?: TracingError;
}
