import { describe, expect, it } from "vitest";
import { type LookupSuggestionOptions, searchAll, suggestMinecraftLookups } from "./index.js";

const version = "1.21.11";

describe("static validation discovery", () => {
  it.each([
    [
      "データパックの参照切れの検査",
      "datapack validate-project 1.21.11 <directory>",
      "validate_datapack_project",
    ],
    [
      "check a data-pack project",
      "datapack validate-project 1.21.11 <directory>",
      "validate_datapack_project",
    ],
    [
      "リソースパックのモデル参照を確認",
      "resourcepack validate-project 1.21.11 <directory>",
      "validate_resourcepack_project",
    ],
    [
      "check resourcepack references",
      "resourcepack validate-project 1.21.11 <directory>",
      "validate_resourcepack_project",
    ],
    [
      "リソースパックの翻訳漏れをチェック",
      "resourcepack validate-translations 1.21.11 <files...> --pack-root <root> --reference-locale <source> --required-locale <target>",
      "validate_resourcepack_translations",
    ],
    [
      "リソースパックのPNGの透過を確認",
      "resourcepack inspect-png-alpha <file>",
      "inspect_resourcepack_png_alpha_bounds",
    ],
    [
      "check a resource pack PNG file",
      "resourcepack validate-png <file>",
      "validate_resourcepack_png",
    ],
    [
      "validate resource pack PNG references",
      "resourcepack validate-project 1.21.11 <directory>",
      "validate_resourcepack_project",
    ],
    [
      "check a resource-pack for missing PNG files on my server",
      "resourcepack validate-project 1.21.11 <directory>",
      "validate_resourcepack_project",
    ],
    [
      "check a resourcepack PNG.mcmeta file",
      "resourcepack validate-project 1.21.11 <directory>",
      "validate_resourcepack_project",
    ],
    [
      "PaperプラグインのJARを検査",
      "plugin paper validate-jar <file.jar>",
      "validate_paper_plugin_jar",
    ],
    [
      "verify Paper plugin JAR",
      "plugin paper validate-jar <file.jar>",
      "validate_paper_plugin_jar",
    ],
    [
      "paper-plugin.yml の検証",
      "plugin paper validate-jar <file.jar>",
      "validate_paper_plugin_jar",
    ],
    [
      "Velocity plugin JAR validation",
      "plugin velocity validate-jar <file.jar>",
      "validate_velocity_plugin_jar",
    ],
    [
      "verify a Velocity plugin",
      "plugin velocity validate-jar <file.jar>",
      "validate_velocity_plugin_jar",
    ],
    [
      "velocity-plugin.json をチェック",
      "plugin velocity validate-jar <file.jar>",
      "validate_velocity_plugin_jar",
    ],
    ["FabricのMod JARを静的検査", "fabric validate-mod <file.jar>", "validate_fabric_mod"],
    ["validate fabric.mod.json", "fabric validate-mod <file.jar>", "validate_fabric_mod"],
    [
      "check Mixin config",
      "minecraft validate-mixin-config <config.json>",
      "validate_mixin_config",
    ],
    [
      "MyMod.client.mixins.json の検証",
      "minecraft validate-mixin-config <config.json>",
      "validate_mixin_config",
    ],
    [
      "server.properties 設定の検証",
      "server validate-properties server.properties --version 1.21.11",
      "validate_server_properties",
    ],
    [
      "check resource-pack-sha1 in server.properties",
      "server validate-properties server.properties --version 1.21.11",
      "validate_server_properties",
    ],
    [
      "サーバーのresource-packを確認",
      "server validate-properties server.properties --version 1.21.11",
      "validate_server_properties",
    ],
    [
      "review server properties",
      "server validate-properties server.properties --version 1.21.11",
      "validate_server_properties",
    ],
    [
      "check player velocity in a Paper plugin JAR",
      "plugin paper validate-jar <file.jar>",
      "validate_paper_plugin_jar",
    ],
    [
      "check knockback velocity in a Paper plugin JAR",
      "plugin paper validate-jar <file.jar>",
      "validate_paper_plugin_jar",
    ],
    [
      "ops.json の検証",
      "minecraft validate-access-list <file> [--kind whitelist|ops|banned-players|banned-ips]",
      "validate_server_access_list",
    ],
  ])("suggests a direct check without broad authoring payloads for %s", (task, cli, mcp) => {
    const result = suggestMinecraftLookups({ version, task, limit: 2 });
    expect(result.task).toBe(task);
    expect(result.version).toBe(version);
    expect(result.suggestedTools.map((entry) => entry.tool)).toEqual([cli]);
    expect(result.suggestedMcpTools).toEqual([mcp]);
    for (const section of [result.catalog, result.scenarios]) {
      expect(section).toMatchObject({ query: task, limit: 2, results: [] });
    }
  });

  it.each([
    "validate Paper plugin JAR",
    "データパックの検査",
    "リソースパックの参照切れ",
    "validate resourcepack translations",
    "inspect resourcepack PNG transparency",
    "lint my.mixins.json",
  ])("puts the same check first in cross-search for %s", (query) => {
    const suggestion = suggestMinecraftLookups({ version, task: query });
    const result = searchAll({ version, query, limit: 1 });
    expect(result.results[0]?.lookup).toBe(suggestion.suggestedTools[0]?.tool);
  });

  it("uses the supplied domain to disambiguate an asset", () => {
    const task = "PNGの透明な余白を確認して";
    const scoped = suggestMinecraftLookups({ task, version, domain: "resourcepack" });
    expect(scoped.suggestedMcpTools).toEqual(["inspect_resourcepack_png_alpha_bounds"]);
    expect(suggestMinecraftLookups({ task, version }).suggestedMcpTools).toBeUndefined();
  });

  it("checks all named targets once without guessing a single domain", () => {
    const task = "Check a Paper plugin JAR, plugin.yml, a Fabric mod JAR and a resource pack";
    const result = suggestMinecraftLookups({ task, version });
    expect(result.domain).toBeUndefined();
    expect(result.suggestedMcpTools?.toSorted()).toEqual([
      "validate_fabric_mod",
      "validate_paper_plugin_jar",
      "validate_resourcepack_project",
    ]);
    expect(result.suggestedTools).toHaveLength(3);
  });

  it("respects explicit domains and preserves identifiers and versions", () => {
    const task = "データパックとリソースパックで demo:Badge の参照切れを調べて";
    const result = suggestMinecraftLookups({ task, version, domain: "resourcepack" });
    expect(result.suggestedMcpTools).toEqual(["validate_resourcepack_project"]);
    expect(result.task).toBe(task);
    expect(result.domain).toBe("resourcepack");
    expect(result.catalog.domain).toBe(result.domain);
    expect(result.scenarios.domain).toBe(result.domain);
    expect(result.suggestedTools[0]?.tool).toBe(
      "resourcepack validate-project 1.21.11 <directory>",
    );
  });

  it("retains the additional whole-JAR check when a Java target is requested", () => {
    const result = suggestMinecraftLookups({
      task: "check Paper plugin JAR Java version compatibility",
    });
    expect(result.suggestedTools.map(({ tool }) => tool)).toEqual([
      "plugin paper validate-jar <file.jar>",
      "minecraft inspect-java-targets <jar-file> --java <release> [--enable-preview]",
    ]);
  });

  it("retains the Velocity plugin check when inspecting its Java target", () => {
    const result = suggestMinecraftLookups({ version, task: "check Velocity plugin Java target" });
    expect(result.suggestedMcpTools).toEqual(["validate_velocity_plugin_jar"]);
    expect(result.suggestedTools[1]?.tool).toContain("minecraft inspect-java-targets");
  });

  it("preserves authoring tasks that only mention server file names", () => {
    const task = "write a Paper plugin that reads server.properties and whitelist.json";
    const result = suggestMinecraftLookups({ task, version });
    expect(result.suggestedMcpTools).toBeUndefined();
    expect(result.suggestedTools.map(({ tool }) => tool)).toContain(
      `plugin paper search ${JSON.stringify(task)}`,
    );
  });

  it("keeps the target pack format alongside explicit validation and migration", () => {
    const result = suggestMinecraftLookups({
      task: "migrate and validate a resource pack",
      version,
    });
    expect(result.suggestedTools.map(({ tool }) => tool)).toEqual([
      "resourcepack validate-project 1.21.11 <directory>",
      "minecraft pack-format 1.21.11 resourcepack",
    ]);
  });

  it.each<LookupSuggestionOptions>([
    { task: "validate pack.mcmeta" },
    { task: "verify this plugin JAR" },
    { task: "check player velocity in a Paper plugin" },
    { task: "check Paper plugin entity metadata" },
    { task: "check Fabric API metadata" },
    { task: "inspect a vanilla datapack recipe" },
    { task: "inspect a vanilla datapack recipe file" },
    { task: "データパックで追加したレシピの書き方を確認" },
    { task: "Paperプラグインでリソースパックの適用結果を確認" },
    { task: "check command syntax in a datapack mcfunction file" },
    { task: "check a Velocity plugin API dependency" },
    { task: "check resource pack PNG alpha", domain: "datapack" },
    { task: "verify the command syntax in a datapack" },
    { task: "Paper のイベントリスナーの実行順序を確認" },
    { task: "inspect a Mixin apply crash report" },
    { task: "check a Velocity plugin JAR", domain: "datapack" },
    { task: "check a Velocity plugin JAR", domain: "paper-plugin" },
    { task: "リソースパックを検証", domain: "datapack" },
    { task: "check the server.properties file", domain: "paper-plugin" },
  ])("does not infer a mismatched artifact for $task", (request) => {
    const result = suggestMinecraftLookups({ ...request, version });
    expect(result.suggestedMcpTools).toBeUndefined();
    expect(result.suggestedTools.some(({ tool }) => tool.includes(" validate-"))).toBe(false);
  });

  it.each([
    ["Paper API version migration", []],
    ["migrate a data pack", ["datapack"]],
    ["upgrade a resourcepack", ["resourcepack"]],
    ["verify this data pack version", ["datapack"]],
    ["リソースパックの pack_format を確認", ["resourcepack"]],
    ["migrate a datapack and a resource pack", ["datapack", "resourcepack"]],
  ] as const)("scopes pack formats to the requested migration for %s", (task, domains) => {
    const result = suggestMinecraftLookups({ version, task });
    const formats = result.suggestedTools
      .map(({ tool }) => tool)
      .filter((tool) => tool.startsWith("minecraft pack-format"));
    expect(formats).toEqual(domains.map((domain) => `minecraft pack-format ${version} ${domain}`));
  });
});
