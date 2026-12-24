import { describe, expect, it } from "vitest";
import { LessonDraftService } from "@/application/lesson-draft-service";
import type { LlmClient, LlmCompletionRequest } from "@/application/ports/llm-client";
import type { LlmSettingsRepository } from "@/application/ports/llm-settings-repository";
import type { SecretBox } from "@/application/ports/secret-box";
import type { MemPatterns } from "@/application/ports/trace-repository";
import { LessonNotFoundError, LlmNotConfiguredError, LlmUpstreamError } from "@/domain/errors";
import { parseLessonDraft } from "@/domain/lesson-draft";

const patterns = {
  runAtMs: 1, episodes: 10, failed: 3, unexplained: 0, goalClusters: 1,
  findings: [{ findingId: "f1", cause: "search | KeyError", rule: "r", support: 5, failures: 4, decisiveStep: "search", decisiveError: "KeyError", toolSequence: "", exampleTraceIds: ["ab".repeat(16)] }],
} as unknown as MemPatterns;

function service(answer: string, configured = true) {
  const sent: LlmCompletionRequest[] = [];
  const llm: LlmClient = { complete: async (r) => (sent.push(r), answer) };
  const settings = { get: async () => (configured ? { baseUrl: "https://llm.example", model: "m", apiKeySealed: "sealed" } : null) } as unknown as LlmSettingsRepository;
  const secrets = { open: (_: string, context: string) => `key:${context}` } as unknown as SecretBox;
  return { sent, draft: (findingId: unknown = "f1") => new LessonDraftService(settings, secrets, llm).draft("org-1", findingId, async () => patterns) };
}

describe("borrador de lección", () => {
  const good = '```json\n{"title":"T","situation":"S","failure":"F","guidance":"Do it."}\n```';

  it("usa la clave de la organización y solo manda el hallazgo, sin trazas", async () => {
    const { sent, draft } = service(good);
    await expect(draft()).resolves.toEqual({ model: "m", draft: { title: "T", situation: "S", failure: "F", guidance: "Do it.", match: { tools: ["search"] } } });
    expect(sent[0]?.apiKey).toBe("key:llm:org-1");
    expect(JSON.stringify(sent[0]?.messages)).not.toContain("abababab");
  });

  it("sin modelo configurado no llama a nadie", async () => {
    const { sent, draft } = service(good, false);
    await expect(draft()).rejects.toThrow(LlmNotConfiguredError);
    expect(sent).toHaveLength(0);
  });

  it("un hallazgo que no está en la última pasada no existe", async () => {
    await expect(service(good).draft("other")).rejects.toThrow(LessonNotFoundError);
  });

  it("una respuesta que no sirve es un error del modelo", async () => {
    await expect(service("sorry").draft()).rejects.toThrow(LlmUpstreamError);
  });

  it("un paso chat no es una herramienta que dispare la regla", () => {
    expect(parseLessonDraft('{"title":"T","guidance":"G"}', "chat")?.match).toEqual({});
  });
});
