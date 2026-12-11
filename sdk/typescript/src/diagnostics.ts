export type TracingState = "not_initialized" | "disabled" | "active" | "initialization_error" | "shutdown";
export type TracingError = "initialization_failed" | "export_failed" | "export_exception" | "flush_failed";

/** Local export-batch results. A successful export is not proof of storage in the backend. */
export interface TracingStatus {
  state: TracingState;
  exportSuccesses: number;
  exportFailures: number;
  lastError?: TracingError;
}

export class TracingDiagnostics {
  state: TracingState = "not_initialized";
  exportSuccesses = 0;
  exportFailures = 0;
  lastError?: TracingError;

  recordExport(success: boolean, error: TracingError = "export_failed"): void {
    if (success) this.exportSuccesses++;
    else { this.exportFailures++; this.lastError = error; }
  }

  snapshot(): TracingStatus {
    return { state: this.state, exportSuccesses: this.exportSuccesses,
      exportFailures: this.exportFailures, ...(this.lastError ? { lastError: this.lastError } : {}) };
  }
}
