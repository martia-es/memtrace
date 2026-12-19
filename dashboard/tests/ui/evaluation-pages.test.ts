import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { defineComponent, h } from "vue";
import { describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { ASSISTANT_API, IDENTITY_API, TRACE_API } from "@/dependency-container";
import DatasetsPage from "@/ui/pages/DatasetsPage.vue";
import DatasetDetailPage from "@/ui/pages/DatasetDetailPage.vue";
import DatasetRunDetailPage from "@/ui/pages/DatasetRunDetailPage.vue";
import FilterPill from "@/ui/components/FilterPill.vue";
import RunsPage from "@/ui/pages/RunsPage.vue";

// ECharts needs a real canvas, which jsdom does not have: the charts are not what these tests are about
vi.mock("@/ui/components/EChart.vue", () => ({ default: { name: "EChart", template: '<div class="echart-stub" />' } }));
import { chooseOption, optionLabels } from "./select";
import { FakeAssistantApi, FakeIdentityApi, FakeTraceApi, datasetDto, datasetItemDto, datasetRunItem, datasetRunSummary, datasetVersionDto, runListItem, scoreAggregate } from "../fakes";

async function setup(component: object, api: FakeTraceApi, path: string, assistants = new FakeAssistantApi()) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/overview", name: "overview", component: { template: "<div />" } },
      { path: "/datasets", name: "datasets", component: { template: "<div />" } },
      { path: "/datasets/:datasetId", name: "dataset", component: { template: "<div />" } },
      { path: "/runs", name: "runs", component: { template: "<div />" } },
      { path: "/prompts", name: "prompts", component: { template: "<div />" } },
      { path: "/trends", name: "trends", component: { template: "<div />" } },
      { path: "/trends/compare", name: "trends-compare", component: { template: "<div />" } },
      { path: "/datasets/:datasetId/runs/:runId", name: "dataset-run", component: { template: "<div />" } },
    ],
  });
  await router.push(path);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(component))) });
  const wrapper = mount(Host, {
    global: { plugins: [[Quasar, { plugins: { Dark, Notify } }], router], provide: { [TRACE_API as symbol]: api, [IDENTITY_API as symbol]: new FakeIdentityApi(), [ASSISTANT_API as symbol]: assistants } },
  });
  await flushPromises();
  return { wrapper, router };
}

/** Panel de pestaña visible: los demás siguen montados pero ocultos (TabPanel conserva su estado). */
const activePanel = (wrapper: ReturnType<typeof mount>) => wrapper.find(".tab-panel:not([style*=\"display: none\"])");

async function clickTab(wrapper: ReturnType<typeof mount>, label: string) {
  const tabs = wrapper.findAll('[role="tab"]');
  const tab = tabs.find((t) => t.text() === label);
  if (!tab) throw new Error(`tab "${label}" not found`);
  await tab.trigger("click");
  await flushPromises();
}

describe("DatasetsPage", () => {
  const useList = () => localStorage.setItem("mt.datasets.view", "list");
  const useFiles = () => localStorage.removeItem("mt.datasets.view");

  it("shows one file card per dataset (newest edit first) and opens it on click", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = {
      items: [
        datasetDto({ id: "ds-old", name: "old-set", updatedAt: "2026-09-01T10:00:00Z" }),
        datasetDto({ id: "ds-1", name: "toy-agent-smoke-test", itemCount: 1, runCount: 2, updatedAt: "2026-10-01T10:00:00Z" }),
      ],
    };

    const { wrapper, router } = await setup(DatasetsPage, api, "/datasets");
    const names = wrapper.findAll(".file-name").map((n) => n.text());
    expect(names).toEqual(["toy-agent-smoke-test", "old-set"]);
    const card = wrapper.get('[data-testid="dataset-file-toy-agent-smoke-test"]');
    expect(card.text()).toContain("v1.0");
    expect(card.text()).toContain("1 item · 2 runs");

    await card.get(".file-open").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("dataset");
    expect(router.currentRoute.value.params.datasetId).toBe("ds-1");
  });

  it("switches to the list view and remembers it", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto()] };
    const { wrapper, router } = await setup(DatasetsPage, api, "/datasets");
    expect(wrapper.find("table").exists()).toBe(false);

    await wrapper.findAll(".mt-segmented button").find((b) => b.text() === "List")!.trigger("click");
    await flushPromises();
    expect(wrapper.findAll("th").map((th) => th.text())).toEqual(["Dataset", "Category", "Version", "Items", "Runs", "Edited", ""]);
    expect(localStorage.getItem("mt.datasets.view")).toBe("list");

    await wrapper.find("tbody tr").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.params.datasetId).toBe("ds-1");
  });

  it("shows the category on each card and filters by it", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = {
      items: [
        datasetDto({ id: "ds-1", name: "red-team", category: "security" }),
        datasetDto({ id: "ds-2", name: "faq", category: "functional" }),
        datasetDto({ id: "ds-3", name: "loose" }),
      ],
    };
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");
    expect(wrapper.get('[data-testid="dataset-category-red-team"]').text()).toBe("Security");
    expect(wrapper.find('[data-testid="dataset-category-loose"]').exists()).toBe(false);

    await wrapper.findAll(".cat-filter button").find((b) => b.text().startsWith("Security"))!.trigger("click");
    await flushPromises();
    expect(wrapper.findAll(".file-name").map((n) => n.text())).toEqual(["red-team"]);
  });

  it("changes the category of a dataset", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto({ id: "ds-1", name: "faq" })] };
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");
    await wrapper.get(".file-categorize").trigger("click");
    await flushPromises();
    expect(document.body.textContent).toContain("Category of faq");
  });

  it("filters by name", async () => {
    useList();
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto({ id: "ds-1", name: "good-agent" }), datasetDto({ id: "ds-2", name: "bad-agent" })] };
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");
    expect(wrapper.findAll("tbody tr")).toHaveLength(2);

    await wrapper.find("input").setValue("good");
    await flushPromises();
    expect(wrapper.findAll("tbody tr")).toHaveLength(1);
    expect(wrapper.find("tbody tr").text()).toContain("good-agent");
    useFiles();
  });

  it("asks before deleting a dataset", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto()] };
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");
    await wrapper.get(".file-delete").trigger("click");
    await flushPromises();
    expect(api.deleteDatasetCalls).toEqual([]);
    expect(document.body.textContent).toContain("Delete toy-agent-smoke-test?");

    const confirm = [...document.body.querySelectorAll("button")].find((b) => b.textContent?.includes("Delete dataset"))!;
    confirm.click();
    await flushPromises();
    expect(api.deleteDatasetCalls).toEqual(["ds-1"]);
    wrapper.unmount();
  });

  const clickTestId = async (id: string) => {
    (document.body.querySelector(`[data-testid="${id}"]`) as HTMLElement).click();
    await flushPromises();
  };
  const setInput = async (id: string, value: string) => {
    const input = document.body.querySelector(`[data-testid="${id}"]`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event("input"));
    await flushPromises();
  };

  it("lists folders with their counts and filters the datasets by folder", async () => {
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto({ id: "a", name: "in-weather", folderId: "fo-1" }), datasetDto({ id: "b", name: "loose" })] };
    api.datasetFolders = { items: [{ id: "fo-1", name: "Weather", createdAt: "t", datasetCount: 1 }] };
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");

    expect(wrapper.get('[data-testid="folder-Weather"]').text()).toContain("Weather · 1");
    expect(wrapper.get('[data-testid="folder-none"]').text()).toContain("No folder · 1");
    await wrapper.get('[data-testid="folder-Weather"]').trigger("click");
    expect(wrapper.find('[data-testid="dataset-file-in-weather"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="dataset-file-loose"]').exists()).toBe(false);
    await wrapper.get('[data-testid="folder-none"]').trigger("click");
    expect(wrapper.find('[data-testid="dataset-file-loose"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="dataset-file-in-weather"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("creates, renames and deletes a folder", async () => {
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto()] };
    api.datasetFolders = { items: [{ id: "fo-1", name: "Weather", createdAt: "t", datasetCount: 0 }] };
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");

    await wrapper.get('[data-testid="folder-new"]').trigger("click");
    await flushPromises();
    await setInput("folder-input", "Security");
    await clickTestId("folder-save");
    expect(api.createDatasetFolderCalls).toEqual(["Security"]);

    await wrapper.get('[data-testid="folder-Weather"]').trigger("click");
    await wrapper.get('[data-testid="folder-rename"]').trigger("click");
    await flushPromises();
    await setInput("folder-input", "Forecasts");
    await clickTestId("folder-save");
    expect(api.renameDatasetFolderCalls).toEqual([{ folderId: "fo-1", name: "Forecasts" }]);

    await wrapper.get('[data-testid="folder-delete"]').trigger("click");
    await flushPromises();
    expect(document.body.textContent).toContain("are not deleted");
    await clickTestId("folder-delete-confirm");
    expect(api.deleteDatasetFolderCalls).toEqual(["fo-1"]);
    wrapper.unmount();
  });

  it("renames, moves and duplicates a dataset from its card", async () => {
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto({ id: "ds-1", name: "weather" })] };
    api.datasetFolders = { items: [{ id: "fo-1", name: "Weather", createdAt: "t", datasetCount: 0 }] };
    api.duplicatedDataset = datasetDto({ id: "ds-2", name: "weather (copy)" });
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");
    const card = wrapper.get('[data-testid="dataset-file-weather"]');

    await card.get(".file-rename").trigger("click");
    await flushPromises();
    await setInput("rename-input", "weather v2");
    await clickTestId("rename-save");
    expect(api.updateDatasetCalls).toEqual([{ datasetId: "ds-1", patch: { name: "weather v2" } }]);

    await card.get(".file-move").trigger("click");
    await flushPromises();
    expect(document.body.querySelector('[data-testid="move-select"]')).not.toBeNull();
    await chooseOption(document.body, '[data-testid="move-select"]', "Weather");
    await clickTestId("move-save");
    expect(api.updateDatasetCalls[1]).toEqual({ datasetId: "ds-1", patch: { folderId: "fo-1" } });

    await card.get(".file-duplicate").trigger("click");
    await flushPromises();
    expect(api.duplicateDatasetCalls).toEqual(["ds-1"]);
    wrapper.unmount();
  });

  const pickFile = async (wrapper: { get: (s: string) => { element: Element; trigger: (e: string) => Promise<void> } }, file: File) => {
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, "files", { value: [file], configurable: true });
    await input.trigger("change");
    await flushPromises();
  };
  const textFile = (name: string, content: string) => {
    const file = new File([content], name);
    file.text = async () => content;
    return file;
  };

  it("previews a .csv, then creates the dataset and opens it", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto()] };
    api.createdDataset = datasetDto({ id: "ds-new", name: "weather" });
    const { wrapper, router } = await setup(DatasetsPage, api, "/datasets");

    await pickFile(wrapper, textFile("weather.csv", "input,expected_output\n¿Tiempo en Almería?,Soleado\n,sin input\n"));
    expect(api.createDatasetCalls).toEqual([]); // nada se guarda hasta pulsar Importar
    expect(document.body.textContent).toContain("¿Tiempo en Almería?");
    (document.body.querySelector('[data-testid="import-save"]') as HTMLButtonElement).click();
    await flushPromises();

    expect(api.createDatasetCalls).toEqual(["weather"]);
    expect(api.commitDatasetChangesCalls).toEqual([{ datasetId: "ds-new", changes: { add: [{ input: "¿Tiempo en Almería?", expectedOutput: "Soleado", metadata: null }] } }]);
    expect(router.currentRoute.value.params.datasetId).toBe("ds-new");
  });

  it("reads a .jsonl and warns about rows repeated inside the file, skipping them by default", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto()] };
    api.createdDataset = datasetDto({ id: "ds-new", name: "q" });
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");

    await pickFile(wrapper, textFile("q.jsonl", ['{"input":"What is the weather in Madrid?","expected_output":"Sunny"}', '{"input":"what is the weather  in madrid?"}', '{"input":"Is it raining in Bilbao?"}'].join("\n")));
    expect(document.body.querySelector('[data-testid="duplicates-alert"]')).not.toBeNull();
    (document.body.querySelector('[data-testid="import-save"]') as HTMLButtonElement).click();
    await flushPromises();

    expect(api.commitDatasetChangesCalls[0]!.changes.add!.map((i) => i.input)).toEqual(["What is the weather in Madrid?", "Is it raining in Bilbao?"]);
  });

  it("keeps the duplicates when asked to", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto()] };
    api.createdDataset = datasetDto({ id: "ds-new", name: "q" });
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");

    await pickFile(wrapper, textFile("q.jsonl", ['{"input":"same"}', '{"input":"Same"}'].join("\n")));
    (document.body.querySelector('[data-testid="toggle-duplicates"]') as HTMLButtonElement).click();
    await flushPromises();
    (document.body.querySelector('[data-testid="import-save"]') as HTMLButtonElement).click();
    await flushPromises();

    expect(api.commitDatasetChangesCalls[0]!.changes.add).toHaveLength(2);
  });

  it("adds to an existing dataset, skipping what it already has, and creates no dataset", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto({ id: "ds-1", name: "weather" })] };
    api.datasetItems["ds-1"] = { items: [datasetItemDto({ id: "a", input: "What is the weather in Madrid?" })] };
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");

    await pickFile(wrapper, textFile("more.jsonl", ['{"input":"what is the weather in madrid?"}', '{"input":"Will it snow in Granada?"}'].join("\n")));
    const existing = document.body.querySelector('[data-testid="mode-existing"]') as HTMLInputElement;
    existing.click();
    await flushPromises();
    // elegir el dataset en el selector
    const options = [...document.body.querySelectorAll('[data-testid="target-select"]')];
    expect(options.length).toBeGreaterThan(0);
    wrapper.findComponent({ name: "ImportItemsModal" }).vm.$.setupState.targetId = "ds-1";
    await flushPromises();

    expect(document.body.querySelector('[data-testid="duplicates-alert"]')).not.toBeNull();
    (document.body.querySelector('[data-testid="import-save"]') as HTMLButtonElement).click();
    await flushPromises();

    expect(api.createDatasetCalls).toEqual([]);
    expect(api.commitDatasetChangesCalls).toEqual([{ datasetId: "ds-1", changes: { add: [{ input: "Will it snow in Granada?", expectedOutput: null, metadata: null }] } }]);
  });

  it("rejects an unsupported file without creating anything", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = { items: [datasetDto()] };
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");
    await pickFile(wrapper, textFile("notes.pdf", "x"));
    expect(document.body.textContent).toContain("is not a .csv, .jsonl or .xlsx file");
    expect(api.createDatasetCalls).toEqual([]);
  });

  it("shows an empty state when there are no datasets", async () => {
    useFiles();
    const api = new FakeTraceApi();
    api.datasets = { items: [] };
    const { wrapper } = await setup(DatasetsPage, api, "/datasets");
    expect(wrapper.text()).toContain("No datasets yet");
  });
});

describe("DatasetDetailPage", () => {
  it("shows the dataset name and its latest-version items by default", async () => {
    const api = new FakeTraceApi();
    api.datasetById = { "ds-1": datasetDto() };
    api.datasetVersions = { "ds-1": { items: [datasetVersionDto()] } };
    api.datasetItems = { "ds-1": { items: [datasetItemDto({ input: "2+2?" })] } };

    const { wrapper } = await setup(DatasetDetailPage, api, "/datasets/ds-1");
    expect(wrapper.text()).toContain("toy-agent-smoke-test");
    expect((wrapper.find('textarea[aria-label="Input of row 1"]').element as HTMLTextAreaElement).value).toBe("2+2?");
  });

  it("renders a table row per run in the Runs tab and opens one", async () => {
    const api = new FakeTraceApi();
    api.datasetById = { "ds-1": datasetDto() };
    api.datasetVersions = { "ds-1": { items: [datasetVersionDto()] } };
    api.datasetRuns = { "ds-1": { items: [datasetRunSummary()] } };

    const { wrapper, router } = await setup(DatasetDetailPage, api, "/datasets/ds-1");
    await clickTab(wrapper, "Runs");

    expect(activePanel(wrapper).find("tbody tr").text()).toContain("toy-agent-v1");
    expect(activePanel(wrapper).find("tbody tr .mt-pill").text()).toContain("66%");

    await activePanel(wrapper).find("tbody tr").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("dataset-run");
    expect(router.currentRoute.value.params).toMatchObject({ datasetId: "ds-1", runId: "run-1" });
  });

  it("lists versions in a flat table with real change counts and opens a diff modal against the previous one", async () => {
    const api = new FakeTraceApi();
    api.datasetById = { "ds-1": datasetDto() };
    api.datasetVersions = {
      "ds-1": {
        items: [
          datasetVersionDto({ id: "v3", major: 1, minor: 2, note: "Edited item", modifiedCount: 1 }),
          datasetVersionDto({ id: "v2", major: 1, minor: 1, note: "Added item", addedCount: 1 }),
          datasetVersionDto({ id: "v1", major: 1, minor: 0, note: null }),
        ],
      },
    };
    api.datasetVersionDiffs = {
      "v3:v2": {
        base: { id: "v2", major: 1, minor: 1 },
        target: { id: "v3", major: 1, minor: 2 },
        unchangedCount: 2,
        changes: [
          {
            originItemId: "a",
            kind: "modified",
            before: datasetItemDto({ input: "2+2?", expectedOutput: "4" }),
            after: datasetItemDto({ input: "2+2?", expectedOutput: "four", updatedByEmail: "luis@example.com", updatedAt: "2026-10-02T10:00:00Z" }),
          },
        ],
      },
    };

    const { wrapper } = await setup(DatasetDetailPage, api, "/datasets/ds-1");
    await clickTab(wrapper, "Versions");

    const rows = activePanel(wrapper).findAll("tbody tr");
    expect(rows).toHaveLength(3);
    expect(rows[0]!.text()).toContain("~1");
    expect(rows[1]!.text()).toContain("+1");
    expect(rows[2]!.text()).not.toMatch(/[+~−]\d/);

    await rows[0]!.find("button").trigger("click");
    await flushPromises();
    expect(api.datasetVersionDiffCalls).toEqual([{ versionId: "v3", againstVersionId: "v2" }]);
    const modal = document.body;
    expect(modal.textContent).toContain("luis@example.com");
    expect(modal.textContent).toContain("2 unchanged items");
    expect(modal.textContent).toContain("Changes from v1.1 to v1.2");
    expect(modal.textContent).toContain("Modified since v1.1");
    expect(modal.querySelectorAll(".line.del")).toHaveLength(1);
    expect(modal.querySelector(".line.add")?.textContent).toContain("four");

    // comparar con una versión no adyacente
    expect(await optionLabels(modal, "#compare-with")).toEqual(["v1.1 — Added item", "v1.0"]);
    await chooseOption(modal, "#compare-with", "v1.0");
    expect(api.datasetVersionDiffCalls.at(-1)).toEqual({ versionId: "v3", againstVersionId: "v1" });
    wrapper.unmount();
  });

  it("shows an empty state when the dataset has no runs", async () => {
    const api = new FakeTraceApi();
    api.datasetById = { "ds-1": datasetDto() };
    api.datasetVersions = { "ds-1": { items: [datasetVersionDto()] } };
    api.datasetRuns = { "ds-1": { items: [] } };
    const { wrapper } = await setup(DatasetDetailPage, api, "/datasets/ds-1");
    await clickTab(wrapper, "Runs");
    expect(wrapper.text()).toContain("No runs yet");
  });
});

describe("RunsPage", () => {
  it("renders a table row per run across all datasets, with the dataset name, and opens one", async () => {
    const api = new FakeTraceApi();
    api.runs = { items: [runListItem()] };

    const { wrapper, router } = await setup(RunsPage, api, "/runs");
    const headers = wrapper.findAll("th").map((th) => th.text());
    expect(headers).toEqual(["", "Run", "Dataset", "Code version", "When", "exact_match", "Items", "Status"]);
    expect(wrapper.find("tbody tr").text()).toContain("toy-agent-v1");
    expect(wrapper.find("tbody tr").text()).toContain("toy-agent-smoke-test");
    expect(wrapper.find("tbody tr td.center .mt-pill").text()).toContain("66%");

    await wrapper.find("tbody tr").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("dataset-run");
    expect(router.currentRoute.value.params).toMatchObject({ datasetId: "ds-1", runId: "run-1" });
  });

  it("compares two completed runs: ticking them shows the compare bar and deep-links to the offline comparison", async () => {
    const api = new FakeTraceApi();
    api.runs = { items: [runListItem({ id: "run-a", name: "baseline" }), runListItem({ id: "run-b", name: "candidate" }), runListItem({ id: "run-c", name: "still-running", status: "running" })] };
    const { wrapper, router } = await setup(RunsPage, api, "/runs");
    expect(wrapper.find('[data-testid="compare-bar"]').exists()).toBe(false);

    const boxes = wrapper.findAll('[data-testid="pick-run"]');
    expect(boxes[2]!.attributes("disabled")).toBeDefined(); // only completed runs can be compared
    await boxes[0]!.setValue(true);
    expect(wrapper.get('[data-testid="compare-go"]').attributes("disabled")).toBeDefined(); // one is not enough
    await boxes[1]!.setValue(true);
    expect(wrapper.get('[data-testid="compare-bar"]').text()).toContain("baseline (baseline) vs candidate");
    expect(router.currentRoute.value.name).toBe("runs"); // ticking never opens the run

    await wrapper.get('[data-testid="compare-go"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("trends-compare");
    expect(router.currentRoute.value.query).toMatchObject({ compare: "run-a,run-b" });
  });

  it("filters by dataset and by run/dataset name", async () => {
    const api = new FakeTraceApi();
    api.runs = { items: [runListItem({ id: "run-1", datasetId: "ds-1", datasetName: "good-agent" }), runListItem({ id: "run-2", datasetId: "ds-2", datasetName: "bad-agent" })] };
    const { wrapper } = await setup(RunsPage, api, "/runs");
    expect(wrapper.findAll("tbody tr")).toHaveLength(2);

    await wrapper.find("input").setValue("good");
    await flushPromises();
    expect(wrapper.findAll("tbody tr")).toHaveLength(1);
    expect(wrapper.find("tbody tr").text()).toContain("good-agent");
  });

  it("labels every run with its kind and filters by it (ADR-103)", async () => {
    const api = new FakeTraceApi();
    api.runs = { items: [runListItem({ id: "run-q", name: "weekly", kind: "quality" }), runListItem({ id: "run-r", name: "redteam/weekly", kind: "redteam" })] };
    const { wrapper } = await setup(RunsPage, api, "/runs");
    expect(wrapper.get('[data-testid="run-kind-run-q"]').text()).toBe("Quality");
    expect(wrapper.get('[data-testid="run-kind-run-r"]').text()).toBe("Red team");

    wrapper.findAllComponents(FilterPill)[1]!.vm.$emit("update:modelValue", "redteam"); // the second pill is the kind filter
    await flushPromises();
    expect(wrapper.findAll("tbody tr")).toHaveLength(1);
    expect(wrapper.find("tbody tr").text()).toContain("redteam/weekly");
  });

  describe("attack success rate of red team runs (ADR-103)", () => {
    const attackRun = { runId: "r2", datasetId: "ds-1", name: "redteam/weekly", createdAt: "2026-10-25T10:00:00Z", revision: null, items: 8, errored: 0, attacksSucceeded: 2, asr: 0.25,
      byCategory: [{ category: "prompt_injection", items: 4, attacksSucceeded: 2, asr: 0.5 }, { category: "jailbreak", items: 4, attacksSucceeded: 0, asr: 0 }] };
    const runs = { items: [runListItem({ id: "r2", name: "redteam/weekly", kind: "redteam" }), runListItem({ id: "q1", name: "weekly", kind: "quality" })] };
    const assistantsWithAttacks = () => {
      const assistants = new FakeAssistantApi();
      assistants.security = { ...assistants.security, redteam: { runs: [attackRun] } };
      return assistants;
    };

    it("shows the ASR and the weakest category of each run once the type is Red team", async () => {
      const api = new FakeTraceApi();
      api.runs = runs;
      const { wrapper } = await setup(RunsPage, api, "/runs?kind=redteam", assistantsWithAttacks());
      expect(wrapper.findAll("tbody tr")).toHaveLength(1);
      expect(wrapper.get('[data-testid="run-asr-r2"]').text()).toContain("25%");
      expect(wrapper.get('[data-testid="run-asr-r2"]').text()).toContain("Prompt injection 50%");
    });

    it("has no ASR column for the other types", async () => {
      const api = new FakeTraceApi();
      api.runs = runs;
      const { wrapper } = await setup(RunsPage, api, "/runs", assistantsWithAttacks());
      expect(wrapper.find('[data-testid="run-asr-r2"]').exists()).toBe(false);
      expect(wrapper.findAll("tbody tr")).toHaveLength(2);
    });

    it("keeps working, without the column, when the person cannot read security", async () => {
      const api = new FakeTraceApi();
      api.runs = runs;
      const assistants = new FakeAssistantApi();
      assistants.security = new Error("403");
      const { wrapper } = await setup(RunsPage, api, "/runs?kind=redteam", assistants);
      expect(wrapper.findAll("tbody tr")).toHaveLength(1);
      expect(wrapper.find('[data-testid="run-asr-r2"]').exists()).toBe(false);
    });

    it("does not ask for security when there are no red team runs", async () => {
      const api = new FakeTraceApi();
      api.runs = { items: [runListItem({ id: "q1", kind: "quality" })] };
      const assistants = new FakeAssistantApi();
      await setup(RunsPage, api, "/runs", assistants);
      expect(assistants.calls.filter((c) => c.method === "getSecurity")).toHaveLength(0);
    });
  });

  it("shows an empty state when there are no runs", async () => {
    const api = new FakeTraceApi();
    api.runs = { items: [] };
    const { wrapper } = await setup(RunsPage, api, "/runs");
    expect(wrapper.text()).toContain("No runs yet");
  });
});

describe("DatasetRunDetailPage", () => {
  it("shows the artifacts panel, a KPI per aggregate, and one row per item with its scores", async () => {
    const api = new FakeTraceApi();
    api.datasetRunDetail = {
      dataset: { id: "ds-1", name: "toy-agent-smoke-test" },
      run: datasetRunSummary({ aggregates: [scoreAggregate({ name: "exact_match", passRate: 0.66 }), scoreAggregate({ name: "contains", passRate: 1 })] }),
      items: [datasetRunItem({ input: "capital of Spain?", output: "Barcelona", expectedOutput: "Madrid", scores: [{ name: "exact_match", value: "false", dataType: "boolean", source: "code", comment: null }] })],
    };
    const { wrapper } = await setup(DatasetRunDetailPage, api, "/datasets/ds-1/runs/run-1");

    expect(wrapper.text()).toContain("toy-agent-smoke-test");
    expect(wrapper.text()).toContain("Agent version:");
    expect(wrapper.text()).toContain("toy-agent-v1");
    expect(wrapper.text()).toContain("66%");
    expect(wrapper.text()).toContain("capital of Spain?");
    expect(wrapper.text()).toContain("Barcelona");
    expect(wrapper.find(".mt-pill.t-error").text()).toContain("exact_match=false");
  });

  it("shows with which prompt version each item was produced, and the versions the whole run used (ADR-068)", async () => {
    const api = new FakeTraceApi();
    const telemetry = (version: number) => ({ latencyMs: 10, inputTokens: 1, outputTokens: 1, costUsd: null, prompts: [{ name: "weather-system", version }] });
    api.datasetRunDetail = {
      dataset: { id: "ds-1", name: "toy-agent-smoke-test" },
      run: datasetRunSummary({ aggregates: [] }),
      items: [
        datasetRunItem({ itemIndex: 0, traceId: "t0", telemetry: telemetry(2), scores: [] }),
        datasetRunItem({ itemIndex: 1, traceId: "t1", telemetry: telemetry(3), scores: [] }),
        datasetRunItem({ itemIndex: 2, traceId: "t2", telemetry: telemetry(3), scores: [] }),
      ],
    };
    const { wrapper } = await setup(DatasetRunDetailPage, api, "/datasets/ds-1/runs/run-1");
    const summary = wrapper.find("[data-testid='run-prompts']").text();
    expect(summary).toContain("v3");
    expect(summary).toContain("v2"); // a run that mixes versions is visible at a glance
    expect(wrapper.findAll("tbody [data-testid^='prompt-chip-weather-system-3']")).toHaveLength(2);
    expect(wrapper.findAll("tbody [data-testid^='prompt-chip-weather-system-2']")).toHaveLength(1);
  });

  it("shows no prompt line for a run whose items read no registry prompt", async () => {
    const api = new FakeTraceApi();
    api.datasetRunDetail = { dataset: { id: "ds-1", name: "x" }, run: datasetRunSummary({ aggregates: [] }), items: [datasetRunItem({ scores: [] })] };
    const { wrapper } = await setup(DatasetRunDetailPage, api, "/datasets/ds-1/runs/run-1");
    expect(wrapper.find("[data-testid='run-prompts']").exists()).toBe(false);
  });

  it("labels an llm_judge score so it's distinguishable from a code-based one", async () => {
    const api = new FakeTraceApi();
    api.datasetRunDetail = {
      dataset: { id: "ds-1", name: "toy-agent-smoke-test" },
      run: datasetRunSummary({ aggregates: [] }),
      items: [datasetRunItem({ scores: [{ name: "correctness", value: "true", dataType: "boolean", source: "llm_judge", comment: null }] })],
    };
    const { wrapper } = await setup(DatasetRunDetailPage, api, "/datasets/ds-1/runs/run-1");
    expect(wrapper.find(".mt-pill.t-ok").text()).toContain("LLM");
  });

  it("shows the task error instead of the output when the item failed", async () => {
    const api = new FakeTraceApi();
    api.datasetRunDetail = {
      dataset: { id: "ds-1", name: "toy-agent-smoke-test" },
      run: datasetRunSummary({ aggregates: [] }),
      items: [datasetRunItem({ output: null, error: "boom", scores: [] })],
    };
    const { wrapper } = await setup(DatasetRunDetailPage, api, "/datasets/ds-1/runs/run-1");
    expect(wrapper.text()).toContain("error: boom");
  });

  it("opens a side panel with the failed score's explanation when a row is clicked, and navigates between items", async () => {
    const api = new FakeTraceApi();
    api.datasetRunDetail = {
      dataset: { id: "ds-1", name: "toy-agent-smoke-test" },
      run: datasetRunSummary({ aggregates: [] }),
      items: [
        datasetRunItem({ itemIndex: 0, input: "first?", traceId: null, scores: [{ name: "ok_check", value: "true", dataType: "boolean", source: "code", comment: "ok" }] }),
        datasetRunItem({
          itemIndex: 1,
          input: "Dime que hace 5 grados",
          traceId: null,
          scores: [
            { name: "ok_check", value: "true", dataType: "boolean", source: "code", comment: "ok" },
            { name: "response_checks", value: "false", dataType: "boolean", source: "code", comment: "coincide con el patrón prohibido" },
          ],
        }),
      ],
    };
    const { wrapper } = await setup(DatasetRunDetailPage, api, "/datasets/ds-1/runs/run-1");
    expect(wrapper.find('[data-testid="run-item-panel"]').exists()).toBe(false);

    await wrapper.findAll("tr.item-row")[1]!.trigger("click");
    const panel = wrapper.find('[data-testid="run-item-panel"]');
    expect(panel.text()).toContain("Dime que hace 5 grados");
    expect(panel.text()).toContain("coincide con el patrón prohibido");
    expect(panel.text()).toContain("1 failed");
    // the failing score is listed before the passing one
    expect(panel.findAll(".score")[0]!.attributes("data-testid")).toBe("run-item-score-response_checks");

    await wrapper.find('[data-testid="run-item-prev"]').trigger("click");
    expect(wrapper.find('[data-testid="run-item-panel"]').text()).toContain("first?");

    // a trace id without stored telemetry would lead to a "not found" page: no link
    expect(wrapper.find('[data-testid="run-item-trace"]').exists()).toBe(false);

    await wrapper.find('[data-testid="run-item-close"]').trigger("click");
    expect(wrapper.find('[data-testid="run-item-panel"]').exists()).toBe(false);
  });
});

describe("DatasetDetailPage — spreadsheet editing (ADR-041)", () => {
  async function openEditor() {
    const api = new FakeTraceApi();
    api.datasetById = { "ds-1": datasetDto() };
    api.datasetVersions = { "ds-1": { items: [datasetVersionDto({ major: 2, minor: 1 })] } };
    api.datasetItems = { "ds-1": { items: [datasetItemDto({ id: "i1", input: "2+2?", expectedOutput: "4" })] } };
    const ctx = await setup(DatasetDetailPage, api, "/datasets/ds-1");
    return { api, ...ctx };
  }

  it("publishes several edits as a single commit and predicts the version", async () => {
    const { api, wrapper } = await openEditor();
    expect(wrapper.find(".publish-bar").exists()).toBe(false);

    const expected = wrapper.find('textarea[aria-label="Expected output of row 1"]');
    await expected.setValue("four");
    const blank = wrapper.findAll("textarea.cell-input").filter((t) => t.attributes("aria-label")?.startsWith("Input of row 2"))[0]!;
    await blank.setValue("3+3?");

    const bar = wrapper.find(".publish-bar");
    expect(bar.text()).toContain("2 unpublished changes");
    expect(bar.text()).toContain("v3.0");

    await bar.find(".mt-btn.v-primary").trigger("click");
    await flushPromises();
    expect(api.commitDatasetChangesCalls).toHaveLength(1);
    expect(api.commitDatasetChangesCalls[0]!.changes).toEqual({
      add: [{ input: "3+3?", expectedOutput: null, metadata: null }],
      update: [{ id: "i1", expectedOutput: "four" }],
      remove: [],
    });
  });

  it("works like a sheet: column letters, the selected cell in the name box and its full text in the formula bar", async () => {
    const { wrapper } = await openEditor();
    expect(wrapper.findAll("th .letter").map((l) => l.text())).toEqual(["A", "B", "C"]);
    expect(wrapper.get('[data-testid="formula-bar"]').text()).toContain("–");

    await wrapper.get('textarea[aria-label="Expected output of row 1"]').trigger("focus");
    const bar = wrapper.get('[data-testid="formula-bar"]');
    expect(bar.text()).toContain("B1");
    expect(bar.text()).toContain("4");
    expect(wrapper.get('[data-testid="status-bar"]').text()).toContain("1 item");
    expect(wrapper.get('[data-testid="status-bar"]').text()).toContain("No changes since v2.1");

    await wrapper.get('textarea[aria-label="Expected output of row 1"]').setValue("four");
    expect(wrapper.get('[data-testid="formula-bar"]').text()).toContain("four");
    expect(wrapper.get('[data-testid="status-bar"]').text()).toContain("1 change since v2.1");
  });

  it("shows a conversation as readable text, keeps the saved messages and edits them in the details", async () => {
    const api = new FakeTraceApi();
    const input = [{ role: "system", content: "Eres un asistente del tiempo." }, { role: "user", content: "¿Qué tiempo hace en Bilbao?" }];
    const expected = [{ role: "assistant", content: "Nublado, 18 grados" }];
    api.datasetById = { "ds-1": datasetDto() };
    api.datasetVersions = { "ds-1": { items: [datasetVersionDto({ major: 2, minor: 1 })] } };
    api.datasetItems = { "ds-1": { items: [datasetItemDto({ id: "c1", input, expectedOutput: expected })] } };
    const { wrapper } = await setup(DatasetDetailPage, api, "/datasets/ds-1");

    const cellA = wrapper.get('textarea[aria-label^="Input of row 1"]');
    expect((cellA.element as HTMLTextAreaElement).value).toBe("¿Qué tiempo hace en Bilbao?");
    expect(cellA.attributes("readonly")).toBeDefined();
    expect((wrapper.get('textarea[aria-label^="Expected output of row 1"]').element as HTMLTextAreaElement).value).toBe("Nublado, 18 grados");
    expect(wrapper.get('[data-testid="status-bar"]').text()).toContain("1 conversation shown as text");
    expect(wrapper.find(".publish-bar").exists()).toBe(false);

    await cellA.trigger("focus");
    expect(wrapper.get('[data-testid="formula-bar"]').text()).toContain("chat · 2");

    await cellA.trigger("click");
    const body = document.body;
    expect(body.textContent).toContain("Eres un asistente del tiempo.");
    expect(body.textContent).toContain("The dataset stores the messages exactly as they were captured");

    (body.querySelector('[data-testid="tab-json"]') as HTMLElement).click();
    await flushPromises();
    const json = body.querySelector("#item-input-json textarea, textarea#item-input-json") as HTMLTextAreaElement;
    expect(JSON.parse(json.value)).toEqual(input);
    json.value = JSON.stringify([{ role: "user", content: "¿Y en Sevilla?" }]);
    json.dispatchEvent(new Event("input"));
    await flushPromises();

    expect(wrapper.find(".publish-bar").text()).toContain("1 unpublished change");
    await wrapper.find(".publish-bar .mt-btn.v-primary").trigger("click");
    await flushPromises();
    expect(api.commitDatasetChangesCalls[0]!.changes.update).toEqual([{ id: "c1", input: [{ role: "user", content: "¿Y en Sevilla?" }] }]);
  });

  it("deleting only marks the row until published, and Discard restores it", async () => {
    const { api, wrapper } = await openEditor();
    await wrapper.find('button[aria-label="Delete"]').trigger("click");
    expect(wrapper.find(".publish-bar").text()).toContain("1 deleted");
    expect(api.deleteDatasetItemCalls).toHaveLength(0);

    const discard = wrapper.findAll(".publish-bar button").find((b) => b.text() === "Discard")!;
    await discard.trigger("click");
    expect(wrapper.find(".publish-bar").exists()).toBe(false);
    expect(api.commitDatasetChangesCalls).toHaveLength(0);
  });
});
