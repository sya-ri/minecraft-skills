import type { DomainIdData } from "./schemas.js";
import { inferServerAccessListKind } from "./serverAccessList.js";

export type ValidationLookup = {
  domain: DomainIdData | "minecraft";
  surface: string;
  kind: string;
  title: string;
  matches: string[];
  lookup: string;
  mcpTool: string;
  reason: string;
};

// Both structured requests and free-text discovery resolve IDs here. Task text
// never supplies file paths, arguments, or executable names.
const validators = {
  datapack: {
    domain: "datapack",
    surface: "datapack-project-validator",
    kind: "offline-validator",
    title: "Validate a Java data pack project",
    matches: ["pack.mcmeta", "function and tag references", "advancement parents"],
    lookup: "datapack validate-project <version> <directory>",
    mcpTool: "validate_datapack_project",
    reason: "Validate a complete datapack directory, including local and vanilla references.",
  },
  resourcepack: {
    domain: "resourcepack",
    surface: "resourcepack-project-validator",
    kind: "offline-validator",
    title: "Validate a Java resource pack project",
    matches: ["pack.mcmeta", "blockstate and model references", "textures and sounds"],
    lookup: "resourcepack validate-project <version> <directory>",
    mcpTool: "validate_resourcepack_project",
    reason: "Check project metadata and supported asset references without assuming rendering.",
  },
  translations: {
    domain: "resourcepack",
    surface: "resourcepack-translation-validator",
    kind: "offline-validator",
    title: "Check resource pack translations",
    matches: ["language files", "missing keys", "placeholder references"],
    lookup:
      "resourcepack validate-translations <version> <files...> --pack-root <root> --reference-locale <source> --required-locale <target>",
    mcpTool: "validate_resourcepack_translations",
    reason: "Supply both locales and their language files to check missing keys and placeholders.",
  },
  png: {
    domain: "resourcepack",
    surface: "resourcepack-png-validator",
    kind: "offline-validator",
    title: "Check PNG structure",
    matches: ["PNG chunks", "CRC"],
    lookup: "resourcepack validate-png <file>",
    mcpTool: "validate_resourcepack_png",
    reason: "Validate the structure and checksums of one complete PNG.",
  },
  "png-alpha": {
    domain: "resourcepack",
    surface: "resourcepack-png-alpha",
    kind: "offline-validator",
    title: "Inspect PNG transparency",
    matches: ["alpha bounds", "transparent margins"],
    lookup: "resourcepack inspect-png-alpha <file>",
    mcpTool: "inspect_resourcepack_png_alpha_bounds",
    reason: "Measure nonzero-alpha bounds and transparent margins in one static PNG.",
  },
  "paper-jar": {
    domain: "paper-plugin",
    surface: "paper-plugin-validator",
    kind: "offline-jar-validator",
    title: "Validate a Paper or Bukkit plugin JAR",
    matches: ["plugin.yml", "paper-plugin.yml", "archive entries"],
    lookup: "plugin paper validate-jar <file.jar>",
    mcpTool: "validate_paper_plugin_jar",
    reason: "Check Paper/Bukkit descriptors and archive entries. Use the CLI for binary JARs.",
  },
  "velocity-jar": {
    domain: "minecraft",
    surface: "velocity-plugin-validator",
    kind: "offline-jar-validator",
    title: "Validate a Velocity plugin JAR",
    matches: [
      "velocity-plugin.json",
      "entrypoint class",
      "runtime-visible @Plugin metadata",
      "Java classfile target",
    ],
    lookup: "plugin velocity validate-jar <file.jar>",
    mcpTool: "validate_velocity_plugin_jar",
    reason:
      "Check Velocity descriptors and archive metadata. Use the CLI for JAR and classfile evidence.",
  },
  "fabric-jar": {
    domain: "minecraft",
    surface: "fabric-mod-validation",
    kind: "offline-artifact-validation",
    title: "Fabric mod metadata and JAR validation",
    matches: ["fabric.mod.json schemaVersion 1", "JAR paths", "referenced files"],
    lookup: "fabric validate-mod <file.jar>",
    mcpTool: "validate_fabric_mod",
    reason: "Check Fabric Loader v1 metadata and file references. Use the CLI for binary JARs.",
  },
  mixin: {
    domain: "minecraft",
    surface: "mixin-config-validator",
    kind: "offline-validator",
    title: "Validate a Mixin configuration",
    matches: ["Mixin config JSON", "optional archive entries"],
    lookup: "minecraft validate-mixin-config <config.json>",
    mcpTool: "validate_mixin_config",
    reason:
      "Check Mixin configuration and optional entry evidence without claiming runtime application.",
  },
  "server-properties": {
    domain: "minecraft",
    surface: "server-properties-tools",
    kind: "bounded-validator",
    title: "Validate a Java Edition server.properties file",
    matches: [
      "Java Properties syntax",
      "duplicate last-wins evidence",
      "RCON and resource-pack correlations",
    ],
    lookup: "server validate-properties server.properties --version <version>",
    mcpTool: "validate_server_properties",
    reason:
      "Check Java properties syntax, duplicate keys and supported value rules without returning values.",
  },
  "access-list": {
    domain: "minecraft",
    surface: "server-access-list-tools",
    kind: "offline-validator",
    title: "Validate vanilla server access-list JSON",
    matches: [
      "whitelist.json and ops.json",
      "banned-players.json and banned-ips.json",
      "privacy-preserving offline validation",
    ],
    lookup:
      "minecraft validate-access-list <file> [--kind whitelist|ops|banned-players|banned-ips]",
    mcpTool: "validate_server_access_list",
    reason:
      "Validate a vanilla server access-list JSON file offline without returning identities or ban text.",
  },
} satisfies Record<string, ValidationLookup>;

export type ValidationTarget = keyof typeof validators;
export const validationTargets = Object.freeze(Object.keys(validators) as ValidationTarget[]);

const descriptors = new Map<string, ValidationTarget>([
  ["plugin.yml", "paper-jar"],
  ["paper-plugin.yml", "paper-jar"],
  ["fabric.mod.json", "fabric-jar"],
  ["velocity-plugin.json", "velocity-jar"],
  ["server.properties", "server-properties"],
]);

// An empty list means an ambiguous or conflicting file. Only undefined permits prose matching.
export function fileValidationTargets(
  query: string,
  domain?: DomainIdData,
): ValidationTarget[] | undefined {
  // Accept spaces after the first path separator. A sentence ending with a file
  // name is still a search. This never reads the path.
  if (/\s/.test(query) && !/^[^\s\\/]*[\\/]/.test(query)) return;
  const file = query.split(/[\\/]/).at(-1)?.toLowerCase();
  if (!file) return;
  if (file.endsWith(".jar")) return domain === "paper-plugin" ? ["paper-jar"] : [];
  if (file === "pack.mcmeta") {
    return domain === "datapack" || domain === "resourcepack" ? [domain] : [];
  }
  let target = descriptors.get(file);
  if (inferServerAccessListKind(file)) target = "access-list";
  if (/(?:^|\.)mixins?\.json$/.test(file)) target = "mixin";
  if (target) return !domain || validators[target].domain === domain ? [target] : [];
}

export function parseValidationTarget(value: unknown): ValidationTarget {
  if (typeof value !== "string" || !Object.hasOwn(validators, value)) {
    throw new Error(`validationTarget must be one of ${validationTargets.join(", ")}`);
  }
  return value as ValidationTarget;
}

export function validationLookup(
  target: ValidationTarget,
  version: string,
  domain?: DomainIdData,
): ValidationLookup {
  const entry = validators[parseValidationTarget(target)];
  if (domain && entry.domain !== domain) {
    throw new Error(`validationTarget ${target} is incompatible with domain ${domain}`);
  }
  return {
    ...entry,
    matches: [...entry.matches],
    lookup: entry.lookup.replace("<version>", version),
  };
}
