import { describe, expect, it } from "vitest";
import { buildTourSteps, tourSeenKey } from "@/domain/tour";

describe("recorrido de bienvenida", () => {
  it("una parada por entrada visible, con Assistants solo si puede verlo", () => {
    expect(buildTourSteps({ navIds: ["overview", "prompts"], assistants: false, needsConnect: false }).map((s) => s.id)).toEqual(["overview", "prompts"]);
    expect(buildTourSteps({ navIds: ["overview"], assistants: true, needsConnect: false }).map((s) => s.anchor)).toEqual(["nav-overview", "nav-assistants"]);
  });

  it("sin trazas empieza por conectar el agente", () => {
    expect(buildTourSteps({ navIds: ["overview"], assistants: false, needsConnect: true })[0]).toEqual({ id: "connect", anchor: "nav-conversations" });
  });

  it("la marca de visto es por usuario", () => {
    expect(tourSeenKey("a@x.io")).not.toBe(tourSeenKey("b@x.io"));
  });
});
