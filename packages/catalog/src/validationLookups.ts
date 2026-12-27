import type { DomainIdData } from "./schemas.js";

type ValidationLookup = {
  domain: DomainIdData | "minecraft";
  lookup: string;
  mcpTool: string;
  reason: string;
};

// Callers select an ID. Only registry entries supply command templates and MCP names.
const validators = {
  datapack: {
    domain: "datapack",
    lookup: "datapack validate-project <version> <directory>",
    mcpTool: "validate_datapack_project",
    reason: "Validate a complete datapack directory, including local and vanilla references.",
  },
  resourcepack: {
    domain: "resourcepack",
    lookup: "resourcepack validate-project <version> <directory>",
    mcpTool: "validate_resourcepack_project",
    reason: "Check project metadata and supported asset references without assuming rendering.",
  },
  translations: {
    domain: "resourcepack",
    lookup:
      "resourcepack validate-translations <version> <files...> --pack-root <root> --reference-locale <source> --required-locale <target>",
    mcpTool: "validate_resourcepack_translations",
    reason: "Supply both locales and their language files to check missing keys and placeholders.",
  },
  png: {
    domain: "resourcepack",
    lookup: "resourcepack validate-png <file>",
    mcpTool: "validate_resourcepack_png",
    reason: "Validate the structure and checksums of one complete PNG.",
  },
  "png-alpha": {
    domain: "resourcepack",
    lookup: "resourcepack inspect-png-alpha <file>",
    mcpTool: "inspect_resourcepack_png_alpha_bounds",
    reason: "Measure nonzero-alpha bounds and transparent margins in one static PNG.",
  },
  "paper-jar": {
    domain: "paper-plugin",
    lookup: "plugin paper validate-jar <file.jar>",
    mcpTool: "validate_paper_plugin_jar",
    reason: "Check Paper/Bukkit descriptors and archive entries. Use the CLI for binary JARs.",
  },
  "velocity-jar": {
    domain: "minecraft",
    lookup: "plugin velocity validate-jar <file.jar>",
    mcpTool: "validate_velocity_plugin_jar",
    reason:
      "Check Velocity descriptors and archive metadata. Use the CLI for JAR and classfile evidence.",
  },
  "fabric-jar": {
    domain: "minecraft",
    lookup: "fabric validate-mod <file.jar>",
    mcpTool: "validate_fabric_mod",
    reason: "Check Fabric Loader v1 metadata and file references. Use the CLI for binary JARs.",
  },
  mixin: {
    domain: "minecraft",
    lookup: "minecraft validate-mixin-config <config.json>",
    mcpTool: "validate_mixin_config",
    reason:
      "Check Mixin configuration and optional entry evidence without claiming runtime application.",
  },
  "server-properties": {
    domain: "minecraft",
    lookup: "server validate-properties server.properties --version <version>",
    mcpTool: "validate_server_properties",
    reason:
      "Check Java properties syntax, duplicate keys and supported value rules without returning values.",
  },
  "access-list": {
    domain: "minecraft",
    lookup:
      "minecraft validate-access-list <file> [--kind whitelist|ops|banned-players|banned-ips]",
    mcpTool: "validate_server_access_list",
    reason:
      "Validate a vanilla server access-list JSON file offline without returning identities or ban text.",
  },
} satisfies Record<string, ValidationLookup>;

export type ValidationTarget = keyof typeof validators;
export const validationTargets = Object.freeze(Object.keys(validators) as ValidationTarget[]);

export function validationLookup(
  target: ValidationTarget,
  version: string,
  domain?: DomainIdData,
): ValidationLookup {
  const entry = validators[target];
  if (domain !== undefined && entry.domain !== domain) {
    throw new Error(`validationTarget ${target} is incompatible with domain ${domain}`);
  }
  return {
    ...entry,
    lookup: entry.lookup.replace("<version>", version),
  };
}
