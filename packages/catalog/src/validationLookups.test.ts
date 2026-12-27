import { describe, expect, it } from "vitest";
import {
  type LookupSuggestionOptions,
  suggestMinecraftLookups,
  type ValidationTarget,
  validationTargets,
} from "./index.js";

const version = "1.21.11";
const expected = {
  datapack: ["datapack validate-project 1.21.11 <directory>", "validate_datapack_project"],
  resourcepack: [
    "resourcepack validate-project 1.21.11 <directory>",
    "validate_resourcepack_project",
  ],
  translations: [
    "resourcepack validate-translations 1.21.11 <files...> --pack-root <root> --reference-locale <source> --required-locale <target>",
    "validate_resourcepack_translations",
  ],
  png: ["resourcepack validate-png <file>", "validate_resourcepack_png"],
  "png-alpha": ["resourcepack inspect-png-alpha <file>", "inspect_resourcepack_png_alpha_bounds"],
  "paper-jar": ["plugin paper validate-jar <file.jar>", "validate_paper_plugin_jar"],
  "velocity-jar": ["plugin velocity validate-jar <file.jar>", "validate_velocity_plugin_jar"],
  "fabric-jar": ["fabric validate-mod <file.jar>", "validate_fabric_mod"],
  mixin: ["minecraft validate-mixin-config <config.json>", "validate_mixin_config"],
  "server-properties": [
    "server validate-properties server.properties --version 1.21.11",
    "validate_server_properties",
  ],
  "access-list": [
    "minecraft validate-access-list <file> [--kind whitelist|ops|banned-players|banned-ips]",
    "validate_server_access_list",
  ],
} satisfies Record<ValidationTarget, [string, string]>;

describe("structured validator selection", () => {
  it.each(validationTargets)("returns only the CLI and MCP pair for %s", (validationTarget) => {
    const [tool, mcp] = expected[validationTarget];
    const result = suggestMinecraftLookups({ validationTarget, version });
    expect(result).toMatchObject({
      schemaVersion: 2,
      validationTarget,
      edition: "java",
      version,
      suggestedTools: [{ tool, reason: expect.stringMatching(/\S/) }],
      suggestedMcpTools: [mcp],
    });
    expect(result).not.toHaveProperty("task");
    expect(result).not.toHaveProperty("catalog");
    expect(result).not.toHaveProperty("scenarios");
  });

  it("uses the selected version in the command and enforces the supplied domain", () => {
    const options = { validationTarget: "datapack", version: "1.21" } as const;
    const result = suggestMinecraftLookups({ ...options, domain: "datapack" });
    expect(result.domain).toBe("datapack");
    expect(result.suggestedTools[0]?.tool).toBe("datapack validate-project 1.21 <directory>");
    expect(() => suggestMinecraftLookups({ ...options, domain: "resourcepack" })).toThrow(/domain/);
  });

  it.each([
    { domain: "minecraft" },
    { domain: "" },
    { domain: null },
    { edition: "bedrock" },
    { edition: null },
    { version: null },
    { version: "" },
    { version: 26.2 },
  ])("rejects invalid optional selectors from JavaScript callers (%j)", (selectors) => {
    const options = { validationTarget: "access-list", ...selectors };
    expect(() => suggestMinecraftLookups(options as LookupSuggestionOptions)).toThrow();
  });

  it.each([
    {},
    { task: "check a Paper plugin JAR" },
    { task: "plugin.yml" },
    { task: "plugin.ymlの説明をして", validationTarget: "paper-jar" },
    { query: "migrate a resource pack", validationTarget: "resourcepack" },
    { validationTarget: "datapack", limit: 1 },
    { validationTarget: "png", compact: true },
  ])("rejects missing targets and obsolete arguments from JavaScript callers (%j)", (input) => {
    const invalid = Object.keys(input).find((key) => key !== "validationTarget");
    expect(() => suggestMinecraftLookups(input as LookupSuggestionOptions)).toThrow(
      invalid ?? "validationTarget",
    );
  });

  it.each([
    "",
    "jar",
    "pack.mcmeta",
    "validate_paper_plugin_jar",
    "constructor",
    "__proto__",
    null,
    5,
  ])("rejects %j as a target", (input) => {
    expect(() =>
      suggestMinecraftLookups({ validationTarget: input } as LookupSuggestionOptions),
    ).toThrow(/validationTarget/);
  });
});
