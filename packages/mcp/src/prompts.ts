import type { GetPromptResult, Prompt } from "@modelcontextprotocol/sdk/types.js";

export const searchGuidance =
  "Use literal search terms. Preserve namespace IDs, paths, project titles and content literals in any language.";

export const operationGuidance =
  "For validation, call the matching tool directly with the supplied data or use the CLI for files on disk. Specify domain for pack.mcmeta. If the pack type is unclear, ask. Use get_pack_migration_plan with domain, from and to for pack migrations. For Modrinth compatibility, pass projects and any gameVersion or loader constraints to resolve_modrinth_compatibility. Use search_all for text searches.";

const promptArguments = [
  {
    name: "target_version",
    description: "Minecraft Java version to target, such as 1.21.11 or 26.2.",
    required: false,
  },
  {
    name: "task",
    description: "Short description of the datapack, resourcepack, or plugin task.",
    required: false,
  },
] satisfies Prompt["arguments"];

const domains = [
  {
    skill: "minecraft-datapacks",
    title: "Use Minecraft Datapack Skill",
    description: "Start version-aware Minecraft Java datapack authoring assistance.",
    checks: [
      "Use validate_datapack_project for a pack's relative file paths and contents. Use validate_pack_files for individual files.",
      "Use search_commands for executable paths or get_command_details for arguments. Use search_datapack_schema for observed JSON shapes. For migrations, compare_commands and compare_datapack_schema cover different changes.",
    ],
  },
  {
    skill: "minecraft-resourcepacks",
    title: "Use Minecraft Resourcepack Skill",
    description: "Start version-aware Minecraft Java resource pack authoring assistance.",
    checks: [
      "Use validate_resourcepack_project for relative file paths and contents, including matching PNG bytes and texture metadata. For mod resources set embeddedAssets=true. Use validate_resourcepack_translations with referenceLocale and requiredLocales for locale parity.",
      "Use search_vanilla_paths or search_resourcepack_models to resolve assets, compare_vanilla_paths for migrations and inspect_resourcepack_png_alpha_bounds for visible bounds. Rendering requires a client check.",
    ],
  },
  {
    skill: "minecraft-paper-plugins",
    title: "Use Minecraft Paper Plugin Skill",
    description: "Start version-aware Paper plugin authoring assistance.",
    checks: [
      "Use validate_paper_plugin_jar for descriptor text and archive entry metadata. Only the CLI checks a local binary JAR. Inspect warnings even when valid is true.",
      "Use get_paper_api_reference for the target, search_paper_members for a qualified type, get_paper_member_details for a specific indexed overload and search_paper_events for listener candidates. Confirm behavior in the matching contract and check ownership on Folia.",
    ],
  },
];

const promptName = (skill: string) => `use_${skill.replaceAll("-", "_")}`;

export const prompts: Prompt[] = domains.map(({ skill, title, description }) => ({
  name: promptName(skill),
  title,
  description,
  arguments: promptArguments,
}));

export function getMinecraftSkillsPrompt(
  name: string,
  args: Record<string, string> | undefined,
): GetPromptResult {
  const definition = domains.find(({ skill }) => promptName(skill) === name);
  if (!definition) throw new Error(`Unknown prompt: ${name}`);

  const text = [
    definition.description,
    args?.target_version && `Target version: ${args.target_version}`,
    args?.task && `Task: ${args.task}`,
    `Skill reference for detailed guidance: minecraft-skills://skills/${definition.skill}/SKILL.md`,
    "Use the requested version or the project's pinned target. State any assumption. Avoid repeating the same check through the CLI.",
    ...definition.checks,
    operationGuidance,
    `Search only when needed. Use search_catalog or search_authoring_scenarios with query, domain and limit=3. ${searchGuidance} Reply in the user's requested language.`,
    "Use get_authoring_recipe for one procedure. For a scenario, get_authoring_plan includes preflight and evidence only when you pass version.",
    "Check coverage before claiming compatibility. Use get_data_manifest for missing optional data and fetch_data only when needed and permitted. Prefer official sources. Do not fetch, summarize or cite Minecraft Wiki pages.",
    "Report what you verified, any incomplete checks and what still requires a runtime test.",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    description: definition.description,
    messages: [{ role: "user", content: { type: "text", text } }],
  };
}
