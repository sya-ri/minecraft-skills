import { resolve } from "node:path";
import { listCliCommands, listDomains } from "@minecraft-skills/catalog";
import { describe, expect, it } from "vitest";
import { requireSkillMetadata } from "./cli.js";

// The root test script runs the full repository scan once through the built CLI.
function skillIssues(commands: ReadonlySet<string>): string[] {
  const root = resolve(import.meta.dirname, "../../..");
  const messages: string[] = [];
  for (const domain of listDomains()) {
    requireSkillMetadata(root, domain, commands, messages);
  }
  return messages;
}

describe("maintainer skill validation", () => {
  it("accepts the shipped instructions and references", () => {
    expect(skillIssues(new Set(listCliCommands()))).toEqual([]);
  });

  it("identifies the skill and line when an example calls a removed command", () => {
    const commands = new Set(listCliCommands());
    commands.delete("datapack validate-project");
    expect(skillIssues(commands)).toContainEqual(
      expect.stringMatching(/^skills\/minecraft-datapacks\/SKILL\.md:\d+ \[skill\.cli-command\]/),
    );
  });
});
