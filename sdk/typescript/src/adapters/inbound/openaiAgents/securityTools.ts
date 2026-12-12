import { security } from "@memtrace-ai/sdk";

/**
 * Security hook for the OpenAI Agents SDK (ADR-103, ADR-095). One line:
 *
 *     new Agent({ name: "a", tools: protectTools(tools, { policy }) });
 *
 * Function tools are copied with their `invoke` wrapped: the policy is checked before the call and `detectors` run on the result.
 * A blocked call answers the model with an error message instead of throwing, so the run goes on. Other tools pass through.
 */
export function protectTools<T extends { type?: string; name?: string; invoke?: (...args: any[]) => Promise<any> }>(tools: T[], options: security.GuardOptions = {}): T[] {
  const guard = new security.RuntimeGuard(options);
  return tools.map((tool) => {
    if (tool.type !== "function" || typeof tool.invoke !== "function") return tool;
    const invoke = tool.invoke.bind(tool);
    const guarded = async (runContext: unknown, input: string, details?: unknown) => {
      let args: Record<string, unknown> = {};
      try { const parsed = JSON.parse(input); if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) args = parsed; } catch { /* checked with no arguments */ }
      const reason = guard.checkToolCall(String(tool.name), args);
      if (reason) return reason;
      const result = await invoke(runContext, input, details);
      guard.scanOutput(result);
      return result;
    };
    return { ...tool, invoke: guarded };
  });
}
