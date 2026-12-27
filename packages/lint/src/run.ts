import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import {
  UnsupportedVersionError,
  velocityPluginJarValidationLimits,
} from "@minecraft-skills/catalog";
import {
  parseRecipeExpectation,
  parseResourcepackProjectLimits,
  resourcepackProjectLimitOptions,
  UsageError,
} from "./files.js";
import {
  type LintDiagnostic,
  type LintPolicy,
  type LintReport,
  type LintTarget,
  lint,
  lintExitCode,
} from "./index.js";
import { ProjectScanLimitError } from "./projectFiles.js";

const help = `Usage
  minecraft-skills-lint datapack <root> --version <java-edition> [--allow-merged-namespace-dependencies] [--expect-recipe <recipe>=<item>,<count>]...
  minecraft-skills-lint resourcepack|assets <root> --version <java-edition> [--reference-locale <locale>] [--required-locale <locale>]...
      [--max-text-bytes n] [--max-content-nodes n] [--max-model-graph-operations n]
  minecraft-skills-lint paper-jar|fabric-jar <file.jar>
  minecraft-skills-lint velocity-jar <file.jar> [--target-java <release>]
  minecraft-skills-lint mixin <config.json>
  minecraft-skills-lint server-properties <file.properties>
  minecraft-skills-lint skill <directory>

Use --expect-recipe for a fixed output, e.g. demo:arrows=minecraft:spectral_arrow,4.
Use assets for a mod's resource root containing assets/ without pack.mcmeta.
Project limits set aggregate text, JSON node and model graph budgets independently.
Locale comparison requires a different --required-locale. The default reference is en_us.
Use --fail-on-warning to reject missing translations. Server properties cover a stable
subset and always remain incomplete. Static checks cannot demonstrate runtime behavior.

Options for all targets
  --format text|json|github    Default is text
  --fail-on-warning            Fail on warnings as well as errors
  --require-complete           Fail when the validator reports incomplete coverage
Exit codes
  0 passed policy    1 findings failed policy    2 usage or input failure`;

function parse(args: string[]) {
  const { values, positionals, tokens } = parseArgs({
    args,
    allowPositionals: true,
    tokens: true,
    options: {
      format: { type: "string" },
      version: { type: "string" },
      "reference-locale": { type: "string" },
      "required-locale": { type: "string", multiple: true },
      ...resourcepackProjectLimitOptions,
      "expect-recipe": { type: "string", multiple: true },
      "target-java": { type: "string" },
      "allow-merged-namespace-dependencies": { type: "boolean" },
      "fail-on-warning": { type: "boolean" },
      "require-complete": { type: "boolean" },
    },
  });
  const seen = new Set<string>();
  for (const token of tokens) {
    if (token.kind !== "option") continue;
    if (seen.has(token.name) && token.name !== "required-locale" && token.name !== "expect-recipe")
      throw new UsageError("Repeated option.");
    seen.add(token.name);
  }
  const [kind, path, ...extra] = positionals;
  if (!path || extra.length) throw new UsageError("Supply one target kind and one path.");
  const format = values.format ?? "text";
  if (format !== "text" && format !== "json" && format !== "github")
    throw new UsageError("Unknown output format.");
  const version = values.version;
  const referenceLocale = values["reference-locale"];
  const requiredLocales = values["required-locale"];
  const java = values["target-java"];
  if (seen.has("version") && kind !== "datapack" && kind !== "resourcepack" && kind !== "assets") {
    throw new UsageError("--version applies only to pack and asset checks.");
  }
  if (seen.has("allow-merged-namespace-dependencies") && kind !== "datapack")
    throw new UsageError("--allow-merged-namespace-dependencies requires a datapack.");
  const expectations = values["expect-recipe"];
  if (expectations && kind !== "datapack")
    throw new UsageError("--expect-recipe requires a datapack.");
  const limits = parseResourcepackProjectLimits((name) => values[name]);
  if (Object.keys(limits).length && kind !== "resourcepack" && kind !== "assets")
    throw new UsageError("Resource pack limits require resourcepack or assets.");
  if (seen.has("target-java") && kind !== "velocity-jar")
    throw new UsageError("--target-java requires velocity-jar.");
  if (referenceLocale !== undefined || requiredLocales) {
    if (kind !== "resourcepack" && kind !== "assets")
      throw new UsageError("Locale checks require resourcepack or assets.");
    if (
      [...(requiredLocales ?? []), referenceLocale ?? "en_us"].some(
        (locale) => !/^[a-z0-9_]{1,64}$/.test(locale),
      )
    )
      throw new UsageError("Invalid locale.");
    if (!requiredLocales?.some((locale) => locale !== (referenceLocale ?? "en_us"))) {
      throw new UsageError("Provide a different --required-locale for comparison.");
    }
  }
  let target: LintTarget;
  switch (kind) {
    case "datapack":
    case "resourcepack":
    case "assets":
      if (!version) throw new UsageError("Supply --version for pack checks.");
      target =
        kind === "datapack"
          ? {
              kind,
              path,
              version,
              ...(expectations
                ? { expectedRecipeResults: expectations.map(parseRecipeExpectation) }
                : {}),
              allowMergedNamespaceDependencies:
                values["allow-merged-namespace-dependencies"] ?? false,
            }
          : {
              kind,
              path,
              version,
              limits,
              ...(referenceLocale ? { referenceLocale } : {}),
              ...(requiredLocales ? { requiredLocales } : {}),
            };
      break;
    case "paper-jar":
    case "fabric-jar":
    case "server-properties":
    case "mixin":
    case "skill":
      target = { kind, path };
      break;
    case "velocity-jar": {
      const { minTargetJavaRelease, maxTargetJavaRelease } = velocityPluginJarValidationLimits;
      if (
        java !== undefined &&
        (!/^\d+$/.test(java) ||
          Number(java) < minTargetJavaRelease ||
          Number(java) > maxTargetJavaRelease)
      )
        throw new UsageError("--target-java requires a supported Java release.");
      target = { kind, path, ...(java ? { targetJava: Number(java) } : {}) };
      break;
    }
    default:
      throw new UsageError("Unknown lint target.");
  }
  return {
    target,
    format,
    policy: {
      requireComplete: values["require-complete"] ?? false,
      failOnWarning: values["fail-on-warning"] ?? false,
    },
  } as const;
}

function oneLine(text: string): string {
  // Avoid terminal escapes, legacy workflow commands and additional log lines from artifact text.
  return text.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").replaceAll("##[", "#%23[");
}

function property(text: string): string {
  return oneLine(text).replaceAll("%", "%25").replaceAll(":", "%3A").replaceAll(",", "%2C");
}

function diagnosticLine(report: LintReport, diagnostic: LintDiagnostic, github: boolean): string {
  const directory = ["datapack", "resourcepack", "assets", "skill"].includes(report.kind);
  const file = relative(
    process.cwd(),
    directory ? join(report.path, diagnostic.path) : report.path,
  ).replaceAll("\\", "/");
  const location = diagnostic.line ? `${file}:${diagnostic.line}` : file;
  const detail = [
    diagnostic.message,
    report.kind === "datapack" && diagnostic.line ? undefined : diagnostic.source,
    diagnostic.locale,
    diagnostic.reference,
  ]
    .filter(Boolean)
    .join(" ");
  if (!github) return oneLine(`${diagnostic.severity} ${location} [${diagnostic.code}] ${detail}`);
  const level = diagnostic.severity === "unknown" ? "notice" : diagnostic.severity;
  const line = diagnostic.line ? `,line=${diagnostic.line}` : "";
  const title = property(diagnostic.code);
  const message = oneLine(detail).replaceAll("%", "%25");
  return `::${level} file=${property(file)}${line},title=${title}::${message}`;
}

export function formatLintReport(
  report: LintReport,
  format: "text" | "json" | "github",
  policy: LintPolicy = {},
): string {
  if (format === "json") return JSON.stringify(report).replaceAll("##[", "\\u0023\\u0023[");
  const lines = report.diagnostics.map((issue) =>
    diagnosticLine(report, issue, format === "github"),
  );
  const coverage = report.validationComplete
    ? "complete"
    : `incomplete (${report.incompleteReasons.join(", ")})`;
  const target = [
    report.kind,
    report.version,
    report.targetJava && `Java ${report.targetJava}`,
    report.path,
  ]
    .filter(Boolean)
    .join(" ");
  const counts = `${report.errorCount} errors, ${report.warningCount} warnings, ${report.unknownCount} unknown, ${report.omittedDiagnosticCount} omitted`;
  lines.push(oneLine(`${target} — ${counts}, static checks ${coverage}`));
  const failed = [];
  if (policy.failOnWarning && report.warningCount > 0) failed.push("--fail-on-warning");
  if (policy.requireComplete && !report.validationComplete) failed.push("--require-complete");
  if (failed.length > 0) {
    const prefix = format === "github" ? "::error title=Lint policy::" : "";
    lines.push(`${prefix}Failed lint policy ${failed.join(" ")}`);
  }
  return lines.join("\n");
}

export function runLintCli(
  args: string[],
  out: { write: (text: string) => void; error: (text: string) => void },
): 0 | 1 | 2 {
  if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) {
    out.write(help);
    return 0;
  }
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(args);
  } catch (error) {
    out.error(
      (error instanceof UsageError ? error.message : "Invalid options.") +
        " Run minecraft-skills-lint --help.",
    );
    return 2;
  }
  try {
    const report = lint(parsed.target);
    out.write(formatLintReport(report, parsed.format, parsed.policy));
    return lintExitCode(report, parsed.policy);
  } catch (error) {
    // Filesystem and parser exceptions may contain local paths or file excerpts.
    const reason =
      error instanceof ProjectScanLimitError
        ? error.message
        : error instanceof UnsupportedVersionError
          ? "Unsupported Java Edition version."
          : "Cannot validate input. Check its path, file type, UTF-8 text, size and local data.";
    out.error(`minecraft-skills-lint ${parsed.target.kind} — ${reason}`);
    return 2;
  }
}
