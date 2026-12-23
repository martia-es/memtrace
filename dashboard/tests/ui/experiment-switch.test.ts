import { describe, expect, it } from "vitest";
import { experimentSwitchTarget } from "@/ui/experiment-switch";

const query = { range: "7d" };
const go = (name: string, canSeeSecurity = true) =>
  experimentSwitchTarget({ name, params: { experimentId: "a" } }, "b", { query, canSeeSecurity });
const to = (name: string) => ({ name, params: { experimentId: "b" }, query });

describe("cambiar de experimento", () => {
  it.each(["conversations", "sandboxes", "overview", "overview-patterns", "overview-reports", "overview-catalog", "security", "alerts", "annotation-queues", "prompts", "datasets", "runs", "trends"])(
    "se queda en %s con el rango",
    (name) => expect(go(name)).toEqual(to(name)),
  );

  it.each([
    ["prompt", "prompts"],
    ["dataset", "datasets"],
    ["dataset-run", "runs"],
    ["overview-report", "overview-reports"],
    ["annotation-queue-review", "annotation-queues"],
    ["trends-compare", "trends"],
  ])("desde %s va a %s", (from, list) => expect(go(from)).toEqual(to(list)));

  it("sin permiso de seguridad, Security lleva a Overview", () => {
    expect(go("security", false)).toEqual(to("overview"));
  });

  it("en páginas sin experimento no navega", () => {
    expect(experimentSwitchTarget({ name: "model-pricing", params: {} }, "b", { query, canSeeSecurity: true })).toBeNull();
  });
});
