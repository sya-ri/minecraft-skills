import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

type CommandResult = {
  command: string;
  stdout: string;
  stderr: string;
};

export type PackageSmokeResult = {
  ok: true;
  root: string;
  commands: CommandResult[];
};

const publishablePackages = [
  ["@minecraft-skills/data", "packages/data"],
  ["@minecraft-skills/catalog", "packages/catalog"],
  ["@minecraft-skills/lint", "packages/lint"],
  ["@minecraft-skills/rcon", "packages/rcon"],
  ["minecraft-skills", "packages/cli"],
  ["@minecraft-skills/mcp", "packages/mcp"],
] as const;

function packageVersion(root: string, packageDir: string): string {
  return (
    JSON.parse(readFileSync(join(root, packageDir, "package.json"), "utf8")) as { version: string }
  ).version;
}

function tarballName(packageName: string, version: string): string {
  return `${packageName.replace(/^@/, "").replace("/", "-")}-${version}.tgz`;
}

function localTarballReference(tarballDir: string, tarball: string): string {
  return `file:${join(tarballDir, tarball).replaceAll("\\", "/")}`;
}

function runCommand(
  command: string,
  args: string[],
  cwd: string,
  env: Record<string, string> = {},
): CommandResult {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
    stdio: "pipe",
  });
  const commandText = [command, ...args].join(" ");
  const commandResult = {
    command: commandText,
    stdout: result.stdout?.trim() ?? "",
    stderr: result.stderr?.trim() ?? "",
  };
  if (result.error) {
    throw new Error(`${commandText} failed: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const output = [commandResult.stdout, commandResult.stderr].filter(Boolean).join("\n");
    throw new Error(`${commandText} failed with exit code ${result.status}\n${output}`);
  }
  return commandResult;
}

export function runPackageSmoke(options: { root: string; keepTemp?: boolean }): PackageSmokeResult {
  const root = resolve(options.root);
  const tempRoot = mkdtempSync(join(tmpdir(), "minecraft-skills-package-smoke-"));
  const tarballDir = join(tempRoot, "tarballs");
  const consumerDir = join(tempRoot, "consumer");
  const commands: CommandResult[] = [];
  const sourceDataRoot = join(root, "packages/data/data");
  const sourceCatalog = JSON.parse(readFileSync(join(sourceDataRoot, "catalog.json"), "utf8")) as {
    latest: { java: string };
  };
  const sourcePaper = JSON.parse(readFileSync(join(sourceDataRoot, "java/paper.json"), "utf8")) as {
    latest: { minecraftVersion: string; build: number };
  };

  try {
    mkdirSync(tarballDir, { recursive: true });
    mkdirSync(consumerDir, { recursive: true });

    const packedPackages = publishablePackages.map(([packageName, packageDir]) => ({
      packageName,
      tarball: tarballName(packageName, packageVersion(root, packageDir)),
    }));

    for (const { packageName } of packedPackages) {
      commands.push(
        runCommand(
          "pnpm",
          ["--filter", packageName, "pack", "--pack-destination", tarballDir],
          root,
        ),
      );
    }

    const dependencies = Object.fromEntries(
      packedPackages.map(({ packageName, tarball }) => [
        packageName,
        localTarballReference(tarballDir, tarball),
      ]),
    );
    writeFileSync(
      join(consumerDir, "package.json"),
      `${JSON.stringify(
        {
          name: "minecraft-skills-package-smoke",
          private: true,
          type: "module",
          dependencies,
        },
        null,
        2,
      )}\n`,
    );
    writeFileSync(
      join(consumerDir, "pnpm-workspace.yaml"),
      [
        "overrides:",
        ...packedPackages.map(
          ({ packageName, tarball }) =>
            `  "${packageName}": "${localTarballReference(tarballDir, tarball)}"`,
        ),
        "",
      ].join("\n"),
    );

    const smokeEnv = {
      MINECRAFT_SKILLS_CACHE_DIR: join(consumerDir, ".minecraft-skills-cache"),
    };

    commands.push(runCommand("pnpm", ["install", "--prefer-offline"], consumerDir));
    const functions = join(consumerDir, "fixture/data/demo/function");
    mkdirSync(functions, { recursive: true });
    writeFileSync(
      join(consumerDir, "fixture/pack.mcmeta"),
      '{"pack":{"pack_format":48,"description":"test"}}',
    );
    writeFileSync(join(functions, "start.mcfunction"), "function demo:missing");
    commands.push(
      runCommand(
        "node",
        [
          "--input-type=module",
          "--eval",
          [
            'import { lint, lintExitCode } from "@minecraft-skills/lint";',
            'const report = lint({kind:"datapack",path:"fixture",version:"1.21"});',
            'if (lintExitCode(report) !== 1 || !report.diagnostics.some(d => d.reference === "demo:missing")) throw new Error("Packaged lint missed a local reference");',
          ].join(" "),
        ],
        consumerDir,
        smokeEnv,
      ),
    );
    writeFileSync(join(functions, "missing.mcfunction"), "say ok");
    commands.push(
      runCommand(
        "pnpm",
        [
          "exec",
          "minecraft-skills-lint",
          "datapack",
          "fixture",
          "--version",
          "1.21",
          "--require-complete",
          "--format",
          "json",
        ],
        consumerDir,
        smokeEnv,
      ),
    );
    if (!JSON.parse(commands.at(-1)?.stdout ?? "").valid) {
      throw new Error("Packaged lint did not accept the repaired fixture");
    }
    commands.push(
      runCommand(
        "node",
        [
          "--input-type=module",
          "--eval",
          [
            'import { readDataText } from "@minecraft-skills/data";',
            'if (!readDataText("skills/minecraft-paper-plugins/SKILL.md").includes("# Minecraft Paper Plugins")) throw new Error("missing skill payload");',
            'if (!readDataText("authoring-checklists.json").includes("Paper Plugin Authoring Checklist")) throw new Error("missing authoring checklists");',
            'if (!readDataText("authoring-recipes.json").includes("paper-event-listener")) throw new Error("missing authoring recipes");',
            'if (!readDataText("authoring-scenarios.json").includes("paper-event-listener-review")) throw new Error("missing authoring scenarios");',
            'if (!readDataText("authoring-guardrails.json").includes("paper-api-surface-limits")) throw new Error("missing authoring guardrails");',
            'if (!readDataText("authoring-diagnostics.json").includes("paper-api-member-unverified")) throw new Error("missing authoring diagnostics");',
            'if (!readDataText("claim-policies.json").includes("paper-type-or-member-exists")) throw new Error("missing claim policies");',
            'if (!readDataText("output-requirements.json").includes("paper-plugin-output-safety")) throw new Error("missing output requirements");',
            'if (!readDataText("response-patterns.json").includes("paper-api-answer")) throw new Error("missing response patterns");',
            'if (!readDataText("intent-lookups.json").includes("verify-paper-type-or-member")) throw new Error("missing intent lookups");',
          ].join(" "),
        ],
        consumerDir,
      ),
    );
    commands.push(
      runCommand(
        "node",
        [
          "--input-type=module",
          "--eval",
          [
            'import { cleanCachedData, explainPackPath, fetchData, findDatapackEntries, findResourcepackAssets, getAuthoringChecklist, getAuthoringContext, getAuthoringDiagnostic, getAuthoringGuardrail, getAuthoringPlan, getAuthoringPreflight, getAuthoringRecipe, getAuthoringScenario, getClaimPolicy, getCoverageSummary, getDataManifest, getDatapackSchemaSurface, getEvidenceBundle, getFactSurface, getIntentLookup, getOutputRequirement, getPaperApiSurface, getPaperPluginData, getResourcepackModelSummary, getResponsePattern, getSupportMatrix, hasBundledDataFile, listAuthoringChecklists, listAuthoringDiagnostics, listAuthoringGuardrails, listAuthoringRecipes, listAuthoringScenarios, listClaimPolicies, listFactSurfaces, listIntentLookups, listOutputRequirements, listResponsePatterns, listVersionSupport, searchAll, searchAuthoringScenarios, validatePaperPluginArchiveMetadata } from "@minecraft-skills/catalog";',
            'import { readFileSync } from "node:fs";',
            'import { join } from "node:path";',
            `const sourceDataRoot = ${JSON.stringify(sourceDataRoot)};`,
            'const localFetch = async (url) => { const path = new URL(url).pathname.split("/packages/data/data/").at(1); if (!path) return new Response("missing path", { status: 404, statusText: "Not Found" }); const body = readFileSync(join(sourceDataRoot, path), "utf8").replaceAll("\\r\\n", "\\n"); return new Response(body, { status: 200, statusText: "OK" }); };',
            "cleanCachedData();",
            'const pluginYml = "name: Example\\nversion: 1.0\\nmain: dev.example.Plugin";',
            'const plugin = validatePaperPluginArchiveMetadata({ pluginYml, archiveEntriesComplete: true, archiveEntries: [{ path: "plugin.yml", size: pluginYml.length }, { path: "dev/example/Plugin.class", size: 1 }] });',
            'if (!plugin.valid || !plugin.descriptors[0]?.declaredClasses[0]?.entryObserved) throw new Error("Packaged Paper validator missed the main class");',
            'const partial = searchAll({ query: "Minecraft client ServerList swap replace save hidden servers", version: "26.2", limit: 3 });',
            'if (partial.searchComplete || !partial.unavailableSurfaces.some((entry) => entry.surface === "datapack-schema") || !partial.unavailableSurfaces.some((entry) => entry.surface === "paper-api") || partial.results.length > 3) throw new Error("fresh-cache cross-search must return explicit partial results");',
            'const partialCommands = searchAll({ query: "give", version: "26.2", domain: "datapack" });',
            'if (!partialCommands.results.some((entry) => entry.surface === "commands") || !partialCommands.unavailableSurfaces.some((entry) => entry.fetch?.kind === "datapack-schema-surface")) throw new Error("fresh-cache cross-search lost bundled commands or recovery guidance");',
            "const coverage = getCoverageSummary();",
            "const manifest = getDataManifest();",
            "const paper = getPaperPluginData();",
            "const support = getSupportMatrix();",
            'const checklist = getAuthoringChecklist("paper-plugin");',
            'const context = getAuthoringContext({ domain: "paper-plugin", version: "1.21.11" });',
            'const plan = getAuthoringPlan({ scenario: "paper-event-listener-review", version: "1.21.11" });',
            'const scenarioSearch = searchAuthoringScenarios({ query: "Paper event listener", domain: "paper-plugin" });',
            'const preflight = getAuthoringPreflight({ domain: "paper-plugin", version: "26.1" });',
            'const evidence = getEvidenceBundle({ domain: "paper-plugin", version: "1.21.11" });',
            'const factSurface = getFactSurface("datapack-schema-surface");',
            'if (!coverage.java.requiredData.complete || coverage.java.releases.latest !== support.aliases.latestJava || coverage.java.paperPlugin.latestSupportedVersion !== paper.latest.minecraftVersion || coverage.java.paperPlugin.latestBuild !== paper.latest.build || coverage.java.paperPlugin.apiPackageIndexes + coverage.java.paperPlugin.missingApiPackageIndexes.length !== paper.versions.length) throw new Error("bad coverage");',
            'if (manifest.downloadable.length === 0 || !manifest.downloadable.some((entry) => entry.kind === "datapack-schema-surface" && entry.version === "1.13") || !manifest.downloadable.some((entry) => entry.kind === "paper-api-surface" && entry.version === "1.20.5") || !manifest.downloadable.some((entry) => entry.kind === "resourcepack-model-summary" && entry.version === "1.13") || manifest.cache.environmentVariable !== "MINECRAFT_SKILLS_CACHE_DIR") throw new Error("bad data manifest");',
            'if (hasBundledDataFile("java/datapack-schema-surfaces/1.13.json") || hasBundledDataFile("java/paper-api-surfaces/1.20.5.json") || hasBundledDataFile("java/resourcepack-models/1.13.json")) throw new Error("heavy data should be downloaded, not bundled in npm package");',
            'await fetchData({ kind: "datapack-schema-surface", version: "1.13", fetch: localFetch });',
            'const blockApi = await import("@minecraft-skills/catalog");',
            'for (const version of ["26.3", "26.2", "1.21.11"]) {',
            'if (hasBundledDataFile("java/block-states/" + version + ".json")) throw new Error("block states must not be bundled");',
            'if (blockApi.getBlockStateDefinition({ version, blockId: "minecraft:oak_stairs" }).status !== "unavailable") throw new Error("uncached block state evidence must be unavailable");',
            'await fetchData({ kind: "block-state-surface", version, fetch: localFetch });',
            'const block = blockApi.getBlockStateDefinition({ version, blockId: "minecraft:oak_stairs", limit: 1 });',
            'if (block.status !== "available" || block.stateCount !== 80 || block.states.length !== 1 || !block.defaultState) throw new Error("bad cached block-state lookup");',
            'if (hasBundledDataFile("java/command-trees/" + version + ".json")) throw new Error("command trees must not be bundled");',
            'if (blockApi.getCommandDetails({ version }).status !== "unavailable") throw new Error("uncached command evidence must be unavailable");',
            'await fetchData({ kind: "command-tree-surface", version, fetch: localFetch });',
            'const command = blockApi.getCommandDetails({ version, path: ["execute", "as", "targets"], depth: 0 });',
            'if (command.status !== "available" || command.nodes[0]?.parser !== "minecraft:entity" || command.nodes[0]?.redirect?.[0] !== "execute") throw new Error("bad cached command detail lookup");',
            'if (hasBundledDataFile("java/entity-metadata/" + version + ".json")) throw new Error("entity metadata must not be bundled");',
            'if (blockApi.getEntityMetadata({ version, entityId: "minecraft:armor_stand" }).status !== "unavailable") throw new Error("uncached entity metadata must be unavailable");',
            'await fetchData({ kind: "entity-metadata-surface", version, fetch: localFetch });',
            'const entity = blockApi.getEntityMetadata({ version, entityId: "minecraft:armor_stand" });',
            'if (entity.status !== "available" || !entity.coverage.complete || entity.fieldCount !== 22 || entity.metadata[0].serializer !== "BYTE") throw new Error("bad cached entity metadata lookup");',
            "}",
            'await fetchData({ kind: "paper-api-surface", version: "1.20.5", fetch: localFetch });',
            'await fetchData({ kind: "resourcepack-model-summary", version: "1.13", fetch: localFetch });',
            'if (support.aliases.latestJava !== coverage.latest.java || support.aliases.latestPaper !== paper.latest.minecraftVersion) throw new Error("bad support matrix");',
            'if (listAuthoringChecklists().length !== 3 || !checklist.steps.some((step) => step.id === "verify-types-members-and-events")) throw new Error("bad authoring checklist");',
            'if (!listAuthoringRecipes({ domain: "paper-plugin" }).some((recipe) => recipe.id === "paper-event-listener") || !getAuthoringRecipe("paper-event-listener").steps.some((step) => step.id === "discover-event-candidates")) throw new Error("bad authoring recipes");',
            'if (!listAuthoringScenarios({ domain: "paper-plugin" }).some((scenario) => scenario.id === "paper-event-listener-review") || !getAuthoringScenario("paper-event-listener-review").requiredLookups.diagnostics.includes("paper-event-candidate-unverified")) throw new Error("bad authoring scenarios");',
            'if (scenarioSearch.results[0]?.scenario.id !== "paper-event-listener-review" || !scenarioSearch.results[0]?.matches.some((match) => match.matchedTokens.includes("event"))) throw new Error("bad authoring scenario search");',
            'if (!listAuthoringGuardrails({ domain: "paper-plugin" }).some((guardrail) => guardrail.id === "paper-api-surface-limits") || !getAuthoringGuardrail("paper-api-surface-limits").rules.some((rule) => rule.includes("Javadocs package"))) throw new Error("bad authoring guardrails");',
            'if (!listAuthoringDiagnostics({ domain: "paper-plugin" }).some((diagnostic) => diagnostic.id === "paper-api-member-unverified") || !getAuthoringDiagnostic("paper-api-member-unverified").tools.packageApis.includes("searchPaperMembers")) throw new Error("bad authoring diagnostics");',
            'if (!listClaimPolicies({ domain: "paper-plugin" }).some((policy) => policy.id === "paper-type-or-member-exists") || !getClaimPolicy("command-syntax-exists").allowedWording.some((wording) => wording.includes("parser shape"))) throw new Error("bad claim policies");',
            'if (!listOutputRequirements({ domain: "paper-plugin" }).some((requirement) => requirement.id === "paper-plugin-output-safety") || !getOutputRequirement("paper-plugin-output-safety").mustNotInclude.some((rule) => rule.includes("unverified event class names"))) throw new Error("bad output requirements");',
            'if (!listResponsePatterns({ domain: "paper-plugin" }).some((pattern) => pattern.id === "paper-api-answer") || !getResponsePattern("paper-api-answer").gapStatements.some((statement) => statement.includes("name presence"))) throw new Error("bad response patterns");',
            'if (!context.recipes.some((recipe) => recipe.id === "paper-event-listener") || !context.scenarios.some((scenario) => scenario.id === "paper-event-listener-review") || !context.guardrails.some((guardrail) => guardrail.id === "paper-api-surface-limits") || !context.diagnostics.some((diagnostic) => diagnostic.id === "paper-api-member-unverified") || !context.claimPolicies.some((policy) => policy.id === "paper-type-or-member-exists") || !context.outputRequirements.some((requirement) => requirement.id === "paper-plugin-output-safety") || !context.responsePatterns.some((pattern) => pattern.id === "paper-api-answer") || !context.intentLookups.some((intent) => intent.id === "verify-paper-type-or-member") || !context.evidence.links.some((link) => link.id === "paper-javadocs")) throw new Error("bad authoring context");',
            'if (plan.scenario.id !== "paper-event-listener-review" || !plan.recipes.some((recipe) => recipe.id === "paper-event-listener") || !plan.diagnostics.some((diagnostic) => diagnostic.id === "paper-event-candidate-unverified") || plan.preflight?.resolvedVersion !== "1.21.11" || !plan.evidence?.links.some((link) => link.id === "paper-javadocs")) throw new Error("bad authoring plan");',
            'if (!preflight.warnings.some((warning) => warning.includes("Paper is not marked supported for 26.1"))) throw new Error("bad authoring preflight");',
            'if (!evidence.links.some((link) => link.id === "paper-javadocs") || evidence.sourcePolicy.minecraftWikiTextRedistribution !== "forbidden") throw new Error("bad evidence bundle");',
            'if (!listVersionSupport({ domain: "paper-plugin" }).some((entry) => entry.version === "1.21.11" && entry.paper.supported)) throw new Error("bad version support");',
            'if (!listIntentLookups({ domain: "paper-plugin" }).some((intent) => intent.id === "discover-paper-event-candidates") || !getIntentLookup("verify-paper-type-or-member").lookups[0].tools.mcp.includes("search_paper_members")) throw new Error("bad intent lookups");',
            'if (!factSurface.nonGuarantees.includes("not a normative schema") || listFactSurfaces({ domain: "paper-plugin" }).length < 4) throw new Error("bad fact surfaces");',
            'if (getDatapackSchemaSurface("java", "1.13").coverage !== "vanilla-observed-datapack-json-shape") throw new Error("missing old datapack schema surface");',
            'if (getPaperApiSurface("1.20.5").coverage !== "javadocs-search-index") throw new Error("missing old Paper API surface");',
            'if (getResourcepackModelSummary("java", "1.13").coverage !== "client-resourcepack-models") throw new Error("missing old resourcepack model summary");',
          ].join(" "),
        ],
        consumerDir,
        smokeEnv,
      ),
    );
    commands.push(
      runCommand("pnpm", ["exec", "minecraft-skills", "minecraft", "latest"], consumerDir),
    );
    const latest = commands.at(-1)?.stdout;
    if (latest !== sourceCatalog.latest.java) {
      throw new Error(
        `minecraft-skills latest returned ${latest}, expected ${sourceCatalog.latest.java}`,
      );
    }
    commands.push(
      runCommand(
        "node",
        [
          "--input-type=module",
          "--eval",
          [
            'import { evaluateRconPermission, getRconConfigStatus } from "@minecraft-skills/rcon";',
            'if (!evaluateRconPermission("list").allowed) throw new Error("RCON readonly list should be allowed");',
            'if (evaluateRconPermission("give @p diamond").allowed) throw new Error("RCON readonly give should be denied");',
            'if (getRconConfigStatus({ configPath: "./missing-rcon.json" }).configured) throw new Error("missing RCON config should not be configured");',
          ].join(" "),
        ],
        consumerDir,
      ),
    );
    commands.push(
      runCommand("pnpm", ["exec", "minecraft-skills", "minecraft", "support-matrix"], consumerDir),
    );
    const cliSupportMatrix = JSON.parse(commands.at(-1)?.stdout ?? "{}") as {
      aliases?: { latestJava?: string; latestPaper?: string };
    };
    if (
      cliSupportMatrix.aliases?.latestJava !== sourceCatalog.latest.java ||
      cliSupportMatrix.aliases.latestPaper !== sourcePaper.latest.minecraftVersion
    ) {
      throw new Error("minecraft-skills support-matrix did not include current aliases");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "minecraft", "support", "--domain", "paper-plugin"],
        consumerDir,
      ),
    );
    const cliVersionSupport = JSON.parse(commands.at(-1)?.stdout ?? "{}") as {
      versions?: Array<{
        version?: string;
        paper?: { supported?: boolean; latestBuild?: number | null };
      }>;
    };
    const cliLatestPaper = cliVersionSupport.versions?.find(
      (entry) => entry.version === sourcePaper.latest.minecraftVersion,
    );
    if (
      !cliLatestPaper?.paper?.supported ||
      cliLatestPaper.paper.latestBuild !== sourcePaper.latest.build
    ) {
      throw new Error("minecraft-skills version-support did not include latest Paper build");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "context", "1.21.11"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("verify-paper-type-or-member")) {
      throw new Error("minecraft-skills authoring-context did not include intent lookups");
    }
    if (!commands.at(-1)?.stdout.includes("paper-event-listener")) {
      throw new Error("minecraft-skills authoring-context did not include authoring recipes");
    }
    if (!commands.at(-1)?.stdout.includes("paper-event-listener-review")) {
      throw new Error("minecraft-skills authoring-context did not include authoring scenarios");
    }
    if (!commands.at(-1)?.stdout.includes("paper-plugin-output-safety")) {
      throw new Error("minecraft-skills authoring-context did not include output requirements");
    }
    if (!commands.at(-1)?.stdout.includes("paper-api-answer")) {
      throw new Error("minecraft-skills authoring-context did not include response patterns");
    }
    if (!commands.at(-1)?.stdout.includes("paper-api-member-unverified")) {
      throw new Error("minecraft-skills authoring-context did not include diagnostics");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "search-scenarios", "Paper event listener"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("paper-event-listener-review")) {
      throw new Error(
        "minecraft-skills authoring-scenario-search did not find the listener scenario",
      );
    }
    if (!commands.at(-1)?.stdout.includes("matchedTokens")) {
      throw new Error("minecraft-skills authoring-scenario-search did not include match evidence");
    }
    commands.push(
      runCommand(
        "pnpm",
        [
          "exec",
          "minecraft-skills",
          "plugin",
          "paper",
          "plan",
          "paper-event-listener-review",
          "1.21.11",
        ],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("paper-event-candidate-unverified")) {
      throw new Error("minecraft-skills authoring-plan did not include required diagnostics");
    }
    if (!commands.at(-1)?.stdout.includes('"id": "paper-javadocs"')) {
      throw new Error("minecraft-skills authoring-plan did not include evidence links");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "preflight", "26.1"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("Paper is not marked supported for 26.1")) {
      throw new Error("minecraft-skills preflight did not include Paper support warning");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "evidence", "1.21.11"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes('"id": "paper-javadocs"')) {
      throw new Error("minecraft-skills evidence did not include Paper Javadocs link");
    }
    commands.push(
      runCommand("pnpm", ["exec", "minecraft-skills", "plugin", "paper", "checklist"], consumerDir),
    );
    if (!commands.at(-1)?.stdout.includes("verify-types-members-and-events")) {
      throw new Error("minecraft-skills authoring-checklist did not include Paper checks");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "recipe", "paper-event-listener"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("discover-event-candidates")) {
      throw new Error("minecraft-skills authoring-recipe did not include Paper event workflow");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "scenario", "paper-event-listener-review"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("paper-event-candidate-unverified")) {
      throw new Error("minecraft-skills authoring-scenario did not include Paper event checks");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "guardrail", "paper-api-surface-limits"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("Javadocs package, type, and member indexes")) {
      throw new Error("minecraft-skills authoring-guardrail did not include Paper API guardrail");
    }
    commands.push(
      runCommand(
        "pnpm",
        [
          "exec",
          "minecraft-skills",
          "plugin",
          "paper",
          "diagnostic",
          "paper-api-member-unverified",
        ],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("searchPaperMembers")) {
      throw new Error("minecraft-skills authoring-diagnostic did not include Paper API checks");
    }
    commands.push(
      runCommand(
        "pnpm",
        [
          "exec",
          "minecraft-skills",
          "plugin",
          "paper",
          "claim-policy",
          "paper-type-or-member-exists",
        ],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("name presence in Javadocs")) {
      throw new Error("minecraft-skills claim-policy did not include Paper member policy");
    }
    commands.push(
      runCommand(
        "pnpm",
        [
          "exec",
          "minecraft-skills",
          "plugin",
          "paper",
          "output-requirement",
          "paper-plugin-output-safety",
        ],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("unverified event class names")) {
      throw new Error("minecraft-skills output-requirement did not include Paper output safety");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "response-pattern", "paper-api-answer"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("name presence, not behavior")) {
      throw new Error("minecraft-skills response-pattern did not include Paper API answer pattern");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "intent", "verify-paper-type-or-member"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("search_paper_members")) {
      throw new Error("minecraft-skills intent-lookup did not include Paper member lookup");
    }
    commands.push(
      runCommand(
        "pnpm",
        ["exec", "minecraft-skills", "plugin", "paper", "fact-surface", "paper-api-surface"],
        consumerDir,
      ),
    );
    if (!commands.at(-1)?.stdout.includes("does not prove method behavior")) {
      throw new Error("minecraft-skills fact-surface did not include non-guarantees");
    }
    commands.push(
      runCommand(
        "pnpm",
        [
          "exec",
          "minecraft-skills",
          "skill",
          "write",
          "minecraft-paper-plugins",
          "--output",
          join(consumerDir, "generated-skills"),
        ],
        consumerDir,
      ),
    );
    if (!existsSync(join(consumerDir, "generated-skills/minecraft-paper-plugins/SKILL.md"))) {
      throw new Error("write-skill did not materialize minecraft-paper-plugins/SKILL.md");
    }
    commands.push(
      runCommand(
        "pnpm",
        [
          "exec",
          "minecraft-skills-lint",
          "skill",
          "generated-skills/minecraft-paper-plugins",
          "--format",
          "github",
        ],
        consumerDir,
        smokeEnv,
      ),
    );
    commands.push(
      runCommand("pnpm", ["exec", "minecraft-skills", "evaluation", "status"], consumerDir),
    );
    if (!commands.at(-1)?.stdout.includes('"effectiveEnabled"')) {
      throw new Error("minecraft-skills evaluation core was not bundled into the CLI");
    }
    commands.push(
      runCommand(
        "node",
        [
          "--input-type=module",
          "--eval",
          [
            'import { createServer } from "@minecraft-skills/mcp";',
            'if (typeof createServer !== "function") throw new Error("missing MCP createServer export");',
          ].join(" "),
        ],
        consumerDir,
      ),
    );

    return {
      ok: true,
      root: tempRoot,
      commands,
    };
  } finally {
    if (!options.keepTemp) {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  }
}
