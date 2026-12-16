import { describe, expect, it } from "vitest";
import { pickConversationText, type ConversationTextRows } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";

const none: ConversationTextRows = {
  chatInput: "", chatInputAt: 0, agentInput: "", agentInputAt: 0, blockedInput: "", blockedInputAt: 0,
  chatOutput: "", chatOutputAt: 0, blockedOutput: "", blockedOutputAt: 0,
};
const msgs = (role: string, content: string) => JSON.stringify([{ role, content }]);
const blockedStep = { blockedInput: JSON.stringify({ message: "Mi correo es [EMAIL]", reply: "No proceso datos" }), blockedOutput: JSON.stringify("No proceso datos") };

describe("pickConversationText", () => {
  it("reads a blocked turn like the conversation detail does", () => {
    const r = pickConversationText({ ...none, ...blockedStep, blockedInputAt: 10, blockedOutputAt: 10 });
    expect(r).toEqual({ firstInput: msgs("user", "Mi correo es [EMAIL]"), lastOutput: msgs("assistant", "No proceso datos") });
  });

  it("returns nothing when no span carries a message", () => {
    expect(pickConversationText(none)).toEqual({ firstInput: null, lastOutput: null });
  });

  it("uses the earliest input and the latest output across llm and blocked turns", () => {
    const chatFirst = pickConversationText({ ...none, ...blockedStep, chatInput: msgs("user", "hola"), chatInputAt: 5, chatOutput: msgs("assistant", "qué tal"), chatOutputAt: 6, blockedInputAt: 20, blockedOutputAt: 20 });
    expect(chatFirst).toEqual({ firstInput: msgs("user", "hola"), lastOutput: msgs("assistant", "No proceso datos") });
    const blockedFirst = pickConversationText({ ...none, ...blockedStep, chatInput: msgs("user", "hola"), chatInputAt: 50, chatOutput: msgs("assistant", "qué tal"), chatOutputAt: 60, blockedInputAt: 20, blockedOutputAt: 20 });
    expect(blockedFirst).toEqual({ firstInput: msgs("user", "Mi correo es [EMAIL]"), lastOutput: msgs("assistant", "qué tal") });
  });

  it("falls back to invoke_agent when the chat spans have no input", () => {
    const r = pickConversationText({ ...none, agentInput: msgs("user", "pregunta"), agentInputAt: 3 });
    expect(r.firstInput).toBe(msgs("user", "pregunta"));
  });
});
