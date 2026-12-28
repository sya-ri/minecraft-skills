import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshTestCatalog } from "./freshTestCatalog.js";

const state = vi.hoisted(() => ({
  missing: new Set<string>(),
  corrupt: new Set<string>(),
  assetsUnavailable: false,
  assetPaths: [] as string[],
  reads: new Map<string, number>(),
  manifestReads: 0,
  fetch: vi.fn(),
}));

vi.mock("@minecraft-skills/data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@minecraft-skills/data")>();
  return {
    ...actual,
    hasDataFile: (path: string) => !state.missing.has(path) && actual.hasDataFile(path),
    readDataJson: (path: string) => {
      state.reads.set(path, (state.reads.get(path) ?? 0) + 1);
      if (state.corrupt.has(path)) throw new Error("Corrupt indexed data");
      return actual.readDataJson(path);
    },
    getDataManifest: () => {
      state.manifestReads += 1;
      return actual.getDataManifest();
    },
    readMinecraftAssetsIndex: () => {
      if (state.assetsUnavailable) throw new Error("Private cache path must not leak");
      return { paths: state.assetPaths };
    },
    fetchData: state.fetch,
  };
});

const schemaPath = "java/datapack-schema-surfaces/26.2.json";
const paperPath = "java/paper-api-surfaces/26.2.json";

let catalog: typeof import("./index.js");

beforeEach(async () => {
  state.missing.clear();
  state.corrupt.clear();
  state.assetsUnavailable = false;
  state.assetPaths.length = 0;
  state.reads.clear();
  state.manifestReads = 0;
  state.fetch.mockClear();
  catalog = await freshTestCatalog();
});

it("reads each scenario dependency once and refreshes the manifest between support requests", () => {
  const result = catalog.searchAuthoringScenarios({ query: "inventory GUI shift-click drag" });
  expect(result.results[0]?.scenario.id).toBe("paper-inventory-gui-interaction-review");
  expect(state.reads.get("authoring-recipes.json")).toBe(1);
  catalog.listVersionSupport();
  catalog.listVersionSupport();
  expect(state.manifestReads).toBe(2);
});

describe("offline pack validation", () => {
  it("resolves fixed releases once per catalog and refreshes aliases and misses", () => {
    const files = Array.from({ length: 40 }, (_, i) => ({
      path: `data/demo/tags/function/entry${i}.json`,
      content: { values: [] },
    }));
    const result = catalog.validateDatapackProject({
      version: "1.21",
      files: [
        { path: "pack.mcmeta", content: { pack: { pack_format: 48, description: "test" } } },
        ...files,
      ],
    });
    expect(result.valid).toBe(true);
    expect(state.reads.get("java/versions.json")).toBe(1);
    catalog.resolveVersion("java", "latest");
    expect(() => catalog.resolveVersion("java", "not-a-version")).toThrow(
      "Unsupported java version",
    );
    expect(state.reads.get("java/versions.json")).toBe(3);
  });

  it("keeps local tag references checkable and reports absent observed schemas", () => {
    state.missing.add("java/datapack-schema-surfaces/1.21.json");
    const result = catalog.validateDatapackProject({
      version: "1.21",
      files: [
        { path: "pack.mcmeta", content: { pack: { pack_format: 48, description: "offline" } } },
        { path: "data/demo/tags/function/load.json", content: { values: ["demo:missing"] } },
        { path: "data/demo/recipe/test.json", content: {} },
      ],
    });
    expect(result).toMatchObject({ valid: false, validationComplete: false, missingReferences: 1 });
    expect(result.validationIncompleteReasons).toContain("file-schema-unavailable");
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["datapack", "datapack-schema-surfaces", "data/demo/recipe/test.json"],
    ["resourcepack", "resourcepack-models", "assets/demo/models/item/test.json"],
  ] as const)("checks %s syntax without its optional data", (domain, dir, path) => {
    state.missing.add(`java/${dir}/1.21.json`);
    const options = { domain, path, version: "1.21" };
    const partial = catalog.validatePackFileContent({ ...options, content: "{}" });
    expect(partial).toMatchObject({ valid: true, validated: false, schemaAvailable: false });
    expect(partial.notes.join(" ")).toContain("data fetch");
    expect(catalog.validatePackFileContent({ ...options, content: "{" })).toMatchObject({
      valid: false,
      validated: false,
      issues: [{ keyword: "parse" }],
    });
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["1.21.11", "assets/demo/models/item/widget.json"],
    ["26.2", "assets/demo/items/widget.json"],
  ])("requires the missing %s summary before comparing %s", (version, path) => {
    state.missing.add(`java/resourcepack-models/${version}.json`);
    expect(() =>
      catalog.getPackMigrationPlan({
        domain: "resourcepack",
        from: "1.21.11",
        to: "26.2",
        paths: ["pack.mcmeta", path],
        limit: 1,
      }),
    ).toThrow(`minecraft-skills data fetch resourcepack-model-summary --version ${version}`);
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it("compares item definitions only where the version supports them", () => {
    state.missing.add("java/resourcepack-models/1.21.json");
    const plan = catalog.getPackMigrationPlan({
      domain: "resourcepack",
      from: "1.21",
      to: "1.21.11",
      paths: ["assets/demo/items/widget.json"],
      limit: 1,
    });
    const [changes] = plan.schemaChanges;
    expect(changes).toMatchObject({ kind: "item-definition", removedTotal: 0, truncated: true });
    expect(changes?.addedTotal).toBeGreaterThan(1);
    expect(changes?.added).toHaveLength(1);
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it("does not treat corrupt local data as absent", () => {
    state.corrupt.add(schemaPath);
    expect(() =>
      catalog.getPackFileSchema({
        domain: "datapack",
        version: "26.2",
        path: "data/demo/recipe/bad.json",
      }),
    ).toThrow("Corrupt indexed data");
  });
});

describe("cross-search availability", () => {
  it("matches normalized Unicode terms while preserving the query and indexed path", () => {
    const path = "assets/example/textures/café/案内.png";
    state.assetPaths.push(path, "assets/example/textures/cafe/案内.png");
    const query = "CAFE\u0301\u3000案内.png";
    const result = catalog.searchAll({ version: "26.2", query, domain: "resourcepack" });
    expect(result.query).toBe(query);
    expect(result.results.filter((item) => item.surface === "minecraft-assets-cache")).toEqual([
      expect.objectContaining({ title: path, matches: [path] }),
    ]);
  });

  it.each([
    ["item-definition", "assets/minecraft/items/diamond_sword.json"],
    ["model", "assets/minecraft/models/item/diamond_sword.json"],
    ["texture", "assets/minecraft/textures/item/diamond_sword.png"],
  ] as const)("applies the requested %s kind to every index", (kind, path) => {
    state.assetPaths.push(
      "assets/minecraft/items/diamond_sword.json",
      "assets/minecraft/models/item/diamond_sword.json",
      "assets/minecraft/textures/item/diamond_sword.png",
      "assets/minecraft/textures/item/diamond_sword.png.mcmeta",
      "assets/minecraft/textures/item/iron_sword.png",
    );
    const { sections } = catalog.findResourcepackAssets({
      query: "diamond_sword",
      version: "26.2",
      kind,
    });
    expect(sections).toMatchObject([
      { source: "vanilla-paths", paths: [path] },
      { source: "resourcepack-models", paths: kind === "texture" ? [] : [path] },
      { source: "minecraft-assets-cache", paths: [path] },
    ]);
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it("preserves bundled command matches when the downloadable schema is absent", () => {
    state.missing.add(schemaPath);
    const result = catalog.searchAll({ query: "give", version: "26.2", domain: "datapack" });
    expect(result.results.some((entry) => entry.surface === "commands")).toBe(true);
    expect(result.searchComplete).toBe(false);
    expect(result.unavailableSurfaces).toEqual([
      {
        surface: "datapack-schema",
        reason: "not-available",
        fetch: { kind: "datapack-schema-surface", version: "26.2" },
      },
    ]);
    expect(result.gaps.join(" ")).toContain("data fetch datapack-schema-surface --version 26.2");
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it("preserves Paper guidance without an API cache and resolves aliases exactly", () => {
    const latestPaper = catalog.getPaperPluginData().latest.minecraftVersion;
    state.missing.add(`java/paper-api-surfaces/${latestPaper}.json`);
    const result = catalog.searchAll({
      query: "paper event",
      version: "latest",
      domain: "paper-plugin",
    });
    expect(result.version).toBe(latestPaper);
    expect(result.results.some((entry) => entry.surface === "catalog")).toBe(true);
    expect(result.unavailableSurfaces).toEqual([
      {
        surface: "paper-api",
        reason: "not-available",
        fetch: { kind: "paper-api-surface", version: latestPaper },
      },
    ]);
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it("returns explicit partial results for the original broad client query", () => {
    state.missing.add(schemaPath);
    state.missing.add(paperPath);
    const result = catalog.searchAll({
      query: "Minecraft client ServerList swap replace save hidden servers",
      version: "26.2",
      limit: 3,
    });
    expect(result.searchComplete).toBe(false);
    expect(result.unavailableSurfaces.map((entry) => entry.surface)).toEqual([
      "datapack-schema",
      "paper-api",
    ]);
    expect(result.results.length).toBeLessThanOrEqual(3);
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it("does not report unavailable sources outside the selected domain", () => {
    state.missing.add(schemaPath);
    state.missing.add(paperPath);
    const result = catalog.searchAll({
      query: "apple",
      version: "26.2",
      domain: "resourcepack",
      limit: 1,
    });
    expect(result.searchComplete).toBe(true);
    expect(result.unavailableSurfaces).toEqual([]);
    expect(result.truncated).toBe(true);
  });

  it("reports unsupported exact Paper versions without substituting latest API facts", () => {
    const result = catalog.searchAll({
      query: "PlayerJoinEvent",
      version: "26.1",
      domain: "paper-plugin",
    });
    expect(result.version).toBe("26.1");
    expect(result.unavailableSurfaces).toEqual([
      { surface: "paper-api", reason: "unsupported-version" },
    ]);
    expect(result.results.some((entry) => entry.surface.startsWith("paper-api-"))).toBe(false);
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it("keeps optional community-cache failures explicit without leaking local paths", () => {
    state.assetsUnavailable = true;
    const result = catalog.searchAll({ query: "apple", version: "26.2", domain: "resourcepack" });
    expect(result.searchComplete).toBe(false);
    expect(result.unavailableSurfaces).toEqual([
      { surface: "minecraft-assets-cache", reason: "not-searchable" },
    ]);
    expect(JSON.stringify(result)).not.toContain("Private cache path");
    expect(result.gaps.join(" ")).toContain("fetch_resourcepack_assets");
    expect(result.gaps.join(" ")).toContain("resourcepack assets fetch 26.2 --index-only");
    expect(result.results.length).toBeGreaterThan(0);
  });

  it.each([
    [schemaPath, "datapack"],
    [paperPath, "paper-plugin"],
  ] as const)("does not disguise corrupt indexed data as missing: %s", (path, domain) => {
    state.corrupt.add(path);
    expect(() => catalog.searchAll({ query: "Minecraft", version: "26.2", domain })).toThrow(
      "Corrupt indexed data",
    );
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it("keeps invalid inputs as errors", () => {
    expect(() => catalog.searchAll({ query: " " })).toThrow();
    expect(() => catalog.searchAll({ query: "Minecraft", version: "../26.2" })).toThrow();
    expect(() => catalog.searchAll({ query: "Minecraft", limit: -1 })).toThrow();
  });
});
