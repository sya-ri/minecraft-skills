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

// Bundle the registered names so the offline linter needs no running MCP server.
declare const __MCP_TOOL_NAMES__: readonly string[];
const mcpTools = new Set(__MCP_TOOL_NAMES__);

function hasNonCliReference(line: string, fenced: boolean): boolean {
  // CLI arguments can be arbitrary search strings, identifiers and file paths.
  if (fenced && /^\s*minecraft-skills\s/iu.test(line)) return false;
  if (/^\s*\$\s+minecraft-skills\s/iu.test(line)) return false;
  const prose = line.replace(/`\s*(?:\$\s+)?minecraft-skills\s+[^`]*`/giu, " ");
  if (/@minecraft-skills\/(?:catalog|mcp)\b/iu.test(prose)) return true;
  for (const [token] of prose.matchAll(/(?<![\w./\\:-])[a-z][a-z0-9_]*(?![\w/\\-]|[.:]\w)/giu)) {
    if (token.toLowerCase() === "mcp" || mcpTools.has(token)) return true;
  }
  return false;
}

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
  // Only examine code and shell prompts. Keep complete tokens until the
  // registered command ends, then leave the arguments in any language alone.
  const examples: string[] = line.match(/`[^`]+`/gu) ?? [];
  if (fenced || /^\s*\$\s/u.test(line)) examples.push(line);
  for (const example of examples) {
    const words = /^`?\s*(?:\$\s+)?minecraft-skills\s+([^`]+)/iu.exec(example)?.[1]?.trim();
    if (!words || words.startsWith("-")) continue;
    let command = "";
    for (const word of words.split(/\s+/)) {
      command = command ? `${command} ${word}` : word;
      if (!groups.has(command)) break;
    }
    if (!commands.has(command)) return true;
  }
  return false;
}

let referenceWords: Intl.Segmenter | undefined;

function hasMissingReference(
  path: string,
  line: string,
  references: SkillInput["references"],
): boolean {
  function missing(relative: string, link: boolean): boolean {
    const target = link ? posix.join(posix.dirname(path), relative) : posix.normalize(relative);
    const inside = target.startsWith("references/");
    if (link && !inside && target !== skillPath) return true;
    if (inside && !Object.hasOwn(references, target)) return true;
    return !inside && /^(?:\.{1,2}\/)*references\//.test(relative);
  }

  // Markdown destinations are file-relative. An inline code span names a
  // skill-relative path. Their delimiters also allow spaces and punctuation.
  const explicit = /(?:\[[^[\]]*)?\]\(\s*(?:<([^<>]+)>|([^\s)]+))|`([^`]+)`/gu;
  for (const [, angle, destination, code] of line.matchAll(explicit)) {
    const link = angle ?? destination;
    const relative = (link ?? code)?.trim().split(/[?#]/u, 1)[0];
    if (!relative?.endsWith(".md") || /^(?:[\w+.-]+:|\/\/)/u.test(relative)) continue;
    if (missing(relative, !!link)) return true;
  }

  // In prose, recognize the literal directory and extension rather than
  // requiring surrounding whitespace or a list of sentence punctuation.
  const prose = line.replace(explicit, " ").replace(/:\/\/[^\s<>]+/gu, " ");
  if (!prose.includes("references/")) return false;
  referenceWords ??= new Intl.Segmenter("und", { granularity: "word" });
  const words = referenceWords.segment(prose);
  const bare =
    /(?<![./\\=-])(?:\.{1,2}\/)*references\/[\p{L}\p{M}\p{N}\p{S}_./-]+?\.md(?![/-]|\.[\p{L}\p{N}_])/gu;
  for (const match of prose.matchAll(bare)) {
    const relative = match[0];
    const end = match.index + relative.length;
    if (words.containing(match.index)?.index !== match.index) continue;
    if (end < prose.length && words.containing(end)?.index !== end) continue;
    if (missing(relative, false)) return true;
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
      if (/^\s*(?:`{3}|~~~)/.test(line)) fenced = !fenced;
      if (hasNonCliReference(line, fenced)) {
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
