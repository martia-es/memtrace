import { permissionsOf } from "../permissions";
import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { computed, defineComponent, h } from "vue";
import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { ApiError } from "@/application/trace-api";
import { CURRENT_EXPERIMENT, IDENTITY_API, TRACE_API } from "@/dependency-container";
import type { ExperimentDto } from "@/application/identity-api";
import AnnotationQueuesPage from "@/ui/pages/AnnotationQueuesPage.vue";
import AnnotationQueuePage from "@/ui/pages/AnnotationQueuePage.vue";
import AnnotationQueueReviewPage from "@/ui/pages/AnnotationQueueReviewPage.vue";
import { chooseOption } from "./select";
import { FakeIdentityApi, FakeTraceApi, node, queueDetail, queueItemDto, queueResultItem, queueSummary, scoreConfigDto, traceDetail } from "../fakes";

async function setup(component: object, api: FakeTraceApi, path: string, props: Record<string, unknown> = {}, role: ExperimentDto["myRole"] = "technical", identity = new FakeIdentityApi()) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/e/:experimentId/annotation-queues", name: "annotation-queues", component: { template: "<div />" } },
      { path: "/e/:experimentId/annotation-queues/:queueId", name: "annotation-queue", component: { template: "<div />" } },
      { path: "/e/:experimentId/runs", name: "runs", component: { template: "<div />" } },
      { path: "/e/:experimentId/annotation-queues/:queueId/review", name: "annotation-queue-review", component: { template: "<div />" } },
      { path: "/e/:experimentId/traces/:traceId", name: "trace", component: { template: "<div />" } },
      { path: "/datasets/:datasetId", name: "dataset", component: { template: "<div />" } },
      { path: "/datasets/:datasetId/runs/:runId", name: "dataset-run", component: { template: "<div />" } },
    ],
  });
  await router.push(path);
  await router.isReady();
  const experiment = computed(() => ({ id: "e1", myRole: role, permissions: permissionsOf(role) }) as ExperimentDto);
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(component, props))) });
  const wrapper = mount(Host, {
    attachTo: document.body,
    global: { plugins: [[Quasar, { plugins: { Dark, Notify } }], router], provide: { [TRACE_API as symbol]: api, [IDENTITY_API as symbol]: identity, [CURRENT_EXPERIMENT as symbol]: experiment } },
  });
  await flushPromises();
  return { wrapper, router };
}

const body = () => document.body;
// las acciones secundarias de cada fila viven en el menú ⋯
const menuAction = async (wrapper: { get: (sel: string) => { trigger: (e: string) => Promise<unknown> } }, label: string) => {
  await wrapper.get('[data-testid="queue-more"]').trigger("click");
  await flushPromises();
  await click([...body().querySelectorAll(".menu-list button")].reverse().find((b) => b.textContent === label));
};
const menuLabels = async (wrapper: { get: (sel: string) => { trigger: (e: string) => Promise<unknown> } }) => {
  await wrapper.get('[data-testid="queue-more"]').trigger("click");
  await flushPromises();
  const menus = body().querySelectorAll(".menu-list");
  return [...menus[menus.length - 1]!.querySelectorAll("button")].map((b) => b.textContent);
};
const click = async (el: Element | null | undefined) => {
  if (!el) throw new Error("element not found");
  (el as HTMLElement).click();
  await flushPromises();
};
const setValue = async (el: Element | null, value: string) => {
  const input = el as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event("input"));
  await flushPromises();
};

describe("AnnotationQueuesPage", () => {
  it("lists queues with their progress and starts a review", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary()];
    const { wrapper, router } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues");
    const row = wrapper.get('[data-testid="queue-row"]');
    expect(row.text()).toContain("Chatbot answers");
    expect(row.text()).toContain("1 of 4");
    expect(row.text()).toContain("3 pending");

    await row.findAll("button").find((b) => b.text() === "Review")!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("annotation-queue-review");
    expect(router.currentRoute.value.params.queueId).toBe("q-1");
  });

  it("filters one screen by scope and status, kept in the URL", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary({ id: "q-mine", name: "Mine", isReviewer: true }), queueSummary({ id: "q-other", name: "Other", isReviewer: false }), queueSummary({ id: "q-old", name: "Old", archivedAt: "2026-01-01T00:00:00Z" })];
    const names = (w: { findAll: (s: string) => { text: () => string }[] }) => w.findAll('[data-testid="queue-row"]').map((r) => r.text());

    const inbox = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues");
    expect(names(inbox.wrapper)).toHaveLength(1);
    expect(names(inbox.wrapper)[0]).toContain("Mine");
    expect(inbox.wrapper.find('[role="tablist"]').exists()).toBe(false);
    inbox.wrapper.unmount();

    const all = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues?scope=all");
    expect(names(all.wrapper)).toHaveLength(2);
    all.wrapper.unmount();

    const archived = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues?scope=all&status=archived");
    expect(names(archived.wrapper)).toHaveLength(1);
    expect(names(archived.wrapper)[0]).toContain("Old");
    await archived.wrapper.get('[data-testid="status-active"]').trigger("click");
    await new Promise((r) => setTimeout(r, 0));
    await archived.wrapper.get('[data-testid="scope-assigned"]').trigger("click");
    await archived.router.isReady();
    await new Promise((r) => setTimeout(r, 0));
    expect(archived.router.currentRoute.value.query).toEqual({});
  });

  it("shows each reviewer's photo, or their initials, labelled with their name (shown as a tooltip on hover)", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary({ assignedReviewers: [{ userId: "u-1", name: "Ana García", image: "https://img/ana.png" }, { userId: "u-2", name: "Luis Pérez", image: null }] })];
    const { wrapper } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues");
    const avatars = wrapper.findAll('[data-testid="queue-reviewer"]');
    expect(avatars).toHaveLength(2);
    expect(avatars[0]!.find("img").attributes("src")).toBe("https://img/ana.png");
    expect(avatars[1]!.text()).toContain("LP");
    expect(avatars.map((a) => a.attributes("aria-label"))).toEqual(["Ana García", "Luis Pérez"]);
  });

  it("does not offer Review (nor count its pending items) for a queue where I am not a reviewer", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary({ isReviewer: false })];
    const { wrapper } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues?scope=all");
    expect(wrapper.findAll("button").some((b) => b.text() === "Review")).toBe(false);
    expect(wrapper.findAll("button").some((b) => b.text() === "View results")).toBe(true);
  });

  it("does not show curation work to people who only review", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary({ toCurate: 3 })];
    const { wrapper } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues", {}, "business");
    expect(wrapper.find("[data-testid=curate-inbox]").exists()).toBe(false);
    expect(wrapper.find("[data-testid=queue-to-curate]").exists()).toBe(false);
  });

  it("offers View results instead of Review when nothing is pending", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary({ progress: { pending: 0, completed: 4, skipped: 0 } })];
    const { wrapper } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues");
    expect(wrapper.findAll("button").some((b) => b.text() === "Review")).toBe(false);
    expect(wrapper.findAll("button").some((b) => b.text() === "View results")).toBe(true);
  });

  it("hides queue management from plain members but still lets them add traces", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary()];
    const { wrapper } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues", {}, "business");
    expect(wrapper.find('[data-testid="new-queue"]').exists()).toBe(false);
    const labels = await menuLabels(wrapper);
    expect(labels).not.toContain("Archive");
    expect(labels).toContain("Add traces");
  });

  it("creates a queue with the chosen rubric", async () => {
    const api = new FakeTraceApi();
    const identity = new FakeIdentityApi();
    identity.scoreConfigs = [scoreConfigDto({ id: "cfg-1", name: "tone" }), scoreConfigDto({ id: "cfg-2", name: "helpful" })];
    api.reviewerCandidates = [
      { userId: "u-ana", email: "ana@acme.com", name: "Ana" },
      { userId: "u-luis", email: "luis@acme.com", name: "Luis" },
    ];
    const { wrapper } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues", {}, "technical", identity);

    await wrapper.get('[data-testid="new-queue"]').trigger("click");
    await flushPromises();
    await setValue(body().querySelector('[aria-label="Queue name"]'), "Tone review");
    const checkboxes = [...body().querySelectorAll<HTMLInputElement>('.rubric input[type="checkbox"]')];
    const create = () => [...body().querySelectorAll("button")].find((b) => b.textContent === "Create") as HTMLButtonElement;
    expect(create().disabled).toBe(true);
    await click(checkboxes[2]); // primera config de la rúbrica (las dos primeras casillas son los miembros)
    expect(create().disabled).toBe(true); // sin revisores no se puede crear
    await click(checkboxes[1]); // Luis
    await click(create());

    expect(api.createdQueues).toEqual([{ name: "Tone review", instructions: null, requiredAnnotations: 1, prioritization: "fifo", reviewerIds: ["u-luis"], rubric: [{ configId: "cfg-1", required: true }] }]);
  });

  it("creates a queue that serves the most uncertain items first", async () => {
    const api = new FakeTraceApi();
    const identity = new FakeIdentityApi();
    identity.scoreConfigs = [scoreConfigDto({ id: "cfg-1", name: "tone" })];
    api.reviewerCandidates = [{ userId: "u-luis", email: "luis@acme.com", name: "Luis" }];
    const { wrapper } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues", {}, "technical", identity);

    await wrapper.get('[data-testid="new-queue"]').trigger("click");
    await flushPromises();
    await setValue(body().querySelector('[aria-label="Queue name"]'), "Doubtful");
    await chooseOption(document.body, "[aria-label='Review order']", "Most uncertain first");
    const checkboxes = [...body().querySelectorAll<HTMLInputElement>('.rubric input[type="checkbox"]')];
    await click(checkboxes[1]); // config
    await click(checkboxes[0]); // Luis
    await click([...body().querySelectorAll("button")].find((b) => b.textContent === "Create") as HTMLButtonElement);

    expect(api.createdQueues[0]?.prioritization).toBe("uncertainty");
  });

  it("adds traces by filter as a bounded snapshot", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary()];
    const { wrapper } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues");
    await menuAction(wrapper, "Add traces");
    await flushPromises();
    await click(body().querySelector('input[type="checkbox"]'));
    await click(body().querySelector(".modal-form button[type=submit]"));

    expect(api.addedToQueue).toHaveLength(1);
    expect(api.addedToQueue[0]!.queueId).toBe("q-1");
    expect(api.addedToQueue[0]!.body).toMatchObject({ fromFilter: { hasErrors: true, limit: 100 } });
  });

  it("can pick the traces at random from all matches instead of the first ones", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary()];
    const { wrapper } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues");
    await menuAction(wrapper, "Add traces");
    await flushPromises();
    await click(body().querySelector('[aria-label="Random sample"]'));
    await setValue(body().querySelector('[aria-label="Limit"]'), "30");
    await click(body().querySelector(".modal-form button[type=submit]"));

    const sent = api.addedToQueue[0]!.body as { fromFilter: Record<string, unknown> };
    expect(sent.fromFilter.sample).toEqual({ size: 30 });
    expect(sent.fromFilter).not.toHaveProperty("limit");
  });

  it("opens the queue's own page from Details and from the results button", async () => {
    const api = new FakeTraceApi();
    api.queues = [queueSummary({ progress: { pending: 0, completed: 4, skipped: 0 }, toCurate: 3 })];
    const { wrapper, router } = await setup(AnnotationQueuesPage, api, "/e/e1/annotation-queues");
    expect(wrapper.get("[data-testid=curate-inbox]").text()).toContain("3 reviewed items are waiting for your decision");
    expect(wrapper.get("[data-testid=queue-to-curate]").text()).toContain("3 to review");
    for (const open of [() => menuAction(wrapper, "Details"), () => click(wrapper.get("[data-testid=queue-results-btn]").element), () => click(wrapper.get("[data-testid=open-results]").element)]) {
      await router.push("/e/e1/annotation-queues");
      await open();
      await flushPromises();
      expect(router.currentRoute.value.fullPath).toBe("/e/e1/annotation-queues/q-1");
    }
  });
});

describe("AnnotationQueuePage", () => {
  // los paneles de pruebas anteriores siguen en el body: sin esto `querySelector` encontraría los viejos
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  const cfg = scoreConfigDto({ id: "cfg-1", name: "correct", dataType: "categorical", minValue: null, maxValue: null, categories: [{ label: "good", value: null }, { label: "bad", value: null }] });
  const label = (userId: string, name: string, value: string, comment: string | null = null) => ({ userId, name, value, comment, createdAt: "", isReviewer: true });
  const agreed = queueResultItem({ id: "i1", traceId: "trace-ok", question: "Will it rain?", criteria: [{ configId: "cfg-1", status: "consensus", labels: [label("a", "Ana", "good"), label("b", "Luis", "good")], resolution: null }] });
  const split = queueResultItem({
    id: "i2",
    traceId: "trace-split",
    question: "Do I need an umbrella?",
    needsResolution: true,
    criteria: [{ configId: "cfg-1", status: "disagreement", labels: [label("a", "Ana", "good", "looks right"), label("b", "Luis", "bad", "wrong hour")], resolution: null }],
  });
  const pending = queueResultItem({ id: "i3", traceId: "0123456789abcdef", status: "pending" });
  const me = { id: "u-me", name: "Me", email: "me@x.com" } as Awaited<ReturnType<FakeIdentityApi["getMe"]>>;
  const golden = { datasetId: "d1", datasetName: "Regression", version: "3.0" };

  async function open(rows = [agreed, split, pending], { role = "technical" as ExperimentDto["myRole"], path = "/e/e1/annotation-queues/q-1", reviewerIds = ["someone"] } = {}) {
    const api = new FakeTraceApi();
    api.queues = [queueSummary()];
    api.queueDetail = queueDetail({ configs: [cfg], reviewerIds, requiredAnnotations: 2, instructions: "Be strict", reviewers: [{ userId: "a", name: "Ana", completed: 2, skipped: 1, inProgress: 0 }] });
    api.queueResults = { configs: [cfg], total: rows.length, items: rows };
    api.datasets = { items: [{ id: "d1", name: "Regression" }] } as never;
    const promoted: unknown[] = [];
    api.promoteTracesToDataset = async (_datasetId, bodyArg) => {
      promoted.push(bodyArg);
      return { added: bodyArg.items.map(() => ({}) as never), skipped: [], version: null } as never;
    };
    const identity = new FakeIdentityApi();
    identity.getMe = async () => me;
    const page = await setup(AnnotationQueuePage, api, path, { queueId: "q-1" }, role, identity);
    return { api, promoted, ...page };
  }
  const column = (id: string) => body().querySelector(`[data-testid="column-${id}"]`);

  it("puts each conversation in the column of its real state, and the counts add up", async () => {
    const done = queueResultItem({ id: "i4", traceId: "t4", promotedTo: [golden] });
    const skipped = queueResultItem({ id: "i5", traceId: "t5", status: "skipped" });
    await open([agreed, split, pending, done, skipped]);
    expect(column("ready")!.textContent).toContain("Will it rain?");
    expect(column("decide")!.textContent).toContain("Do I need an umbrella?");
    expect(column("to_review")!.textContent).toContain("0 of 2 reviews");
    expect(column("in_dataset")!.textContent).toContain("Regression v3.0");
    expect(column("reviewed")).toBeNull();
    const counts = [...body().querySelectorAll('[data-testid="column-count"]')].map((c) => Number(c.textContent));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(5);
    expect(body().querySelector('[data-testid="dataset-progress"]')!.textContent).toContain("1 of 5 in the dataset");
    // las no revisables empiezan plegadas
    expect(column("unreviewable")!.querySelector('[data-testid="queue-card"]')).toBeNull();
    await click(body().querySelector('[data-testid="toggle-unreviewable"]'));
    expect(column("unreviewable")!.querySelector('[data-testid="queue-card"]')).not.toBeNull();
  });

  it("never shows a trace id as the title: says whether it has no text or has expired", async () => {
    await open([pending]);
    expect(column("to_review")!.querySelector('[data-testid="card-open"]')!.textContent).toContain("Conversation with no saved text");
    expect(body().textContent).not.toContain("Trace 01234567");
  });

  it("titles an expired conversation with no copy by its date", async () => {
    await open([{ ...pending, expired: true }]);
    expect(column("to_review")!.querySelector('[data-testid="card-open"]')!.textContent).toContain("Expired conversation");
  });

  it("loads every page of a long queue", async () => {
    const api = new FakeTraceApi();
    api.queueDetail = queueDetail({ configs: [cfg] });
    const offsets: unknown[] = [];
    api.getQueueResults = (async (_id: string, params: { offset?: number }) => {
      offsets.push(params.offset);
      return { configs: [cfg], total: 2, items: [params.offset ? split : agreed] };
    }) as never;
    await setup(AnnotationQueuePage, api, "/e/e1/annotation-queues/q-1", { queueId: "q-1" });
    expect(offsets).toEqual([undefined, 1]);
    expect(body().querySelectorAll('[data-testid="queue-card"]')).toHaveLength(2);
  });

  it("only lets Ready cards be ticked and needs a dataset before adding", async () => {
    const { api, promoted } = await open();
    const boxes = [...body().querySelectorAll('[data-testid="card-select"]')];
    expect(boxes).toHaveLength(1);
    expect(column("ready")!.contains(boxes[0]!)).toBe(true);
    expect(body().querySelector('[data-testid="promote-bar"]')).toBeNull();
    await click(boxes[0]);
    expect(body().querySelector<HTMLButtonElement>('[data-testid="promote-run"]')!.disabled).toBe(true);
    await chooseOption(body(), '[data-testid="promote-dataset"]', "Regression");
    await chooseOption(body(), '[data-testid="promote-config"]', "The label of “correct”");
    await flushPromises();
    api.queueResults = { configs: [cfg], total: 1, items: [{ ...agreed, promotedTo: [golden] }] };
    await click(body().querySelector('[data-testid="promote-run"]'));
    expect(promoted).toEqual([{ items: [{ traceId: "trace-ok", expectedOutput: "good", queueId: "q-1" }] }]);
    expect(column("in_dataset")!.textContent).toContain("Will it rain?");
    expect(body().querySelector('[data-testid="promote-bar"]')).toBeNull();
  });

  it("can use the reviewed reply as the expected output", async () => {
    const { promoted } = await open();
    await click(body().querySelector('[data-testid="card-select"]'));
    await chooseOption(body(), '[data-testid="promote-dataset"]', "Regression");
    await chooseOption(body(), '[data-testid="promote-config"]', "The reply that was reviewed");
    await flushPromises();
    await click(body().querySelector('[data-testid="promote-run"]'));
    expect(promoted).toEqual([{ items: [{ traceId: "trace-ok", useObservedOutput: true, queueId: "q-1" }] }]);
  });

  it("settles a disagreement in the panel, apart from the labels, and the card moves to Ready", async () => {
    const { api, router } = await open();
    await click(column("decide")!.querySelector('[data-testid="card-open"]'));
    expect(router.currentRoute.value.query.item).toBe("i2");
    const panel = body().querySelector('[data-testid="queue-item-panel"]')!;
    expect(panel.textContent).toContain("Luis: bad");
    expect(panel.textContent).toContain("wrong hour");
    await click([...panel.querySelectorAll('[data-testid="choice"]')].find((b) => b.textContent === "bad"));
    await setValue(panel.querySelector('textarea[aria-label="Correct answer"]'), "Mañana a las 18h");
    api.queueResults = { ...api.queueResults, items: [agreed, { ...split, needsResolution: false }, pending] };
    await click(panel.querySelector('[data-testid="save-resolution"]'));
    expect(api.resolutions).toEqual([{ queueId: "q-1", itemId: "i2", configId: "cfg-1", body: { value: "bad", expectedOutput: "Mañana a las 18h" } }]);
    expect(router.currentRoute.value.query.item).toBeUndefined();
    expect(column("ready")!.textContent).toContain("Do I need an umbrella?");
  });

  it("types only the correct answer of an agreed conversation, keeping the agreed value", async () => {
    const { api } = await open(undefined, { path: "/e/e1/annotation-queues/q-1?item=i1" });
    const save = () => body().querySelector<HTMLButtonElement>('[data-testid="save-resolution"]')!;
    expect(save().disabled).toBe(true);
    await setValue(body().querySelector('textarea[aria-label="Correct answer"]'), "Yes");
    await click(save());
    expect(api.resolutions[0]).toMatchObject({ itemId: "i1", body: { value: "good", expectedOutput: "Yes" } });
  });

  it("marks what I still have to review, sends me to the review screen and filters to my work", async () => {
    const mineDone = queueResultItem({ id: "i6", traceId: "t6", question: "Already mine", status: "pending", criteria: [{ configId: "cfg-1", status: "consensus", labels: [label("u-me", "Me", "good")], resolution: null }] });
    const { router } = await open([agreed, split, pending, mineDone], { reviewerIds: ["u-me"] });
    expect(column("to_review")!.querySelectorAll('[data-testid="your-turn"]')).toHaveLength(1);
    await click(body().querySelector('[data-testid="scope-mine"]'));
    expect(body().textContent).not.toContain("Already mine");
    expect(body().querySelectorAll('[data-testid="queue-card"]')).toHaveLength(3);
    await click(column("to_review")!.querySelector('[data-testid="card-open"]'));
    expect(router.currentRoute.value.name).toBe("annotation-queue-review");
  });

  it("keeps the summary and the settings of the queue in two side panels", async () => {
    const { api } = await open();
    await click(body().querySelector('[data-testid="queue-open-summary"]'));
    expect(body().querySelector('[data-testid="reviewer-row"]')!.textContent).toContain("Ana");
    expect(body().querySelector('[data-testid="inter-annotator-agreement"]')).not.toBeNull();
    await click(body().querySelector('[data-testid="drawer-close"]'));
    await click(body().querySelector('[data-testid="queue-open-settings"]'));
    expect(body().querySelectorAll('[data-testid="queue-item-row"]')).toHaveLength(3);
    await click([...body().querySelectorAll("button")].find((b) => b.textContent === "Mark unreviewable"));
    expect(api.unreviewable).toEqual(["i1"]);
    await setValue(body().querySelector('input[aria-label="Reviews required per item"]'), "3");
    await click(body().querySelector('[data-testid="save-required"]'));
    expect(api.queuePatches).toEqual([{ queueId: "q-1", patch: { requiredAnnotations: 3 } }]);
  });

  it("shows people who only review their progress and rubric, and never asks for the results", async () => {
    const calls: string[] = [];
    const original = FakeTraceApi.prototype.getQueueResults;
    FakeTraceApi.prototype.getQueueResults = async function (this: FakeTraceApi) {
      calls.push("results");
      return original.call(this);
    };
    try {
      const { router } = await open(undefined, { role: "business", reviewerIds: ["u-me"] });
      expect(calls).toEqual([]);
      expect(body().querySelector('[data-testid="queue-board"]')).toBeNull();
      expect(body().querySelector('[data-testid="queue-open-settings"]')).toBeNull();
      expect(body().querySelector('[data-testid="reviewer-view"]')!.textContent).toContain("Be strict");
      await click(body().querySelector('[data-testid="start-review"]'));
      expect(router.currentRoute.value.name).toBe("annotation-queue-review");
    } finally {
      FakeTraceApi.prototype.getQueueResults = original;
    }
  });
});

describe("AnnotationQueueReviewPage", () => {
  const open = (tweak: (api: FakeTraceApi) => void = () => {}) => {
    const api = new FakeTraceApi();
    api.queueDetail = queueDetail({ instructions: "Be strict" });
    api.detail = traceDetail({ roots: [node({ spanId: "r", name: "agent.run" })] });
    api.nextItems = [queueItemDto({ id: "i1" }), queueItemDto({ id: "i2", traceId: "trace-def" })];
    tweak(api);
    return setup(AnnotationQueueReviewPage, api, "/e/e1/annotation-queues/q-1/review", { queueId: "q-1" }).then((r) => ({ api, ...r }));
  };

  const press = async (key: string) => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key }));
    await flushPromises();
  };

  it("shows the conversation next to the rubric and instructions, and links to the technical trace instead of unfolding it", async () => {
    const { wrapper } = await open();
    expect(wrapper.find('[data-testid="thread"]').exists()).toBe(true);
    expect(wrapper.find('[role="treeitem"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="trace-toggle"]').exists()).toBe(false);
    const link = wrapper.get('[data-testid="trace-link"]');
    expect(link.attributes("href")).toBe("/e/e1/traces/trace-abc");
    expect(link.attributes("target")).toBe("_blank");
    expect(wrapper.get('[data-testid="rubric"]').text()).toContain("Be strict");
    expect(wrapper.get('[data-testid="rubric-config"]').text()).toContain("tone");
  });

  it("will not submit until every required label is filled, then sends them and pulls the next item", async () => {
    const { wrapper, api } = await open();
    const submit = wrapper.get('[data-testid="submit"]');
    expect(submit.attributes("disabled")).toBeDefined();
    expect(submit.text()).toContain("Submit & next");

    await wrapper.findAll("button").find((b) => b.text() === "+ Add note")!.trigger("click");
    await wrapper.get('textarea[aria-label="tone note"]').setValue("good");
    await wrapper.findAll(".choice").find((b) => b.text().startsWith("4"))!.trigger("click");
    expect(submit.attributes("disabled")).toBeUndefined();
    await submit.trigger("click");
    await flushPromises();

    expect(api.completed).toEqual([{ queueId: "q-1", itemId: "i1", labels: [{ configId: "cfg-1", value: "4", comment: "good" }] }]);
    // the form starts clean for the next item
    expect(wrapper.get('[data-testid="submit"]').attributes("disabled")).toBeDefined();
    expect(api.nextItems).toHaveLength(0);
  });

  it("answers with the number keys, folds the answered criterion, lets it be changed and submits with Enter", async () => {
    const { wrapper, api } = await open();
    expect(wrapper.get(".choice kbd").text()).toBe("1");
    await press("4");
    // the criterion is now one line with its answer; the choices are gone until "Change"
    expect(wrapper.findAll(".choice")).toHaveLength(0);
    expect(wrapper.get('[data-testid="rubric-config"]').text()).toContain("4");
    await wrapper.get('[data-testid="rubric-config"] button').trigger("click");
    expect(wrapper.findAll(".choice").length).toBeGreaterThan(0);
    await press("2");
    expect(wrapper.get('[data-testid="rubric-config"]').text()).toContain("2");
    await press("Enter");
    expect(api.completed).toEqual([{ queueId: "q-1", itemId: "i1", labels: [{ configId: "cfg-1", value: "2", comment: null }] }]);
  });

  it("skips with S and ignores the shortcuts while typing", async () => {
    const { wrapper, api } = await open();
    await wrapper.findAll("button").find((b) => b.text() === "+ Add note")!.trigger("click");
    const note = wrapper.get('textarea[aria-label="tone note"]').element;
    note.dispatchEvent(new KeyboardEvent("keydown", { key: "s", bubbles: true }));
    await flushPromises();
    expect(api.skipped).toEqual([]);
    await press("s");
    expect(api.skipped).toEqual(["i1"]);
  });

  it("folds the instructions after the first item", async () => {
    const { wrapper } = await open();
    expect(wrapper.find(".instructions").exists()).toBe(true);
    await press("s");
    expect(wrapper.find(".instructions").exists()).toBe(false);
    await wrapper.get('[data-testid="instructions-toggle"]').trigger("click");
    expect(wrapper.get(".instructions").text()).toContain("Be strict");
  });

  it("skips an item without sending labels", async () => {
    const { wrapper, api } = await open();
    await wrapper.get('[data-testid="skip"]').trigger("click");
    await flushPromises();
    expect(api.skipped).toEqual(["i1"]);
    expect(api.completed).toEqual([]);
  });

  it("marks an item as unreviewable directly from the review page", async () => {
    const { wrapper, api } = await open();
    await wrapper.get('[data-testid="mark-unreviewable"]').trigger("click");
    await flushPromises();
    expect(api.unreviewable).toEqual(["i1"]);
    expect(api.completed).toEqual([]);
  });

  it("says so when the queue has nothing left", async () => {
    const { wrapper } = await open((api) => (api.nextItems = []));
    expect(wrapper.text()).toContain("Nothing left to review here");
  });

  it("explains a trace that no longer exists and still lets the reviewer skip it", async () => {
    const { wrapper } = await open((api) => (api.detail = new ApiError(404, "Not Found")));
    expect(wrapper.get('[data-testid="trace-gone"]').text()).toContain("no longer available");
    expect(wrapper.get('[data-testid="skip"]').attributes("disabled")).toBeUndefined();
  });

  it("does not offer archived configs of the rubric", async () => {
    const { wrapper } = await open((api) => (api.queueDetail = queueDetail({ configs: [scoreConfigDto({ archivedAt: "2026-10-01T00:00:00Z" })] })));
    expect(wrapper.findAll('[data-testid="rubric-config"]')).toHaveLength(0);
    expect(wrapper.get('[data-testid="submit"]').attributes("disabled")).toBeUndefined();
  });
});
