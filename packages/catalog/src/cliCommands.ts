/** Shared by CLI dispatch, skill checks and catalog entrypoint validation. */
type CliCommand = {
  action: string;
  domain?: "datapack" | "resourcepack" | "paper-plugin";
  positionalDomain?: boolean;
};

const commands = new Map<string, CliCommand>();

for (const [path, action] of Object.entries({
  "data manifest": "data-manifest",
  "data fetch": "fetch-data",
  "data cache-dir": "cache-dir",
  "data cache-list": "cache-list",
  "data cache-clean": "cache-clean",
  "data coverage": "coverage",
  "minecraft latest": "latest",
  "minecraft list": "versions",
  "minecraft versions": "versions",
  "minecraft show": "show-version",
  "minecraft compare": "compare-versions",
  "minecraft support": "version-support",
  "minecraft support-matrix": "support-matrix",
  "minecraft pack-formats": "pack-formats",
  "minecraft pack-format": "pack-format",
  "minecraft versions-for-pack-format": "versions-for-pack-format",
  "minecraft vanilla-inventory": "vanilla-inventory",
  "minecraft sources": "source-report",
  "minecraft search": "catalog-search",
  "minecraft search-all": "search-all",
  "minecraft registry-entries": "registry-entries",
  "minecraft command-details": "command-details",
  "minecraft block-state": "block-state",
  "minecraft entity-metadata": "entity-metadata",
  "minecraft compare-registry-entries": "compare-registry-entries",
  "minecraft analyze-performance": "analyze-minecraft-performance",
  "minecraft explain-path": "explain-path",
  "minecraft suggest-lookups": "suggest-lookups",
  "minecraft analyze-log": "analyze-minecraft-log",
  "minecraft inspect-java-targets": "inspect-java-targets",
  "minecraft validate-access-list": "validate-server-access-list",
  "minecraft validate-mixin-config": "validate-mixin-config",
  "fabric toolchain": "fabric-toolchain",
  "velocity toolchain": "velocity-toolchain",
  "fabric validate-mod": "fabric-validate-mod",
  "fabric validate-set": "fabric-validate-set",
  "blockbench inspect-project": "blockbench-inspect-project",
  "modrinth search": "modrinth-search",
  "modrinth versions": "modrinth-versions",
  "modrinth compatibility": "modrinth-compatibility",
  "modrinth get": "modrinth-get",
  "modrinth validate-pack": "modrinth-validate-pack",
  "server validate-properties": "server-validate-properties",
  "datapack server-reports": "server-reports",
  "datapack schema": "datapack-schema",
  "datapack search-schema": "search-datapack-schema",
  "datapack compare-schema": "compare-datapack-schema",
  "datapack validate-project": "validate-datapack-project",
  "datapack resolve-tag": "resolve-datapack-tag",
  "datapack find": "datapack-find",
  "datapack commands": "commands",
  "datapack compare-commands": "compare-commands",
  "resourcepack models": "resourcepack-models",
  "resourcepack inspect-png-alpha": "inspect-resourcepack-png-alpha",
  "resourcepack validate-png": "validate-resourcepack-png",
  "resourcepack validate-project": "validate-resourcepack-project",
  "resourcepack validate-translations": "validate-resourcepack-translations",
  "resourcepack search-models": "search-models",
  "player-skin validate-layout": "validate-player-skin-layout",
  "player-texture download": "download-player-texture",
  "skill list": "skills",
  "skill show": "skill",
  "skill write": "write-skill",
  "reference list": "references",
  "domain list": "domains",
  "domain show": "domain",
  "source policy": "source-policy",
  "source report": "source-report",
  "source tiers": "source-tiers",
  "source tier": "source-tier",
  "source datasets": "community-datasets",
  "source dataset": "community-dataset",
  "source search": "catalog-search",
  "rcon status": "rcon-status",
  "rcon init": "rcon-init",
  "rcon run": "rcon-run",
  "player-profile lookup-name": "player-profile-lookup-name",
  "player-profile textures": "player-profile-textures",
  "datapack vanilla-json status": "vanilla-datapack-json-status",
  "datapack vanilla-json fetch": "vanilla-datapack-json-fetch",
  "datapack vanilla-json clean": "vanilla-datapack-json-clean",
  "datapack vanilla-json files": "vanilla-datapack-json-files",
  "datapack vanilla-json get": "vanilla-datapack-json-get",
  "datapack vanilla-json search": "vanilla-datapack-json-search",
  "resourcepack assets status": "resourcepack-assets-status",
  "resourcepack assets fetch": "resourcepack-assets-fetch",
  "resourcepack assets search": "resourcepack-assets-search",
  "resourcepack assets find": "resourcepack-assets-find",
  "resourcepack assets related": "resourcepack-assets-related",
  "resourcepack assets get": "resourcepack-assets-get",
  "plugin paper api": "paper-api",
  "plugin paper api-index": "paper-api-index",
  "plugin paper compare-api": "compare-paper-api",
  "plugin paper api-surface": "paper-api-surface",
  "plugin paper types": "paper-types",
  "plugin paper members": "paper-members",
  "plugin paper member-details": "paper-member-details",
  "plugin paper compare-api-surface": "compare-paper-api-surface",
  "plugin paper events": "paper-events",
  "plugin paper info": "paper",
  "plugin paper validate-jar": "paper-validate-jar",
  "plugin velocity validate-jar": "velocity-validate-jar",
  "resourcepack sound inspect": "inspect-wave-audio",
  "minecraft jars inventory": "jars-inventory",
  "minecraft jars diff": "jars-diff",
  "fabric api types": "fabric-api-types",
  "fabric api members": "fabric-api-members",
  "fabric api member-details": "fabric-api-member-details",
  "fabric mods inventory": "fabric-mods-inventory",
  "fabric mods diff": "fabric-mods-diff",
}))
  commands.set(path, { action });

for (const domain of ["datapack", "resourcepack", "paper-plugin"] as const) {
  const group = domain === "paper-plugin" ? "plugin paper" : domain;
  if (domain !== "paper-plugin") {
    for (const action of [
      "vanilla-paths",
      "compare-vanilla-paths",
      "classify-files",
      "file-schema",
      "validate-files",
      "migration-plan",
    ]) {
      commands.set(`${group} ${action}`, { action, domain });
    }
  }
  for (const [name, action] of Object.entries({
    context: "authoring-context",
    preflight: "preflight",
    evidence: "evidence",
    search: "catalog-search",
    checklists: "authoring-checklists",
    checklist: "authoring-checklist",
    recipes: "authoring-recipes",
    recipe: "authoring-recipe",
    "search-scenarios": "authoring-scenario-search",
    "scenario-search": "authoring-scenario-search",
    scenarios: "authoring-scenarios",
    scenario: "authoring-scenario",
    plan: "authoring-plan",
    guardrails: "authoring-guardrails",
    guardrail: "authoring-guardrail",
    diagnostics: "authoring-diagnostics",
    diagnostic: "authoring-diagnostic",
    intents: "intent-lookups",
    intent: "intent-lookup",
    "fact-surfaces": "fact-surfaces",
    "fact-surface": "fact-surface",
    "claim-policies": "claim-policies",
    "claim-policy": "claim-policy",
    "output-requirements": "output-requirements",
    "output-requirement": "output-requirement",
    "response-patterns": "response-patterns",
    "response-pattern": "response-pattern",
  })) {
    const positionalDomain = ["context", "preflight", "evidence", "checklist"].includes(name);
    const domainOption = name.endsWith("s") || name === "scenario-search" || name === "search";
    commands.set(
      `${group} ${name}`,
      positionalDomain
        ? { action, domain, positionalDomain }
        : domainOption
          ? { action, domain }
          : { action },
    );
  }
}

/** Exact grouped CLI path, without positional arguments or flags. */
export function getCliCommand(path: string): Readonly<CliCommand> | undefined {
  const route = commands.get(path);
  return route && { ...route };
}

export function listCliCommands(): string[] {
  return [
    ...commands.keys(),
    ...["status", "enable", "disable", "search", "show", "rate", "gaps", "delete", "help"].map(
      (name) => `evaluation ${name}`,
    ),
    "validate-texture-metadata",
    "normalize-migration-block-states",
    "compare-migration-snapshots",
    "migrate-legacy-item-model",
    "compare-migration-captures",
    "help",
  ];
}
