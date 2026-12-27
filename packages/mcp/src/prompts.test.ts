import { listDomains, listSkills } from "@minecraft-skills/catalog";
import { describe, expect, it } from "vitest";
import { getMinecraftSkillsPrompt, prompts } from "./prompts.js";
import { listMinecraftSkillsTools } from "./tools.js";

function textFromPrompt(name: string): string {
  const result = getMinecraftSkillsPrompt(name, {
    target_version: "26.2",
    task: "check migration",
  });
  return result.messages[0]?.content.type === "text" ? result.messages[0].content.text : "";
}

describe("MCP prompts", () => {
  it("exposes domain prompts", () => {
    expect(prompts.map((prompt) => prompt.name)).toEqual([
      "use_minecraft_datapacks",
      "use_minecraft_resourcepacks",
      "use_minecraft_paper_plugins",
    ]);
    expect(
      prompts.every((prompt) => prompt.arguments?.some((arg) => arg.name === "target_version")),
    ).toBe(true);
  });

  it("keeps prompts aligned with catalog skills", () => {
    const skills = listSkills();
    expect(prompts).toHaveLength(listDomains().length);

    for (const skill of skills) {
      const promptName = `use_${skill.name.replace("minecraft-", "minecraft_").replaceAll("-", "_")}`;
      expect(prompts.map((prompt) => prompt.name)).toContain(promptName);
      expect(textFromPrompt(promptName)).toContain(
        `minecraft-skills://skills/${skill.name}/SKILL.md`,
      );
    }
  });

  it("guides callers to use exact targets and preserve technical inputs", () => {
    for (const prompt of prompts) {
      const text = textFromPrompt(prompt.name);
      expect(text).toContain("Call a known tool directly");
      expect(text).toContain("suggest_minecraft_lookups with the validationTarget ID");
      expect(text).toContain("get_pack_migration_plan with domain, from and to");
      expect(text).toContain(
        "projects and any gameVersion or loader constraints to resolve_modrinth_compatibility",
      );
      expect(text).toContain("namespace IDs, paths, project titles and content literals");
      expect(text).not.toContain("compact=true");
      expect(text).toContain("the user's requested language");
    }
  });

  it.each([
    ["use_minecraft_datapacks", "validate_datapack_project"],
    ["use_minecraft_resourcepacks", "validate_resourcepack_project"],
    ["use_minecraft_paper_plugins", "validate_paper_plugin_jar"],
  ])("routes %s to registered tools and preserves literal inputs", (name, validator) => {
    const task = "Check demo:jump at assets/example/café.json";
    const result = getMinecraftSkillsPrompt(name, { target_version: "1.21.11", task });
    const content = result.messages[0]?.content;
    const text = content?.type === "text" ? content.text : "";
    const names = new Set(listMinecraftSkillsTools().map((tool) => tool.name));
    const references = text.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? [];
    expect(references).toContain(validator);
    expect(references).toContain("suggest_minecraft_lookups");
    expect(references.filter((tool) => !names.has(tool))).toEqual([]);
    expect(references.some((tool) => tool.startsWith("list_"))).toBe(false);
    expect(text).toContain("1.21.11");
    expect(text).toContain(task);
  });

  it("rejects unknown prompts", () => {
    expect(() => getMinecraftSkillsPrompt("missing", {})).toThrow("Unknown prompt: missing");
  });
});
