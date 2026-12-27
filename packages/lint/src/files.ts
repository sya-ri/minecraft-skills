import type {
  DatapackRecipeExpectation,
  ResourcepackProjectValidationLimits,
} from "@minecraft-skills/catalog";

// Local project inputs shared by the regular CLI and the standalone linter.
export {
  type BoundedFileIoOverrides,
  readBoundedArchiveFile,
  readBoundedFile,
} from "./boundedFile.js";
export { readBoundedPngFile, readFilePrefix } from "./filePrefix.js";
export { readMixinConfigCliFiles } from "./mixinConfigFiles.js";
export { classifyProjectEntry, readDatapackProjectFiles } from "./projectFiles.js";
export { readResourcepackProjectFiles } from "./resourcepackProjectFiles.js";
export { readBoundedServerProperties } from "./serverPropertiesFile.js";

// Only use fixed messages here. CLI arguments can contain paths or private values.
export class UsageError extends Error {}

export function parseRecipeExpectations(values: readonly string[]): DatapackRecipeExpectation[] {
  return values.map((value) => {
    const [recipe, result, extra] = value.split("=");
    const [item, count, trailing] = (result ?? "").split(",");
    if (
      !recipe ||
      !item ||
      !count ||
      extra !== undefined ||
      trailing !== undefined ||
      !/^[1-9]\d*$/.test(count) ||
      !Number.isSafeInteger(Number(count))
    ) {
      throw new UsageError("--expect-recipe requires <recipe>=<item>,<positive-count>.");
    }
    return { recipe, item, count: Number(count) };
  });
}

export const resourcepackProjectLimitOptions = {
  "max-text-bytes": { type: "string" },
  "max-content-nodes": { type: "string" },
  "max-model-graph-operations": { type: "string" },
} as const;

export function parseResourcepackProjectLimits(
  read: (name: keyof typeof resourcepackProjectLimitOptions) => string | undefined,
): Partial<ResourcepackProjectValidationLimits> {
  const limits: Partial<ResourcepackProjectValidationLimits> = {};
  function set(
    name: keyof typeof resourcepackProjectLimitOptions,
    key: keyof ResourcepackProjectValidationLimits,
  ) {
    const value = read(name);
    if (value === undefined) return;
    const number = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 1) {
      throw new UsageError(`--${name} requires a positive integer.`);
    }
    limits[key] = number;
  }
  set("max-text-bytes", "maxTextContentCharacters");
  set("max-content-nodes", "maxContentNodes");
  set("max-model-graph-operations", "maxModelGraphOperations");
  return limits;
}
