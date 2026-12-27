import { posix } from "node:path";
import { parseDocument } from "yaml";

export type SkillDiagnostic = {
  severity: "error" | "warning";
  code: string;
  path: string;
  message: string;
  line?: number;
};

export type SkillInput = {
  name: string;
  markdown: string;
  agentYaml?: string;
  references: Readonly<Record<string, string>>;
  cliCommands?: ReadonlySet<string>;
  latestJava?: string;
};

const skillPath = "SKILL.md";
const agentPath = "agents/openai.yaml";

// Only the small metadata blocks are YAML. Never expand aliases or report parser
// excerpts, which can contain arbitrary text from a contributor's file.
function metadata(source?: string): Map<string, unknown> | undefined {
  if (!source || source.length > 16_384) return;
  try {
    const doc = parseDocument(source, {
      prettyErrors: false,
      stringKeys: true,
      uniqueKeys: true,
      merge: false,
      resolveKnownTags: false,
    });
    if (doc.errors.length || doc.warnings.length) return;
    const data: unknown = doc.toJS({ mapAsMap: true, maxAliasCount: 0 });
    return data instanceof Map ? data : undefined;
  } catch {
    return;
  }
}

function checkMetadata(input: SkillInput, lines: string[], errors: SkillDiagnostic[]): void {
  const end = lines.indexOf("---", 1);
  const front =
    lines[0] === "---" && end > 0 ? metadata(lines.slice(1, end).join("\n")) : undefined;
  const fail = (path: string, code: string, message: string) =>
    errors.push({ path, code, message, severity: "error" });

  if (!front) {
    fail(
      skillPath,
      "skill.frontmatter",
      "Start with a YAML mapping delimited by --- lines. Use unique keys and no aliases.",
    );
  } else {
    if ([...front.keys()].some((key) => key !== "name" && key !== "description")) {
      fail(
        skillPath,
        "skill.frontmatter-keys",
        "Only name and description belong in skill frontmatter.",
      );
    }
    if (front.get("name") !== input.name) {
      fail(skillPath, "skill.name", "The skill name must match its directory.");
    }
    const description = front.get("description");
    if (typeof description !== "string" || !description.trim()) {
      fail(skillPath, "skill.description", "Provide a nonempty description string.");
    }
  }

  const fields = metadata(input.agentYaml)?.get("interface");
  if (!(fields instanceof Map)) {
    fail(
      agentPath,
      "skill.agent",
      "Provide an interface mapping in agents/openai.yaml. Use unique keys and no aliases.",
    );
    return;
  }
  const display = fields.get("display_name");
  const short = fields.get("short_description");
  const prompt = fields.get("default_prompt");
  if (typeof display !== "string" || !display.trim()) {
    fail(agentPath, "skill.display-name", "Provide a nonempty interface.display_name string.");
  }
  const length = typeof short === "string" ? [...short.trim()].length : 0;
  if (length < 25 || length > 64) {
    fail(
      agentPath,
      "skill.short-description",
      "Use 25–64 characters for interface.short_description.",
    );
  }
  if (typeof prompt !== "string" || !prompt.match(/\$[\w-]+/g)?.includes(`$${input.name}`)) {
    fail(
      agentPath,
      "skill.default-prompt",
      "Mention the exact $skill-name in interface.default_prompt.",
    );
  }
}

const nonCli =
  /\bmcp\b|@minecraft-skills\/(?:catalog|mcp)\b|\b(?:get|list|search|compare|validate|inspect|analyze|suggest)_[a-z_]+\b/i;

// The public list can include both a group name and its subcommands. Prefer
// the latter to keep an internal alias such as "domain" from hiding a typo.
function commandGroups(commands?: ReadonlySet<string>): Set<string> {
  const groups = new Set<string>();
  for (const command of commands ?? []) {
    const words = command.split(" ");
    while (words.length > 1) {
      words.pop();
      groups.add(words.join(" "));
    }
  }
  return groups;
}

function hasUnknownCommand(
  line: string,
  fenced: boolean,
  commands: ReadonlySet<string>,
  groups: ReadonlySet<string>,
): boolean {
  // Ignore prose about the executable. Check inline code and shell examples.
  const examples = /(^|`)\s*(\$\s+)?minecraft-skills\s+([a-z][\w-]*(?:\s+[a-z][\w-]*)*)/gi;
  for (const [, backtick, prompt, words] of line.matchAll(examples)) {
    if (!words || !(fenced || backtick || prompt)) continue;
    let command = "";
    for (const word of words.split(/\s+/)) {
      command = command ? `${command} ${word}` : word;
      if (!groups.has(command)) break;
    }
    if (!commands.has(command)) return true;
  }
  return false;
}

function hasMissingReference(
  path: string,
  line: string,
  references: SkillInput["references"],
): boolean {
  const links = /(^|\]\(<?|[\s(`<])([\p{L}\p{N}_./-]+\.md)(?=$|[\s)`>#?.,;:])/gu;
  for (const [, prefix, relative] of line.matchAll(links)) {
    if (!relative) continue;
    // Markdown links are relative to their containing file. Inline
    // references/... paths in the instructions are skill-relative.
    const link = prefix?.startsWith("](");
    const target = link ? posix.join(posix.dirname(path), relative) : posix.normalize(relative);
    const inside = target.startsWith("references/");
    if (link && !inside && target !== skillPath) return true;
    if (inside && !Object.hasOwn(references, target)) return true;
    if (!inside && /^(?:\.{1,2}\/)*references\//.test(relative)) return true;
  }
  return false;
}

/** Lint one distributed Minecraft Skills directory. Reference keys are skill-relative paths. */
export function lintSkill(input: SkillInput): SkillDiagnostic[] {
  const errors: SkillDiagnostic[] = [];
  const lines = input.markdown.replace(/^\uFEFF/, "").split(/\r?\n/);
  checkMetadata(input, lines, errors);
  const groups = commandGroups(input.cliCommands);

  function checkText(path: string, text: string[]): void {
    let fenced = false;
    for (const [index, line] of text.entries()) {
      const fail = (code: string, message: string) =>
        errors.push({ path, line: index + 1, code, message, severity: "error" });
      if (nonCli.test(line)) {
        fail("skill.cli-only", "Document the public CLI entrypoint in distributed skill files.");
      }
      // A version in a heading or historical example is not a declaration of the latest release.
      if (
        input.latestJava &&
        [...line.matchAll(/`latestJava=([^`\s]+)`/g)].some(
          ([, release]) => release !== input.latestJava,
        )
      ) {
        fail("skill.latest-java", "Update the latestJava pin or use the catalog lookup.");
      }

      if (hasMissingReference(path, line, input.references)) {
        fail(
          "skill.reference",
          "The local Markdown reference must resolve inside the skill's references directory.",
        );
      }

      if (!input.cliCommands) continue;
      if (/^\s*(?:`{3}|~~~)/.test(line)) fenced = !fenced;
      if (hasUnknownCommand(line, fenced, input.cliCommands, groups)) {
        fail("skill.cli-command", "Use a registered minecraft-skills command in this example.");
      }
    }
  }

  checkText(skillPath, lines);
  for (const [path, text] of Object.entries(input.references)) {
    checkText(path, text.split(/\r?\n/));
  }
  return errors;
}
