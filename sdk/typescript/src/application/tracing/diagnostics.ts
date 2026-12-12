import type { TracingError, TracingState, TracingStatus } from "../../domain/tracing.js";

/** Local export-batch results. A successful export is not proof of storage in the backend. */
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
