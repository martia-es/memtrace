/** A span for every message sent to another agent with `@a2a-js/sdk`, named from its agent card (ADR-053). */
import { sc } from "../../../domain/semconv.js";
import { getTracing } from "../../../ports/inbound/tracing.js";

const PATCHED = Symbol.for("memtrace.patched");

function start(client: any): string | undefined {
  const name: string | undefined = client?.agentCard?.name;
  return name ? getTracing().startRun(`a2a: ${name}`, "agent", { attributes: { [sc.MEMTRACE_PEER_AGENT]: name } }) : undefined;
}

function patch(prototype: any, method: string, wrap: (original: any) => any): void {
  const original = prototype?.[method];
  if (typeof original !== "function" || original[PATCHED]) return;
  const wrapped = wrap(original);
  wrapped[PATCHED] = true;
  prototype[method] = wrapped;
}

export function patchA2aClient(prototype: any): void {
  patch(prototype, "sendMessage", (original) => async function (this: unknown, ...args: unknown[]) {
    const run = start(this);
    try {
      const result = await original.apply(this, args);
      if (run) getTracing().endRun(run);
      return result;
    } catch (error) {
      if (run) getTracing().endRun(run, { error });
      throw error;
    }
  });
  patch(prototype, "sendMessageStream", (original) => async function* (this: unknown, ...args: unknown[]) {
    const run = start(this);
    let failure: unknown;
    try {
      yield* original.apply(this, args);
    } catch (error) {
      failure = error;
      throw error;
    } finally {
      if (run) getTracing().endRun(run, { error: failure });
    }
  });
}

/** Does nothing if `@a2a-js/sdk` is not installed. */
export async function instrumentA2aClient(): Promise<void> {
  const name: string = "@a2a-js/sdk/client"; // not a type dependency
  try {
    patchA2aClient((await import(name)).Client?.prototype);
  } catch { /* optional dependency */ }
}
