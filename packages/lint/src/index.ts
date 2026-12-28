import { basename, resolve } from "node:path";
import {
  type DatapackRecipeExpectation,
  defaultFabricModValidationLimits,
  listCliCommands,
  paperPluginJarValidationLimits,
  type ResourcepackProjectValidationLimits,
  resolveResourcepackProjectValidationLimits,
  resolveVersion,
  validateDatapackProject,
  validateFabricModJar,
  validateMixinConfig,
  validatePaperPluginJar,
  validateResourcepackProject,
  validateResourcepackTranslations,
  validateServerProperties,
  validateVelocityPluginJar,
  velocityPluginJarValidationLimits,
} from "@minecraft-skills/catalog";
import {
  readBoundedArchiveFile,
  readBoundedServerProperties,
  readDatapackProjectFiles,
  readMixinConfigCliFiles,
  readResourcepackProjectFiles,
} from "./files.js";
import { readProjectFiles } from "./projectFiles.js";
import { lintSkill } from "./skill.js";

export { lintSkill, type SkillDiagnostic, type SkillInput } from "./skill.js";

export type LintTarget =
  | {
      kind: "datapack";
      path: string;
      version: string;
      allowMergedNamespaceDependencies?: boolean;
      expectedRecipeResults?: DatapackRecipeExpectation[];
    }
  | {
      kind: "resourcepack" | "assets";
      path: string;
      version: string;
      referenceLocale?: string;
      requiredLocales?: string[];
      limits?: Partial<ResourcepackProjectValidationLimits>;
    }
  | { kind: "velocity-jar"; path: string; targetJava?: number }
  | { kind: "paper-jar" | "fabric-jar" | "mixin" | "server-properties"; path: string }
  | { kind: "skill"; path: string; cliCommands?: ReadonlySet<string> };

export type LintDiagnostic = {
  severity: "error" | "warning" | "unknown";
  code: string;
  path: string;
  message: string;
  line?: number;
  source?: string;
  reference?: string | null;
  locale?: string;
};

export type LintReport = {
  schemaVersion: 1;
  kind: LintTarget["kind"];
  path: string;
  version: string | null;
  targetJava?: number;
  valid: boolean;
  validationComplete: boolean;
  incompleteReasons: string[];
  errorCount: number;
  warningCount: number;
  unknownCount: number;
  omittedDiagnosticCount: number;
  diagnostics: LintDiagnostic[];
};

export type LintPolicy = { failOnWarning?: boolean; requireComplete?: boolean };

export function lintExitCode(report: LintReport, policy: LintPolicy = {}): 0 | 1 {
  if (!report.valid || (policy.failOnWarning && report.warningCount > 0)) return 1;
  if (policy.requireComplete && !report.validationComplete) return 1;
  return 0;
}

const maxDiagnostics = 100;

type Findings = {
  errorCount: number;
  warningCount: number;
  unknownCount?: number;
  validationComplete: boolean;
  incompleteReasons: readonly string[];
  diagnostics: LintDiagnostic[];
};

function finish(target: LintTarget, findings: Findings, version: string | null = null): LintReport {
  const unknownCount = findings.unknownCount ?? 0;
  const total = findings.errorCount + findings.warningCount + unknownCount;
  const diagnostics = findings.diagnostics.slice(0, maxDiagnostics);
  return {
    schemaVersion: 1,
    kind: target.kind,
    path: target.path,
    version,
    ...(target.kind === "velocity-jar"
      ? {
          targetJava:
            target.targetJava ?? velocityPluginJarValidationLimits.defaultTargetJavaRelease,
        }
      : {}),
    valid: findings.errorCount === 0,
    validationComplete: findings.validationComplete,
    incompleteReasons: [...new Set(findings.incompleteReasons)],
    errorCount: findings.errorCount,
    warningCount: findings.warningCount,
    unknownCount,
    omittedDiagnosticCount: total - diagnostics.length,
    diagnostics,
  };
}

function lintPack(target: Extract<LintTarget, { version: string }>): LintReport {
  if (!target.version) throw new Error("Supply a target Java Edition version");
  if (
    target.kind !== "datapack" &&
    (target.referenceLocale || target.requiredLocales?.length) &&
    !target.requiredLocales?.some((locale) => locale !== (target.referenceLocale ?? "en_us"))
  ) {
    throw new Error("Specify a different required locale for the comparison");
  }
  const version = resolveVersion("java", target.version);
  const embedded = target.kind === "assets";
  const rootEntries = embedded
    ? ["assets"]
    : ["pack.mcmeta", "pack.png", target.kind === "datapack" ? "data" : "assets"];
  const files =
    target.kind === "datapack"
      ? readDatapackProjectFiles(target.path, undefined, {}, rootEntries)
      : readResourcepackProjectFiles(
          target.path,
          resolveResourcepackProjectValidationLimits(target.limits),
          undefined,
          rootEntries,
        );
  const result =
    target.kind === "datapack"
      ? validateDatapackProject({
          files,
          version,
          assumeLocalNamespacesComplete: !target.allowMergedNamespaceDependencies,
          ...(target.expectedRecipeResults !== undefined
            ? { expectedRecipeResults: target.expectedRecipeResults }
            : {}),
        })
      : validateResourcepackProject({
          files,
          version,
          embeddedAssets: embedded,
          ...(target.limits ? { limits: target.limits } : {}),
        });

  const diagnostics: LintDiagnostic[] = [...result.diagnostics];
  const findings = {
    errorCount: result.errorCount,
    warningCount: result.warningCount,
    validationComplete: result.validationComplete,
    incompleteReasons: [...result.validationIncompleteReasons] as string[],
    diagnostics,
  };

  // The catalog accepts partial resource pack inputs. CI needs an explicit choice.
  if (target.kind === "resourcepack" && result.packMetadataFiles === 0) {
    findings.errorCount++;
    findings.diagnostics.unshift({
      severity: "error",
      code: "missing-pack-metadata",
      path: "pack.mcmeta",
      message:
        "A standalone resource pack requires pack.mcmeta at its root. Use assets for embedded mod resources.",
    });
  }
  const tree = target.kind === "datapack" ? "data/" : "assets/";
  if (!embedded && !files.some((file) => file.path.startsWith(tree))) {
    findings.errorCount++;
    findings.diagnostics.unshift({
      severity: "error",
      code: "no-pack-content",
      path: tree,
      message: "No files found under the selected pack tree. Pass its parent directory.",
    });
  }

  if (target.kind !== "datapack" && (target.referenceLocale || target.requiredLocales?.length)) {
    const locales = files
      .filter((file) => /^assets\/[^/]+\/lang\/[^/]+\.json$/.test(file.path))
      .map(({ path, content }) => ({ path, content }));
    const translations = validateResourcepackTranslations({
      version,
      files: locales,
      referenceLocale: target.referenceLocale ?? "en_us",
      requiredLocales: target.requiredLocales ?? [],
    });
    findings.errorCount += translations.errorCount;
    findings.warningCount += translations.warningCount;
    findings.validationComplete &&= translations.validationComplete;
    findings.incompleteReasons.push(...translations.incompleteReasons);
    const directories = new Set(
      locales.map(({ path }) => path.slice(0, path.lastIndexOf("/") + 1)),
    );
    const [directory] = directories;
    for (const { severity, code, path, key, locale, message } of translations.diagnostics) {
      findings.diagnostics.push({
        severity,
        code,
        path: path ?? (locale && directories.size === 1 ? `${directory}${locale}.json` : "assets/"),
        ...(locale ? { locale } : {}),
        reference: key,
        message,
      });
    }
  }
  return finish(target, findings, version);
}

function lintDirectory(target: Extract<LintTarget, { kind: "skill" }>): LintReport {
  const files = readProjectFiles(
    target.path,
    {
      maxFiles: 256,
      maxContentDepth: 12,
      maxTextContentCharacters: 1024 * 1024,
      maxPathLength: 512,
    },
    /^(?:SKILL\.md|agents\/openai\.yaml|references\/.+\.md)$/,
    {
      rootEntries: ["SKILL.md", "agents", "references"],
    },
  );
  const contents = new Map(files.map((file) => [file.path, file.content ?? ""]));
  const diagnostics = lintSkill({
    name: basename(resolve(target.path)),
    markdown: contents.get("SKILL.md") ?? "",
    agentYaml: contents.get("agents/openai.yaml") ?? "",
    references: Object.fromEntries(
      [...contents].filter(([path]) => path.startsWith("references/") && path.endsWith(".md")),
    ),
    latestJava: resolveVersion(),
    cliCommands: target.cliCommands ?? new Set(listCliCommands()),
  });
  return finish(target, {
    errorCount: diagnostics.filter((d) => d.severity === "error").length,
    warningCount: diagnostics.filter((d) => d.severity === "warning").length,
    validationComplete: true,
    incompleteReasons: [],
    diagnostics,
  });
}

function artifact(
  target: Extract<
    LintTarget,
    { kind: "velocity-jar" | "paper-jar" | "fabric-jar" | "mixin" | "server-properties" }
  >,
) {
  if (target.kind === "mixin") {
    const result = validateMixinConfig(readMixinConfigCliFiles({ configPath: target.path }));
    return {
      ...result,
      incompleteReasons: result.validationComplete ? [] : ["mixin-check-incomplete"],
    };
  }
  if (!target.path.toLowerCase().endsWith(".jar")) throw new Error("Expected a .jar file");
  const read = (maxBytes: number) =>
    readBoundedArchiveFile(target.path, maxBytes, { command: target.kind, extension: ".jar" });
  if (target.kind === "paper-jar") {
    return validatePaperPluginJar({
      archive: read(paperPluginJarValidationLimits.maxArchiveBytes),
    });
  }
  if (target.kind === "velocity-jar") {
    return validateVelocityPluginJar({
      archive: read(velocityPluginJarValidationLimits.maxArchiveBytes),
      targetJavaRelease:
        target.targetJava ?? velocityPluginJarValidationLimits.defaultTargetJavaRelease,
    });
  }
  const result = validateFabricModJar(read(defaultFabricModValidationLimits.maxArchiveBytes));
  return {
    ...result,
    validationComplete: result.coverage.binaryChecksComplete,
    incompleteReasons: result.coverage.binaryChecksComplete ? [] : ["fabric-archive-unverified"],
  };
}

/** Check one explicit local target. No downloads, server connections or execution of input files. */
export function lint(target: LintTarget): LintReport {
  if (!target.path) throw new Error("Missing lint path");
  switch (target.kind) {
    case "skill":
      return lintDirectory(target);
    case "datapack":
    case "resourcepack":
    case "assets":
      return lintPack(target);
    case "server-properties": {
      if (!target.path.toLowerCase().endsWith(".properties"))
        throw new Error("Expected a .properties file");
      const result = validateServerProperties({
        content: readBoundedServerProperties(target.path),
      });
      return finish(target, {
        errorCount: result.counts.errors,
        warningCount: result.counts.warnings,
        validationComplete: false,
        incompleteReasons: ["server-properties-stable-subset"],
        diagnostics: result.diagnostics.map(({ severity, code, line, message }) => ({
          severity,
          code,
          path: basename(target.path),
          message,
          ...(line === null ? {} : { line }),
        })),
      });
    }
    case "paper-jar":
    case "fabric-jar":
    case "velocity-jar":
    case "mixin": {
      const result = artifact(target);
      return finish(target, {
        ...result,
        diagnostics: result.diagnostics.map(({ path, ...diagnostic }) => ({
          ...diagnostic,
          path: basename(target.path),
          source: path,
        })),
      });
    }
    default:
      throw new Error("Unsupported lint target");
  }
}
