/**
 * Rutas de carpetas de datasets, renombrar/mover (PATCH) y duplicar, con un repositorio en memoria: se comprueba quién puede qué y
 * cómo responde la API (409 por nombre repetido, 404 por carpeta ajena), no el SQL (eso lo cubre tests/integration/dataset-folders).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetNameTakenError } from "@/domain/errors";
import type { Dataset, DatasetFolder } from "@/domain/identity";

const state = {
  user: { id: "u1" } as { id: string } | null,
  canWrite: true,
  canRead: true,
  datasets: [] as Dataset[],
  folders: [] as DatasetFolder[],
  items: [] as Array<{ input: unknown; expectedOutput: unknown; metadata: Record<string, unknown> | null }>,
  commits: [] as Array<{ datasetId: string; add: unknown[] }>,
};
let nextId = 1;

const repo = {
  getDataset: async (id: string) => state.datasets.find((d) => d.id === id) ?? null,
  listDatasets: async (experimentId: string) => state.datasets.filter((d) => d.experimentId === experimentId),
  setDatasetName: async (id: string, name: string) => void (state.datasets.find((d) => d.id === id)!.name = name),
  setDatasetFolder: async (id: string, folderId: string | null) => void (state.datasets.find((d) => d.id === id)!.folderId = folderId),
  setDatasetCategory: async (id: string, category: Dataset["category"]) => void (state.datasets.find((d) => d.id === id)!.category = category),
  getDatasetFolder: async (id: string) => state.folders.find((f) => f.id === id) ?? null,
  listDatasetFolders: async (experimentId: string) => state.folders.filter((f) => f.experimentId === experimentId),
  createDatasetFolder: async (experimentId: string, name: string) => {
    if (state.folders.some((f) => f.experimentId === experimentId && f.name === name)) throw new DatasetNameTakenError("folder", name);
    const folder = { id: `fo-${nextId++}`, experimentId, name, createdAt: "t" };
    state.folders.push(folder);
    return folder;
  },
  renameDatasetFolder: async (id: string, name: string) => void (state.folders.find((f) => f.id === id)!.name = name),
  deleteDatasetFolder: async (id: string) => {
    state.folders = state.folders.filter((f) => f.id !== id);
    for (const d of state.datasets) if (d.folderId === id) d.folderId = null;
  },
  createDataset: async (experimentId: string, _by: string, name: string, category: Dataset["category"] = null) => {
    const dataset: Dataset = { id: `ds-${nextId++}`, experimentId, name, category, folderId: null, createdAt: "t" };
    state.datasets.push(dataset);
    return dataset;
  },
  getLatestDatasetVersion: async (datasetId: string) => ({ id: `ver-${datasetId}`, datasetId, major: datasetId === "ds-src" ? 3 : 1, minor: 0, createdAt: "t" }),
  listDatasetItems: async () => state.items,
  commitDatasetChanges: async (datasetId: string, _by: string, changes: { add: unknown[] }) => {
    state.commits.push({ datasetId, add: changes.add });
    return { id: "ver-new", datasetId, major: 2, minor: 0, createdAt: "t2" };
  },
};

vi.mock("@/adapters/inbound/http/auth-context", () => ({
  requireUser: async () => state.user ?? new Response(JSON.stringify({ status: 401 }), { status: 401 }),
}));
vi.mock("@/dependency-container", () => ({
  getIdentity: () => ({
    identityRepository: repo,
    authorizationService: { can: async () => state.canWrite, canReadExperiment: async () => state.canRead },
  }),
}));

const folders = await import("@/app/api/v1/experiments/[experimentId]/dataset-folders/route");
const folder = await import("@/app/api/v1/experiments/[experimentId]/dataset-folders/[folderId]/route");
const dataset = await import("@/app/api/v1/experiments/[experimentId]/datasets/[datasetId]/route");
const duplicate = await import("@/app/api/v1/experiments/[experimentId]/datasets/[datasetId]/duplicate/route");

const exp = { params: Promise.resolve({ experimentId: "exp1" }) };
const folderCtx = (folderId: string) => ({ params: Promise.resolve({ experimentId: "exp1", folderId }) });
const dsCtx = (datasetId: string) => ({ params: Promise.resolve({ experimentId: "exp1", datasetId }) });
const send = (method: string, body?: unknown) => new Request("http://x/", { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "content-type": "application/json" } });
const ds = (id: string, name: string, overrides: Partial<Dataset> = {}): Dataset => ({ id, experimentId: "exp1", name, category: null, folderId: null, createdAt: "t", ...overrides });

beforeEach(() => {
  state.user = { id: "u1" };
  state.canWrite = true;
  state.canRead = true;
  state.datasets = [ds("ds-src", "weather", { category: "security", folderId: "00000000-0000-4000-8000-00000000000a" }), ds("ds-other", "other")];
  state.folders = [{ id: "00000000-0000-4000-8000-00000000000a", experimentId: "exp1", name: "Weather", createdAt: "t" }, { id: "00000000-0000-4000-8000-00000000000b", experimentId: "exp2", name: "Foreign", createdAt: "t" }];
  state.items = [{ input: "q1", expectedOutput: "a1", metadata: null }, { input: "q2", expectedOutput: null, metadata: { k: 1 } }];
  state.commits = [];
});

describe("dataset folders", () => {
  it("lists the folders of the experiment with how many datasets each has", async () => {
    const res = await folders.GET(send("GET"), exp);
    expect(await res.json()).toEqual({ items: [{ id: "00000000-0000-4000-8000-00000000000a", name: "Weather", createdAt: "t", datasetCount: 1 }] });
  });

  it("creates a folder, and answers 409 when the name is taken", async () => {
    const created = await folders.POST(send("POST", { name: "Security" }), exp);
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ name: "Security", datasetCount: 0 });
    expect((await folders.POST(send("POST", { name: "Security" }), exp)).status).toBe(409);
    expect((await folders.POST(send("POST", { name: "  " }), exp)).status).toBe(400);
  });

  it("needs dataset:write to change folders, and a session to read them", async () => {
    state.canWrite = false;
    expect((await folders.POST(send("POST", { name: "x" }), exp)).status).toBe(403);
    expect((await folder.PATCH(send("PATCH", { name: "x" }), folderCtx("00000000-0000-4000-8000-00000000000a"))).status).toBe(403);
    expect((await folder.DELETE(send("DELETE"), folderCtx("00000000-0000-4000-8000-00000000000a"))).status).toBe(403);
    state.canRead = false;
    expect((await folders.GET(send("GET"), exp)).status).toBe(403);
    state.user = null;
    expect((await folders.GET(send("GET"), exp)).status).toBe(401);
  });

  it("renames a folder and deletes it, leaving its datasets without a folder", async () => {
    expect((await folder.PATCH(send("PATCH", { name: "Forecasts" }), folderCtx("00000000-0000-4000-8000-00000000000a"))).status).toBe(200);
    expect(state.folders.find((f) => f.id === "00000000-0000-4000-8000-00000000000a")?.name).toBe("Forecasts");
    expect((await folder.DELETE(send("DELETE"), folderCtx("00000000-0000-4000-8000-00000000000a"))).status).toBe(204);
    expect(state.datasets.find((d) => d.id === "ds-src")?.folderId).toBeNull();
  });

  it("does not touch a folder of another experiment", async () => {
    expect((await folder.PATCH(send("PATCH", { name: "x" }), folderCtx("00000000-0000-4000-8000-00000000000b"))).status).toBe(404);
    expect((await folder.DELETE(send("DELETE"), folderCtx("00000000-0000-4000-8000-00000000000b"))).status).toBe(404);
  });
});

describe("PATCH a dataset", () => {
  it("renames it, and moves it into and out of a folder", async () => {
    const renamed = await dataset.PATCH(send("PATCH", { name: "weather v2" }), dsCtx("ds-src"));
    expect(await renamed.json()).toMatchObject({ id: "ds-src", name: "weather v2", folderId: "00000000-0000-4000-8000-00000000000a" });
    await dataset.PATCH(send("PATCH", { folderId: null }), dsCtx("ds-src"));
    expect(state.datasets[0]!.folderId).toBeNull();
    await dataset.PATCH(send("PATCH", { folderId: "00000000-0000-4000-8000-00000000000a" }), dsCtx("ds-src"));
    expect(state.datasets[0]!.folderId).toBe("00000000-0000-4000-8000-00000000000a");
  });

  it("answers 409 when another dataset already has the name (ignoring case)", async () => {
    expect((await dataset.PATCH(send("PATCH", { name: "OTHER" }), dsCtx("ds-src"))).status).toBe(409);
    expect(state.datasets[0]!.name).toBe("weather");
    // quedarse con el mismo nombre no es un conflicto
    expect((await dataset.PATCH(send("PATCH", { name: "weather" }), dsCtx("ds-src"))).status).toBe(200);
  });

  it("answers 404 for a folder of another experiment and keeps the category as it was", async () => {
    expect((await dataset.PATCH(send("PATCH", { folderId: "00000000-0000-4000-8000-00000000000b" }), dsCtx("ds-src"))).status).toBe(404);
    expect(state.datasets[0]!.category).toBe("security");
    expect((await dataset.PATCH(send("PATCH", { category: null }), dsCtx("ds-src"))).status).toBe(200);
    expect(state.datasets[0]!.category).toBeNull();
  });

  it("rejects an empty body and needs dataset:write", async () => {
    expect((await dataset.PATCH(send("PATCH", {}), dsCtx("ds-src"))).status).toBe(400);
    state.canWrite = false;
    expect((await dataset.PATCH(send("PATCH", { name: "x" }), dsCtx("ds-src"))).status).toBe(403);
  });
});

describe("duplicate a dataset", () => {
  it("copies the items of the latest version into «<name> (copy)», in the same folder and category", async () => {
    const res = await duplicate.POST(send("POST"), dsCtx("ds-src"));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ name: "weather (copy)", category: "security", folderId: "00000000-0000-4000-8000-00000000000a", itemCount: 2, latestVersionMajor: 2 });
    expect(state.commits).toHaveLength(1);
    expect(state.commits[0]!.add).toEqual(state.items);
    expect(state.commits[0]!.datasetId).not.toBe("ds-src");
  });

  it("numbers the copy when the name is taken, and skips the commit when there is nothing to copy", async () => {
    state.items = [];
    await duplicate.POST(send("POST"), dsCtx("ds-src"));
    const second = await duplicate.POST(send("POST"), dsCtx("ds-src"));
    expect((await second.json()).name).toBe("weather (copy 2)");
    expect(state.commits).toEqual([]);
  });

  it("answers 404 for a dataset of another experiment and needs dataset:write", async () => {
    state.datasets.push(ds("ds-foreign", "foreign", { experimentId: "exp2" }));
    expect((await duplicate.POST(send("POST"), dsCtx("ds-foreign"))).status).toBe(404);
    state.canWrite = false;
    expect((await duplicate.POST(send("POST"), dsCtx("ds-src"))).status).toBe(403);
  });
});
