import { describe, expect, it } from "vitest";
import { lintSkill } from "./skill.js";

const agentYaml = [
  "interface:",
  "  display_name: 'Data packs'",
  "  short_description: Review Java Edition data packs",
  "  default_prompt: Use $minecraft-datapacks.",
].join("\n");
const base = {
  name: "minecraft-datapacks",
  markdown: "---\nname: minecraft-datapacks\ndescription: Check Java packs\n---\n",
  agentYaml,
  references: {},
};
const cliCommands = new Set([
  "domain",
  "domain show",
  "plugin paper api",
  "datapack validate-project",
]);

describe("distributed skill metadata", () => {
  it("reads YAML scalars, folded text, a BOM and CRLF without relying on key order", () => {
    const markdown =
      "\uFEFF---\r\ndescription: >\r\n  Check: a data pack\r\nname: 'minecraft-datapacks'\r\n---";
    expect(lintSkill({ ...base, markdown })).toEqual([]);
  });

  it.each([
    "# Missing frontmatter",
    base.markdown.replace(/\n---\n$/, "\n----\n"),
    base.markdown.replace("description:", "name: other\ndescription:"),
    base.markdown.replace("Check Java packs", "[sensitive-fixture"),
    base.markdown.replace("Check Java packs", "!unknown sensitive-fixture"),
    "---\nname: &anchor minecraft-datapacks\ndescription: *anchor\n---",
    base.markdown.replace("Check Java packs", "x".repeat(20_000)),
  ])("rejects malformed or unsafe frontmatter without echoing it", (markdown) => {
    const diagnostics = lintSkill({ ...base, markdown });
    expect(diagnostics).toMatchObject([
      { code: "skill.frontmatter", severity: "error", path: "SKILL.md" },
    ]);
    expect(JSON.stringify(diagnostics)).not.toContain("sensitive-fixture");
  });

  it("checks the exact directory name, a nonblank description and only the allowed keys", () => {
    const markdown = "---\nname: minecraft-datapacks-extra\ndescription: '  '\nother: true\n---";
    expect(lintSkill({ ...base, markdown }).map((d) => d.code)).toEqual([
      "skill.frontmatter-keys",
      "skill.name",
      "skill.description",
    ]);
  });

  it("requires the agent file", () => {
    const { name, markdown, references } = base;
    expect(lintSkill({ name, markdown, references })).toMatchObject([
      { code: "skill.agent", path: "agents/openai.yaml" },
    ]);
  });

  it.each([
    agentYaml.replace("interface:", "unrelated:"),
    `${agentYaml}\n  display_name: duplicate`,
    `${agentYaml}\n---\ninterface: {}`,
    `${agentYaml}\nx: &a [*a, *a]`,
  ])("requires one valid agent mapping with no aliases or duplicate keys", (contents) => {
    expect(lintSkill({ ...base, agentYaml: contents })).toMatchObject([{ code: "skill.agent" }]);
  });

  it("validates interface fields and an exact skill mention", () => {
    const contents =
      "interface:\n  display_name: false\n  short_description: Short\n  default_prompt: Use $minecraft-datapacks-old";
    expect(lintSkill({ ...base, agentYaml: contents }).map((d) => d.code)).toEqual([
      "skill.display-name",
      "skill.short-description",
      "skill.default-prompt",
    ]);
  });
  it.each([24, 25, 64, 65])("checks a short description of length %i", (length) => {
    const contents = agentYaml.replace("Review Java Edition data packs", "🧱".repeat(length));
    expect(lintSkill({ ...base, agentYaml: contents })).toHaveLength(
      length < 25 || length > 64 ? 1 : 0,
    );
  });
});

describe("distributed skill guidance", () => {
  it("resolves Markdown links and inline references without mistaking web links for local paths", () => {
    const markdown =
      base.markdown +
      [
        "Read [notes](./references/versioning.md#section) and `references/versioning.md`.",
        "[External](https://example.invalid/references/missing.md)",
        "Read `references/missing.md`.",
        "[Outside](references/../outside.md)",
      ].join("\r\n");
    const references = { "references/versioning.md": "# Section" };
    expect(lintSkill({ ...base, markdown, references })).toMatchObject([
      { code: "skill.reference", path: "SKILL.md", line: 7 },
      { code: "skill.reference", path: "SKILL.md", line: 8 },
    ]);
  });

  it("resolves sibling links from reference files and reports each broken line once", () => {
    const references = {
      "references/notes.md": [
        "[Example](./café.md#example) and `references/café.md`",
        "[Skill](../SKILL.md)",
        "[Missing](./missing.md) and [another](missing-too.md)",
      ].join("\n"),
      "references/café.md": "# Example",
    };
    expect(lintSkill({ ...base, references })).toMatchObject([
      { code: "skill.reference", path: "references/notes.md", line: 3 },
    ]);
  });

  it("checks explicit latestJava pins independently of surrounding prose", () => {
    const references = {
      "references/versioning.md": [
        "- `latestJava=26.2`",
        "- `latestJava=26.4`",
        "Latest Java release: `26.2`",
        "Example version: 1.21.1",
        "Versión `latestJava=26.4` → `latestJava=26.3`",
      ].join("\n"),
    };
    expect(lintSkill({ ...base, references })).toEqual([]);
    expect(lintSkill({ ...base, references, latestJava: "26.4" })).toMatchObject([
      { code: "skill.latest-java", path: "references/versioning.md", line: 1 },
      { code: "skill.latest-java", path: "references/versioning.md", line: 5 },
    ]);
  });

  it("keeps CLI-only guidance in the skill and references", () => {
    const markdown = `${base.markdown}Use the MCP server.\nDo not rely on a package API.`;
    const references = {
      "references/notes.md":
        "@minecraft-skills/mcp\n`get_version`\n`validate_datapack_project`\n@minecraft-skills/catalog",
    };
    const diagnostics = lintSkill({ ...base, markdown, references });
    expect(diagnostics).toHaveLength(5);
    expect(diagnostics.every((d) => d.code === "skill.cli-only")).toBe(true);
  });

  it("checks explicit CLI examples, including groups with an internal flat alias", () => {
    const markdown =
      base.markdown +
      [
        "minecraft-skills provides a CLI. Use `minecraft-skills` or `minecraft-skills --help`.",
        "`minecraft-skills plugin paper api 26.4` and `minecraft-skills domain show paper-plugin`",
        "`minecraft-skills domain paper-plugin`",
        "```sh",
        "minecraft-skills datapack validate-project 26.4 .",
        "minecraft-skills plugin paper unknown sensitive-fixture",
        "```",
        "$ minecraft-skills unknown",
      ].join("\n");
    const references = { "references/notes.md": "Run `minecraft-skills datapack typo <version>`." };
    expect(lintSkill({ ...base, markdown, references })).toEqual([]);
    const diagnostics = lintSkill({ ...base, markdown, references, cliCommands });
    expect(diagnostics).toMatchObject([
      { code: "skill.cli-command", path: "SKILL.md", line: 7 },
      { code: "skill.cli-command", path: "SKILL.md", line: 10 },
      { code: "skill.cli-command", path: "SKILL.md", line: 12 },
      { code: "skill.cli-command", path: "references/notes.md", line: 1 },
    ]);
    expect(JSON.stringify(diagnostics)).not.toContain("sensitive-fixture");
  });
});
