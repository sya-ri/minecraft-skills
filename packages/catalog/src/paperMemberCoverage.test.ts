import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshTestCatalog } from "./freshTestCatalog.js";

const state = vi.hoisted(() => ({ hierarchy: false }));

vi.mock("@minecraft-skills/data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@minecraft-skills/data")>();
  return {
    ...actual,
    readDataJson: (path: string) => {
      const data = actual.readDataJson(path);
      if (path !== "java/paper-api-surfaces/26.2.json" || state.hierarchy) return data;
      const surface = structuredClone(data) as { inheritanceCoverage?: string };
      delete surface.inheritanceCoverage;
      return surface;
    },
  };
});

let catalog: typeof import("./index.js");

beforeEach(async () => {
  catalog = await freshTestCatalog();
});

describe("Paper member coverage", () => {
  it("keeps declared-only fallback independent of the bundled version's coverage", () => {
    state.hierarchy = false;
    const result = catalog.searchPaperMembers({
      version: "26.2",
      type: "org.bukkit.entity.Player",
      contains: "teleportAsync",
    });
    expect(result.inheritanceCoverage).toBe("declared-members-only");
    expect(result.searchedTypes).toEqual(["org.bukkit.entity.Player"]);
    expect(
      result.members.some((entry) => entry.qualifiedTypeName === "org.bukkit.entity.Entity"),
    ).toBe(false);
  });

  it("searches inherited members when the surface includes hierarchy coverage", () => {
    state.hierarchy = true;
    const result = catalog.searchPaperMembers({
      version: "26.2",
      type: "org.bukkit.entity.Player",
      contains: "teleportAsync",
    });
    expect(result.inheritanceCoverage).toBe("javadocs-overview-tree");
    expect(result.searchedTypes).toContain("org.bukkit.entity.Entity");
    expect(result.members).toContainEqual(
      expect.objectContaining({
        qualifiedTypeName: "org.bukkit.entity.Entity",
        name: "teleportAsync",
      }),
    );
  });
});
