import { describe, expect, it } from "vitest";
import { MAX_ACTIVE_CHARS, selectActive, type ActiveLesson } from "@/domain/lesson";

const lesson = (id: string, over: Partial<ActiveLesson> = {}): ActiveLesson => ({ id, version: 1, title: id, guidance: id, match: { tools: [id] }, activatedAt: `2026-01-${id.padStart(2, "0")}`, ...over });

describe("reglas que recibe un agente", () => {
  it("sin filtros van todas, las activadas más recientemente primero, hasta 10", () => {
    const all = Array.from({ length: 12 }, (_, i) => lesson(String(i + 1)));
    const out = selectActive(all, { tools: [], intents: [] });
    expect(out).toHaveLength(10);
    expect(out[0]?.id).toBe("12");
  });

  it("con filtros solo las que coinciden en alguno", () => {
    const all = [lesson("1"), lesson("2", { match: { intents: ["booking"] } }), lesson("3")];
    expect(selectActive(all, { tools: ["1"], intents: ["booking"] }).map((l) => l.id)).toEqual(["2", "1"]);
  });

  it("no pasa del presupuesto de texto", () => {
    const long = "x".repeat(MAX_ACTIVE_CHARS - 10);
    expect(selectActive([lesson("2", { guidance: long }), lesson("1", { guidance: long })], {})).toHaveLength(1);
  });
});
