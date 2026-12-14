import { describe, expect, it } from "vitest";
import { conversationTurns, foldForReview, humanizeName } from "@/domain/review-thread";
import { langchainAdapter, spanIo } from "@/domain/span-io";

describe("conversationTurns", () => {
  it("reads a blocked message as the user's, with the reply only once", () => {
    const content = { input: { message: "Mi correo es [EMAIL]", reply: "No proceso datos personales." }, output: "No proceso datos personales." };
    const io = spanIo({ attributes: {}, content } as unknown as Parameters<typeof spanIo>[0]);
    expect(conversationTurns([...io.input, ...io.output])).toEqual([
      { kind: "user", text: "Mi correo es [EMAIL]" },
      { kind: "answer", text: "No proceso datos personales." },
    ]);
  });

  const messages = [
    { role: "system", content: "You are a weather bot" },
    { role: "user", content: "Que tiempo va a hacer hoy en Almeria?" },
    { role: "assistant", content: [{ type: "tool_call", id: "call_ai_1", name: "get_weather", arguments: { days: 1, location: "Almeria" } }] },
    { role: "user", content: [{ type: "tool_call_response", id: "call_ai_1", result: { temperature_c: 23.7 } }] },
  ];

  it("turns tool calls into a sentence without ids or JSON, and tool data into a collapsed block", () => {
    const turns = conversationTurns(langchainAdapter.parse(messages));
    expect(turns.map((t) => t.kind)).toEqual(["user", "action", "data"]);
    expect(turns[1]).toEqual({ kind: "action", summary: "Used Get weather (days: 1, location: Almeria)" });
    expect(turns[2]).toMatchObject({ kind: "data", source: "Get weather" });
  });

  it("marks the last assistant text as the reply to review, and none when the trace lacks it", () => {
    expect(conversationTurns(langchainAdapter.parse(messages)).some((t) => t.kind === "answer")).toBe(false);
    const withReply = [...messages, { role: "assistant", content: "Hoy habrá tormenta." }];
    const turns = conversationTurns(langchainAdapter.parse(withReply));
    expect(turns.at(-1)).toEqual({ kind: "answer", text: "Hoy habrá tormenta." });
  });

  it("does not take an earlier assistant turn of the history as the reply to review", () => {
    const history = [
      { role: "user", content: "Hola" },
      { role: "assistant", content: "¡Hola! ¿En qué puedo ayudarte?" },
      { role: "user", content: "¿qué tiempo hace?" },
    ];
    const turns = conversationTurns(langchainAdapter.parse(history));
    expect(turns.map((t) => t.kind)).toEqual(["user", "message", "user"]);
  });

  it("humanizes function names", () => {
    expect(humanizeName("get_weather")).toBe("Get weather");
    expect(humanizeName("searchOrders")).toBe("Search orders");
  });
});

describe("foldForReview", () => {
  const history = [
    { role: "user", content: "Hola" },
    { role: "assistant", content: "¡Hola! ¿En qué puedo ayudarte?" },
    { role: "user", content: "¿qué tiempo hace en Asturias?" },
    { role: "assistant", content: [{ type: "tool_call", id: "c1", name: "get_weather", arguments: { location: "Asturias" } }, { type: "tool_call", id: "c2", name: "get_uv_and_pollen", arguments: { location: "Asturias" } }] },
    { role: "user", content: [{ type: "tool_call_response", id: "c1", result: { t: 26 } }, { type: "tool_call_response", id: "c2", result: { uv: 2 } }] },
    { role: "assistant", content: "Hay 26 °C." },
  ];

  it("sets aside what came before the last user message and folds the tool steps after it into one row", () => {
    const { earlier, recent } = foldForReview(conversationTurns(langchainAdapter.parse(history)));
    expect(earlier.map((t) => t.kind)).toEqual(["user", "message"]);
    expect(recent.map((t) => t.kind)).toEqual(["user", "steps", "answer"]);
    const steps = recent[1]!;
    expect(steps.kind === "steps" && steps.actions).toHaveLength(2);
    expect(steps.kind === "steps" && steps.data[0]?.source).toBe("Get weather");
  });

  it("leaves a conversation without earlier messages or tools as it is", () => {
    const turns = conversationTurns(langchainAdapter.parse([{ role: "user", content: "Hola" }, { role: "assistant", content: "Buenas" }]));
    expect(foldForReview(turns)).toEqual({ earlier: [], recent: turns });
  });
});
