import { types as nodeTypes } from "node:util";
import { compareCodeUnits } from "./compareCodeUnits.js";
import {
  defaultResourcepackPngValidationLimits,
  inspectResourcepackPng,
  type ResourcepackPngValidationLimits,
} from "./resourcepackPng.js";
import { validateResourcepackSounds, vorbisIdentificationPageBytes } from "./resourcepackSound.js";
import { validateTextureMetadata } from "./textureMetadata.js";

export type ResourcepackProjectFile = {
  path: string;
  content?: unknown;
};

export type ResourcepackProjectDiagnosticSeverity = "error" | "warning";

export type ResourcepackProjectValidationIncompleteReason =
  | "external-reference"
  | "no-recognized-pack-content"
  | "pack-metadata-unavailable"
  | "content-unavailable"
  | "file-schema-unavailable"
  | "unsupported-reference-kind"
  | "vanilla-model-content-unavailable"
  | "png-validation-incomplete"
  | "sound-validation-incomplete"
  | "limit-exceeded";

export type ResourcepackPngValidationIncompleteReason =
  | "content-unavailable"
  | "input-limit-exceeded"
  | "chunk-limit-exceeded"
  | "structural-scan-stopped"
  | "project-limit-exceeded";

export type ResourcepackProjectPngValidationLimitName = Exclude<
  keyof ResourcepackPngValidationLimits,
  "maxDiagnostics"
>;

export type ResourcepackProjectDiagnostic = {
  severity: ResourcepackProjectDiagnosticSeverity;
  code: string;
  path: string;
  reference: string | null;
  source?: string;
  message: string;
};

export type ResourcepackProjectValidationLimits = {
  maxFiles: number;
  maxPathLength: number;
  maxTextContentCharacters: number;
  maxContentNodes: number;
  maxContentDepth: number;
  maxBinaryContentBytes: number;
  maxSoundHeaderBytes: number;
  maxSoundEvents: number;
  maxSoundEntries: number;
  maxModelGraphOperations: number;
  maxDiagnosticTextLength: number;
};

export type ResourcepackProjectValidationLimitName = keyof ResourcepackProjectValidationLimits;

export type ResourcepackSoundValidationIncompleteReason =
  | "definition-content-unavailable"
  | "sound-header-unavailable"
  | "reference-unverified"
  | "limit-exceeded";

export const defaultResourcepackProjectValidationLimits: Readonly<ResourcepackProjectValidationLimits> =
  Object.freeze({
    maxFiles: 25_000,
    maxPathLength: 4_096,
    maxTextContentCharacters: 16 * 1_024 * 1_024,
    maxContentNodes: 250_000,
    maxContentDepth: 128,
    maxBinaryContentBytes: 4 * defaultResourcepackPngValidationLimits.maxInputBytes,
    maxSoundHeaderBytes: vorbisIdentificationPageBytes,
    maxSoundEvents: 50_000,
    maxSoundEntries: 100_000,
    maxModelGraphOperations: 250_000,
    maxDiagnosticTextLength: 2_048,
  });

export type ResourcepackProjectValidationOptions = {
  /** Embedded mod assets may omit pack metadata and depend on other namespaces. */
  embeddedAssets?: boolean;
  files: ResourcepackProjectFile[];
  edition?: string;
  version?: string;
  limit?: number;
  limits?: Partial<ResourcepackProjectValidationLimits>;
  pngLimits?: Partial<Omit<ResourcepackPngValidationLimits, "maxDiagnostics">>;
};

export type ResourcepackProjectValidationResult = {
  schemaVersion: 1;
  edition: "java";
  version: string;
  valid: boolean;
  totalFiles: number;
  processedFiles: number;
  validationComplete: boolean;
  validationIncompleteReasons: ResourcepackProjectValidationIncompleteReason[];
  unsupportedReferenceKinds: string[];
  appliedLimits: ResourcepackProjectValidationLimits & { maxDiagnostics: number };
  exceededLimits: ResourcepackProjectValidationLimitName[];
  modelFiles: number;
  packMetadataFiles: number;
  blockstateFiles: number;
  itemDefinitionFiles: number;
  soundDefinitionFiles: number;
  soundEvents: number;
  soundFileReferences: number;
  soundEventReferences: number;
  soundFiles: number;
  inspectedSoundFiles: number;
  soundValidationComplete: boolean;
  soundValidationIncompleteReasons: ResourcepackSoundValidationIncompleteReason[];
  pngFiles: number;
  inspectedPngFiles: number;
  pngValidationComplete: boolean;
  pngValidationIncompleteReasons: ResourcepackPngValidationIncompleteReason[];
  pngExceededLimits: ResourcepackProjectPngValidationLimitName[];
  binaryFiles: number;
  parsedJsonFiles: number;
  checkedReferences: number;
  errorCount: number;
  warningCount: number;
  diagnosticTotal: number;
  retainedDiagnosticCount: number;
  omittedDiagnosticCount: number;
  truncated: boolean;
  diagnostics: ResourcepackProjectDiagnostic[];
  notes: string[];
};

type ResolvedValidationOptions = {
  embeddedAssets: boolean;
  files: ResourcepackProjectFile[];
  version: string;
  vanillaPaths: readonly string[];
  limit: number;
  limits: ResourcepackProjectValidationLimits;
  pngLimits: ResourcepackPngValidationLimits;
  validateContent: (file: ResourcepackProjectFile) => {
    validated: boolean;
    valid: boolean;
    issues: Array<{ message: string; source: string }>;
  };
};

type ProjectFile = ResourcepackProjectFile & {
  normalizedPath: string;
  validPath: boolean;
  validAssetPath: boolean;
  parsedJson: ProjectJson | undefined;
};

type JsonObject = Record<string, unknown>;
type ProjectJson = { json: JsonObject } | { error: string } | { unavailable: true };

type ParsedModel = {
  id: string;
  file: ProjectFile;
  json: JsonObject;
  parent: string | null;
};

type TextureVariableResolution =
  | { status: "resolved"; reference: string }
  | { status: "missing" | "unknown" | "cycle" | "invalid"; reference: string };

type ModelTextureUsage = {
  textureEntries: Array<{ key: string; reference: string }>;
  references: Array<{ reference: string; variable: string | null }>;
};

const resourceLocationPattern = /^([a-z0-9_.-]+):([a-z0-9/._-]+)$/;
const builtInModelReferences = new Set(["builtin/entity", "builtin/generated"]);
const graphAssetCategories = new Set([
  "blockstates",
  "items",
  "lang",
  "models",
  "sounds",
  "textures",
]);
const unsupportedAssetGraphKinds: Readonly<Record<string, string>> = {
  atlases: "atlas",
  font: "font",
  fonts: "font",
  particles: "particle",
  shaders: "shader",
  post_effect: "post-effect",
  equipment: "equipment",
};

function boundedDiagnosticValue(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  let hash = 0x811c_9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x0100_0193);
  }
  const marker = `…#${(hash >>> 0).toString(16).padStart(8, "0")}`;
  return marker.length >= maxLength
    ? marker.slice(marker.length - maxLength)
    : `${value.slice(0, maxLength - marker.length)}${marker}`;
}

export function resolveResourcepackProjectValidationLimits(
  limits: Partial<ResourcepackProjectValidationLimits> | undefined,
): ResourcepackProjectValidationLimits {
  const resolve = (name: ResourcepackProjectValidationLimitName): number => {
    const fallback = defaultResourcepackProjectValidationLimits[name];
    const requested = limits?.[name];
    return typeof requested === "number" && Number.isFinite(requested) && requested >= 1
      ? Math.min(Math.floor(requested), fallback)
      : fallback;
  };
  return {
    maxFiles: resolve("maxFiles"),
    maxPathLength: resolve("maxPathLength"),
    maxTextContentCharacters: resolve("maxTextContentCharacters"),
    maxContentNodes: resolve("maxContentNodes"),
    maxContentDepth: resolve("maxContentDepth"),
    maxBinaryContentBytes: resolve("maxBinaryContentBytes"),
    maxSoundHeaderBytes: resolve("maxSoundHeaderBytes"),
    maxSoundEvents: resolve("maxSoundEvents"),
    maxSoundEntries: resolve("maxSoundEntries"),
    maxModelGraphOperations: resolve("maxModelGraphOperations"),
    maxDiagnosticTextLength: resolve("maxDiagnosticTextLength"),
  };
}

type DiagnosticCollector = {
  add: (diagnostic: ResourcepackProjectDiagnostic & { readonly dedupeIdentity?: string }) => void;
  finish: () => {
    diagnostics: ResourcepackProjectDiagnostic[];
    errorCount: number;
    warningCount: number;
    diagnosticTotal: number;
  };
};

function createDiagnosticCollector(options: {
  limit: number;
  maxTextLength: number;
}): DiagnosticCollector {
  const keys = new Set<string>();
  const retainedErrors: ResourcepackProjectDiagnostic[] = [];
  const retainedWarnings: ResourcepackProjectDiagnostic[] = [];
  const boundedTextCache = new Map<string, string>();
  const rawTextIds = new Map<string, number>();
  let nextRawTextId = 0;
  let errorCount = 0;
  let warningCount = 0;

  const bounded = (value: string): string => {
    if (value.length <= options.maxTextLength) {
      return value;
    }
    const cached = boundedTextCache.get(value);
    if (cached !== undefined) {
      return cached;
    }
    const result = boundedDiagnosticValue(value, options.maxTextLength);
    boundedTextCache.set(value, result);
    return result;
  };
  const rawTextId = (value: string): number => {
    const existing = rawTextIds.get(value);
    if (existing !== undefined) {
      return existing;
    }
    const id = nextRawTextId;
    nextRawTextId += 1;
    rawTextIds.set(value, id);
    return id;
  };
  const compare = (
    left: ResourcepackProjectDiagnostic,
    right: ResourcepackProjectDiagnostic,
  ): number =>
    left.severity.localeCompare(right.severity) ||
    left.path.localeCompare(right.path) ||
    left.code.localeCompare(right.code) ||
    (left.source ?? "").localeCompare(right.source ?? "") ||
    (left.reference ?? "").localeCompare(right.reference ?? "");
  const retainSmallest = (
    heap: ResourcepackProjectDiagnostic[],
    diagnostic: ResourcepackProjectDiagnostic,
  ): void => {
    if (heap.length < options.limit) {
      heap.push(diagnostic);
      let index = heap.length - 1;
      while (index > 0) {
        const parent = Math.floor((index - 1) / 2);
        const parentValue = heap[parent];
        const value = heap[index];
        if (!parentValue || !value || compare(parentValue, value) >= 0) {
          break;
        }
        heap[parent] = value;
        heap[index] = parentValue;
        index = parent;
      }
      return;
    }
    const largestRetained = heap[0];
    if (!largestRetained || compare(diagnostic, largestRetained) >= 0) {
      return;
    }
    heap[0] = diagnostic;
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      let largest = index;
      const leftValue = heap[left];
      const currentLargest = heap[largest];
      if (leftValue && currentLargest && compare(leftValue, currentLargest) > 0) {
        largest = left;
      }
      const rightValue = heap[right];
      const updatedLargest = heap[largest];
      if (rightValue && updatedLargest && compare(rightValue, updatedLargest) > 0) {
        largest = right;
      }
      if (largest === index) {
        break;
      }
      const value = heap[index];
      const child = heap[largest];
      if (!value || !child) {
        break;
      }
      heap[index] = child;
      heap[largest] = value;
      index = largest;
    }
  };

  return {
    add: (diagnostic) => {
      const normalized: ResourcepackProjectDiagnostic = {
        severity: diagnostic.severity,
        // Codes are fixed validator-owned identifiers rather than request text and remain stable even
        // when callers lower the diagnostic text limit.
        code: diagnostic.code,
        path: bounded(diagnostic.path),
        reference: diagnostic.reference === null ? null : bounded(diagnostic.reference),
        ...(diagnostic.source === undefined ? {} : { source: bounded(diagnostic.source) }),
        message: bounded(diagnostic.message),
      };
      // This identifier is generated internally from bounded numeric occurrence indexes. It keeps
      // separately-originating diagnostics distinct without retaining their displayed text in the
      // dedupe set, even when callers lower the text cap enough that display strings collide.
      const dedupeIdentity = diagnostic.dedupeIdentity;
      const key = dedupeIdentity
        ? [normalized.severity, normalized.code, "occurrence", dedupeIdentity].join("\0")
        : [
            diagnostic.severity === "error" ? 0 : 1,
            rawTextId(diagnostic.code),
            rawTextId(diagnostic.path),
            diagnostic.source === undefined ? -1 : rawTextId(diagnostic.source),
            diagnostic.reference === null ? -1 : rawTextId(diagnostic.reference),
          ].join(":");
      if (keys.has(key)) {
        return;
      }
      keys.add(key);
      if (normalized.severity === "error") {
        errorCount += 1;
        retainSmallest(retainedErrors, normalized);
      } else {
        warningCount += 1;
        retainSmallest(retainedWarnings, normalized);
      }
    },
    finish: () => {
      const diagnostics = [...retainedErrors, ...retainedWarnings]
        .sort(compare)
        .slice(0, options.limit);
      return {
        diagnostics,
        errorCount,
        warningCount,
        diagnosticTotal: errorCount + warningCount,
      };
    },
  };
}

function inspectRequestLimits(
  files: readonly ResourcepackProjectFile[],
  limits: ResourcepackProjectValidationLimits,
  parsedJson: WeakMap<ResourcepackProjectFile, ProjectJson>,
): ResourcepackProjectValidationLimitName[] {
  const exceeded = new Set<ResourcepackProjectValidationLimitName>();
  if (files.length > limits.maxFiles) {
    exceeded.add("maxFiles");
    return [...exceeded];
  }

  let textCharacters = 0;
  let contentNodes = 0;
  let binaryBytes = 0;
  const inspectContent = (
    content: unknown,
    countText: boolean,
    metadata?: ResourcepackProjectFile,
  ): void => {
    const visitedObjects = new WeakSet<object>();
    const stack: Array<{ depth: number; value: unknown }> = [{ depth: 1, value: content }];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current) {
        continue;
      }
      contentNodes += 1;
      if (contentNodes > limits.maxContentNodes) {
        exceeded.add("maxContentNodes");
        return;
      }
      if (current.depth > limits.maxContentDepth) {
        exceeded.add("maxContentDepth");
        return;
      }
      if (typeof current.value === "string") {
        if (countText) {
          textCharacters += current.value.length;
          if (textCharacters > limits.maxTextContentCharacters) {
            exceeded.add("maxTextContentCharacters");
            return;
          }
        }
        continue;
      }
      // Only pass data properties already covered by this traversal to checkers
      // that read values directly, including nested frame arrays and language keys.
      if (metadata && nodeTypes.isProxy(current.value)) {
        parsedJson.set(metadata, { unavailable: true });
        continue;
      }
      if (current.value instanceof Uint8Array) {
        if (metadata) parsedJson.set(metadata, { unavailable: true });
        binaryBytes += current.value.byteLength;
        if (binaryBytes > limits.maxBinaryContentBytes) {
          exceeded.add("maxBinaryContentBytes");
          return;
        }
        continue;
      }
      if (typeof current.value !== "object" || current.value === null) {
        continue;
      }
      if (visitedObjects.has(current.value)) {
        exceeded.add("maxContentNodes");
        return;
      }
      visitedObjects.add(current.value);
      if (Array.isArray(current.value)) {
        for (let index = 0; index < current.value.length; index += 1) {
          if (contentNodes + stack.length >= limits.maxContentNodes) {
            exceeded.add("maxContentNodes");
            return;
          }
          const descriptor = Object.getOwnPropertyDescriptor(current.value, index);
          if (metadata && (!descriptor || !("value" in descriptor))) {
            parsedJson.set(metadata, { unavailable: true });
          }
          stack.push({
            depth: current.depth + 1,
            value: descriptor && "value" in descriptor ? descriptor.value : undefined,
          });
        }
        continue;
      }
      if (metadata && !isJsonObject(current.value)) {
        parsedJson.set(metadata, { unavailable: true });
        continue;
      }
      let ownKeys = 0;
      for (const key in current.value) {
        if (!Object.hasOwn(current.value, key)) {
          continue;
        }
        ownKeys += 1;
        if (countText) {
          textCharacters += key.length;
          if (textCharacters > limits.maxTextContentCharacters) {
            exceeded.add("maxTextContentCharacters");
            return;
          }
        }
        const descriptor = Object.getOwnPropertyDescriptor(current.value, key);
        if (!descriptor || !("value" in descriptor)) {
          if (metadata) parsedJson.set(metadata, { unavailable: true });
          continue;
        }
        if (contentNodes + stack.length >= limits.maxContentNodes) {
          exceeded.add("maxContentNodes");
          return;
        }
        stack.push({ depth: current.depth + 1, value: descriptor.value });
      }
      if (metadata && Object.getOwnPropertyNames(current.value).length !== ownKeys) {
        parsedJson.set(metadata, { unavailable: true });
      }
    }
  };

  for (const file of files) {
    if (file.path.length > limits.maxPathLength) {
      exceeded.add("maxPathLength");
    }
    if (
      file.path.toLowerCase().endsWith(".ogg") &&
      file.content instanceof Uint8Array &&
      file.content.byteLength > limits.maxSoundHeaderBytes
    ) {
      exceeded.add("maxSoundHeaderBytes");
    }
    if (file.content !== undefined) {
      const metadata =
        typeof file.content === "object" &&
        (file.path.endsWith(".png.mcmeta") ||
          /^assets\/[^/]+\/lang\/.+\.json$/.test(normalizeProjectPath(file.path)));
      inspectContent(file.content, true, metadata ? file : undefined);
      if (exceeded.size > 0) return [...exceeded].sort(compareCodeUnits);
      if (typeof file.content === "string" && /\.(json|mcmeta)$/i.test(file.path)) {
        let value: unknown;
        try {
          value = JSON.parse(file.content) as unknown;
        } catch (error) {
          // Parser exceptions may quote user content. Report only for recognized assets below.
          const location =
            error instanceof SyntaxError
              ? /\(line \d+ column \d+\)$/.exec(error.message)?.[0]
              : undefined;
          parsedJson.set(file, {
            error: location ? `Invalid JSON syntax ${location}.` : "Invalid JSON syntax.",
          });
          continue;
        }
        inspectContent(value, false);
        parsedJson.set(file, projectJson(value));
      }
    }
  }
  return [...exceeded].sort(compareCodeUnits);
}

function resourcepackValidationNotes(version: string): string[] {
  return [
    "Supplied root pack.mcmeta was checked with the target-version file schema; omitted metadata remains an explicit completeness gap, allowing partial project inputs.",
    "Blockstate variants and multipart apply model references were checked against local and bundled vanilla paths. Block-state property names, conditions, rotations, weights, coverage, and in-game rendering were not validated.",
    "Language files, other recognized JSON assets and texture metadata are checked for JSON object structure. Translation parity, unsupported asset graphs and pack overlays require separate checks.",
    `Processed vanilla model and texture references were checked against the bundled Java ${version} resource-pack path index; sounds.json event and file references outside the submitted project are not bundled and remain unverified.`,
    "PNG files with complete byte content were checked by the bounded structural and CRC validator; missing PNG content is reported as incomplete validation. OGG files were inspected only through their bounded 58-byte Ogg/Vorbis identification page.",
    "Common .png.mcmeta fields, frame dimensions and indices are checked against a unique, structurally valid local texture PNG. Missing dimensions and unsupported fields leave metadata coverage incomplete. The common profile reports up to 100 errors per metadata file before the project limit applies.",
    "PNG IDAT payloads were not decompressed. Rendered pixels, APNG behavior and version-specific animation behavior remain unverified.",
    "Full audio decoding, duration, loudness, and Vorbis comment, setup, and audio packet validation are outside this validation surface.",
    "Stereo audio is accepted with a positional-attenuation warning; channel counts above two are rejected because Minecraft's OpenAL upload path supports only mono and stereo buffers.",
    "Texture variables inherited only from a vanilla parent produce warnings because vanilla model contents are not bundled in this validation surface.",
  ];
}

function normalizeProjectPath(path: string): string {
  return path.replaceAll("\\", "/").replace(/^\/+/, "").replace(/\/+/g, "/");
}

function validProjectPath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  if (!normalized || normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
    return false;
  }
  if (/\p{Cc}/u.test(normalized)) {
    return false;
  }
  return normalized.split("/").every((segment) => segment !== "." && segment !== "..");
}

function validGraphAssetPath(path: string): boolean {
  const rootAsset = /^assets\/([^/]+)\/([^/]+)$/.exec(path);
  if (rootAsset?.[1] && rootAsset[2]?.toLowerCase() === "sounds.json") {
    return rootAsset[2] === "sounds.json" && /^[a-z0-9_.-]+$/.test(rootAsset[1]);
  }
  const matched = /^assets\/([^/]+)\/([^/]+)\/(.+)$/.exec(path);
  if (!matched?.[1] || !matched[2] || !matched[3]) {
    return true;
  }
  const category = matched[2];
  if (!graphAssetCategories.has(category.toLowerCase())) {
    return true;
  }
  const namespace = matched[1];
  if (
    category !== category.toLowerCase() ||
    namespace === "." ||
    namespace === ".." ||
    !/^[a-z0-9_.-]+$/.test(namespace)
  ) {
    return false;
  }
  return matched[3]
    .split("/")
    .every(
      (segment) =>
        segment.length > 0 && segment !== "." && segment !== ".." && /^[a-z0-9._-]+$/.test(segment),
    );
}

function isJsonObject(value: unknown): value is JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function resourceLocation(reference: string): { namespace: string; path: string } | null {
  const value = reference.trim();
  if (value !== reference) {
    return null;
  }
  const qualified = value.includes(":") ? value : `minecraft:${value}`;
  const matched = resourceLocationPattern.exec(qualified);
  if (!matched?.[1] || !matched[2]) {
    return null;
  }
  if (matched[1] === "." || matched[1] === "..") {
    return null;
  }
  const pathSegments = matched[2].split("/");
  if (pathSegments.some((segment) => !segment || segment === "." || segment === "..")) {
    return null;
  }
  return { namespace: matched[1], path: matched[2] };
}

function modelAssetPath(reference: string): string | null {
  const location = resourceLocation(reference);
  return location ? `assets/${location.namespace}/models/${location.path}.json` : null;
}

function textureAssetPath(reference: string): string | null {
  const location = resourceLocation(reference);
  return location ? `assets/${location.namespace}/textures/${location.path}.png` : null;
}

function modelIdFromPath(path: string): string | null {
  const matched = /^assets\/([^/]+)\/models\/(.+)\.json$/.exec(path);
  return matched?.[1] && matched[2] ? `${matched[1]}:${matched[2]}` : null;
}

function itemDefinitionPath(path: string): boolean {
  return /^assets\/[^/]+\/items\/.+\.json$/.test(path);
}

function blockstatePath(path: string): boolean {
  return /^assets\/[^/]+\/blockstates\/.+\.json$/.test(path);
}

function binaryAssetPath(path: string): boolean {
  return /\.(?:png|ogg)$/i.test(path);
}

function pngAssetPath(path: string): boolean {
  return path.toLowerCase().endsWith(".png");
}

function projectJson(value: unknown): ProjectJson {
  if (value === undefined) return { unavailable: true };
  return isJsonObject(value)
    ? { json: value }
    : { error: "Resource-pack JSON must contain an object at the document root." };
}

function collectItemModelReferences(
  value: unknown,
  references: string[],
  visited: Set<object>,
): void {
  const pending = [value];
  while (pending.length > 0) {
    const current = pending.pop();
    if (typeof current !== "object" || current === null || visited.has(current)) {
      continue;
    }
    if (!Array.isArray(current) && !isJsonObject(current)) {
      continue;
    }
    visited.add(current);
    if (Array.isArray(current)) {
      for (let index = current.length - 1; index >= 0; index -= 1) {
        const descriptor = Object.getOwnPropertyDescriptor(current, index);
        if (descriptor && "value" in descriptor) {
          pending.push(descriptor.value);
        }
      }
      continue;
    }
    const type = typeof current.type === "string" ? current.type : null;
    if ((type === "minecraft:model" || type === "model") && typeof current.model === "string") {
      references.push(current.model);
    }
    if ((type === "minecraft:special" || type === "special") && typeof current.base === "string") {
      references.push(current.base);
    }
    const keys = Object.keys(current).sort(compareCodeUnits);
    for (let index = keys.length - 1; index >= 0; index -= 1) {
      const key = keys[index];
      if (key !== undefined) {
        const descriptor = Object.getOwnPropertyDescriptor(current, key);
        if (descriptor && "value" in descriptor) {
          pending.push(descriptor.value);
        }
      }
    }
  }
}

function collectLegacyOverrideModelReferences(model: JsonObject): string[] {
  if (!Array.isArray(model.overrides)) {
    return [];
  }
  return model.overrides
    .filter(isJsonObject)
    .map((override) => override.model)
    .filter((reference): reference is string => typeof reference === "string")
    .sort(compareCodeUnits);
}

function localParentChain(options: {
  root: ParsedModel;
  modelsByPath: ReadonlyMap<string, ParsedModel>;
  consume: () => boolean;
}): ParsedModel[] | null {
  const chain: ParsedModel[] = [];
  const visited = new Set<string>();
  let current: ParsedModel | undefined = options.root;
  while (current && !visited.has(current.file.normalizedPath)) {
    if (!options.consume()) {
      return null;
    }
    visited.add(current.file.normalizedPath);
    chain.push(current);
    const parentPath: string | null = current.parent ? modelAssetPath(current.parent) : null;
    current = parentPath ? options.modelsByPath.get(parentPath) : undefined;
  }
  return chain;
}

function collectModelTextureUsage(options: {
  model: ParsedModel;
  consume: () => boolean;
}): ModelTextureUsage | null {
  const textureKeys: string[] = [];
  const textures = isJsonObject(options.model.json.textures) ? options.model.json.textures : null;
  if (textures) {
    for (const key in textures) {
      if (!Object.hasOwn(textures, key)) {
        continue;
      }
      if (!options.consume()) {
        return null;
      }
      textureKeys.push(key);
    }
  }

  const references: string[] = [];
  const visited = new Set<object>();
  const pending: unknown[] = [options.model.json];
  while (pending.length > 0) {
    const current = pending.pop();
    if (typeof current !== "object" || current === null || visited.has(current)) {
      continue;
    }
    if (!Array.isArray(current) && !isJsonObject(current)) {
      continue;
    }
    visited.add(current);
    if (Array.isArray(current)) {
      for (let index = 0; index < current.length; index += 1) {
        if (!options.consume()) {
          return null;
        }
        const descriptor = Object.getOwnPropertyDescriptor(current, index);
        if (descriptor && "value" in descriptor) {
          pending.push(descriptor.value);
        }
      }
      continue;
    }
    for (const key in current) {
      if (!Object.hasOwn(current, key)) {
        continue;
      }
      if (!options.consume()) {
        return null;
      }
      if (key === "textures") {
        continue;
      }
      const descriptor = Object.getOwnPropertyDescriptor(current, key);
      if (!descriptor || !("value" in descriptor)) {
        continue;
      }
      if (key === "texture" && typeof descriptor.value === "string") {
        references.push(descriptor.value);
      }
      pending.push(descriptor.value);
    }
  }
  textureKeys.sort(compareCodeUnits);
  references.sort(compareCodeUnits);
  return {
    textureEntries: textureKeys.map((key) => ({ key, reference: `#${key}` })),
    references: references.map((reference) => ({
      reference,
      variable: reference.startsWith("#") ? reference.slice(1) : null,
    })),
  };
}

function resolveTextureVariable(options: {
  variable: string;
  textureValues: ReadonlyMap<string, unknown>;
  missingStatus: "missing" | "unknown";
  cache: Map<string, TextureVariableResolution>;
  consume: () => boolean;
  variableReference: (variable: string) => string;
  validResourceLocation: (reference: string) => boolean;
}): TextureVariableResolution | null {
  const path: string[] = [];
  const pathIndexes = new Map<string, number>();
  let variable = options.variable;
  let resolution: TextureVariableResolution;
  while (true) {
    if (!options.consume()) {
      return null;
    }
    const cached = options.cache.get(variable);
    if (cached) {
      resolution = cached;
      break;
    }
    const cycleStart = pathIndexes.get(variable);
    if (cycleStart !== undefined) {
      let first = path[cycleStart] ?? variable;
      for (let index = cycleStart + 1; index < path.length; index += 1) {
        const candidate = path[index];
        if (candidate && candidate < first) {
          first = candidate;
        }
      }
      resolution = { status: "cycle", reference: options.variableReference(first) };
      break;
    }
    pathIndexes.set(variable, path.length);
    path.push(variable);
    if (!options.textureValues.has(variable)) {
      resolution = {
        status: options.missingStatus,
        reference: options.variableReference(variable),
      };
      break;
    }
    const value = options.textureValues.get(variable);
    if (typeof value !== "string") {
      resolution = { status: "invalid", reference: options.variableReference(variable) };
      break;
    }
    if (!value.startsWith("#")) {
      resolution = options.validResourceLocation(value)
        ? { status: "resolved", reference: value }
        : { status: "invalid", reference: value };
      break;
    }
    variable = value.slice(1);
  }
  for (const entry of path) {
    options.cache.set(entry, resolution);
  }
  return resolution;
}

function canonicalCycle(cycle: string[]): string[] {
  if (cycle.length < 2) {
    return cycle;
  }
  let firstIndex = 0;
  for (let index = 1; index < cycle.length; index += 1) {
    if ((cycle[index] ?? "") < (cycle[firstIndex] ?? "")) {
      firstIndex = index;
    }
  }
  return [...cycle.slice(firstIndex), ...cycle.slice(0, firstIndex)];
}

export function validateResourcepackReferenceGraph(
  options: ResolvedValidationOptions,
): ResourcepackProjectValidationResult {
  const collector = createDiagnosticCollector({
    limit: options.limit,
    maxTextLength: options.limits.maxDiagnosticTextLength,
  });
  const addDiagnostic = collector.add;
  const boundedDiagnosticValueCache = new Map<string, string>();
  const textureVariableReferenceCache = new Map<string, string>();
  const textureAssetPathCache = new Map<string, string | null>();
  const resourceLocationValidityCache = new Map<string, boolean>();
  const diagnosticValue = (value: string): string => {
    if (value.length <= options.limits.maxDiagnosticTextLength) {
      return value;
    }
    const cached = boundedDiagnosticValueCache.get(value);
    if (cached !== undefined) {
      return cached;
    }
    const bounded = boundedDiagnosticValue(value, options.limits.maxDiagnosticTextLength);
    boundedDiagnosticValueCache.set(value, bounded);
    return bounded;
  };
  const textureVariableReference = (variable: string): string => {
    const cached = textureVariableReferenceCache.get(variable);
    if (cached !== undefined) {
      return cached;
    }
    const reference = `#${variable}`;
    textureVariableReferenceCache.set(variable, reference);
    return reference;
  };
  const cachedTextureAssetPath = (reference: string): string | null => {
    if (textureAssetPathCache.has(reference)) {
      return textureAssetPathCache.get(reference) ?? null;
    }
    const path = textureAssetPath(reference);
    textureAssetPathCache.set(reference, path);
    return path;
  };
  const validResourceLocation = (reference: string): boolean => {
    const cached = resourceLocationValidityCache.get(reference);
    if (cached !== undefined) {
      return cached;
    }
    const valid = resourceLocation(reference) !== null;
    resourceLocationValidityCache.set(reference, valid);
    return valid;
  };
  const parsedJson = new WeakMap<ResourcepackProjectFile, ProjectJson>();
  const requestExceededLimits = inspectRequestLimits(options.files, options.limits, parsedJson);
  if (requestExceededLimits.length > 0) {
    for (const name of requestExceededLimits) {
      addDiagnostic({
        severity: "error",
        code: "resourcepack-validation-limit-exceeded",
        path: "",
        reference: name,
        source: "request",
        message: `Resource-pack project validation stopped before processing because '${name}' exceeded its applied limit of ${options.limits[name]}.`,
      });
    }
    const summary = collector.finish();
    return {
      schemaVersion: 1,
      edition: "java",
      version: options.version,
      valid: false,
      totalFiles: options.files.length,
      processedFiles: 0,
      validationComplete: false,
      validationIncompleteReasons: ["limit-exceeded"],
      unsupportedReferenceKinds: [],
      appliedLimits: { ...options.limits, maxDiagnostics: options.limit },
      exceededLimits: requestExceededLimits,
      modelFiles: 0,
      packMetadataFiles: 0,
      blockstateFiles: 0,
      itemDefinitionFiles: 0,
      soundDefinitionFiles: 0,
      soundEvents: 0,
      soundFileReferences: 0,
      soundEventReferences: 0,
      soundFiles: 0,
      inspectedSoundFiles: 0,
      soundValidationComplete: false,
      soundValidationIncompleteReasons: ["limit-exceeded"],
      pngFiles: options.files.filter((file) => pngAssetPath(normalizeProjectPath(file.path)))
        .length,
      inspectedPngFiles: 0,
      pngValidationComplete: false,
      pngValidationIncompleteReasons: ["project-limit-exceeded"],
      pngExceededLimits: [],
      binaryFiles: 0,
      parsedJsonFiles: 0,
      checkedReferences: 0,
      errorCount: summary.errorCount,
      warningCount: summary.warningCount,
      diagnosticTotal: summary.diagnosticTotal,
      retainedDiagnosticCount: summary.diagnostics.length,
      omittedDiagnosticCount: summary.diagnosticTotal - summary.diagnostics.length,
      truncated: summary.diagnosticTotal > summary.diagnostics.length,
      diagnostics: summary.diagnostics,
      notes: resourcepackValidationNotes(options.version),
    };
  }

  const projectFiles = options.files
    .map((file) => {
      const normalizedPath = normalizeProjectPath(file.path);
      return {
        ...file,
        normalizedPath,
        parsedJson: parsedJson.get(file),
        validPath: validProjectPath(file.path),
        validAssetPath: validGraphAssetPath(normalizedPath),
      };
    })
    .sort((left, right) => left.normalizedPath.localeCompare(right.normalizedPath));
  const localPaths = new Set(
    projectFiles
      .filter((file) => file.validPath && file.validAssetPath)
      .map((file) => file.normalizedPath),
  );
  const vanillaPaths = new Set(options.vanillaPaths);
  let parsedJsonFiles = 0;
  let checkedReferences = 0;
  let validationComplete = true;
  const incompleteReasons = new Set<ResourcepackProjectValidationIncompleteReason>();
  const unsupportedReferenceKinds = new Set<string>();
  const markUnsupported = (kind: string): void => {
    unsupportedReferenceKinds.add(kind);
    incompleteReasons.add("unsupported-reference-kind");
    validationComplete = false;
  };
  let modelGraphOperations = 0;
  let modelGraphLimitReached = false;
  const processingExceededLimits = new Set<ResourcepackProjectValidationLimitName>();
  const consumeModelGraphOperations = (count: number, path: string): boolean => {
    if (modelGraphOperations + count <= options.limits.maxModelGraphOperations) {
      modelGraphOperations += count;
      return true;
    }
    modelGraphLimitReached = true;
    validationComplete = false;
    incompleteReasons.add("limit-exceeded");
    if (!processingExceededLimits.has("maxModelGraphOperations")) {
      processingExceededLimits.add("maxModelGraphOperations");
      addDiagnostic({
        severity: "error",
        code: "resourcepack-validation-limit-exceeded",
        path,
        reference: "maxModelGraphOperations",
        source: "model-graph",
        message: `Model and blockstate validation stopped after reaching its applied graph-work limit of ${options.limits.maxModelGraphOperations} operations.`,
      });
    }
    return false;
  };

  let inspectedPngFiles = 0;
  const textureDimensions = new Map<string, { width: number; height: number }>();
  let pngValidationComplete = true;
  const pngValidationIncompleteReasons = new Set<ResourcepackPngValidationIncompleteReason>();
  const pngExceededLimits = new Set<ResourcepackProjectPngValidationLimitName>();

  const pngFiles = projectFiles.filter(
    (file) => file.validPath && file.validAssetPath && pngAssetPath(file.normalizedPath),
  );
  for (const [pngIndex, file] of pngFiles.entries()) {
    const dedupeIdentity = `png-file:${pngIndex}`;
    if (!(file.content instanceof Uint8Array)) {
      pngValidationComplete = false;
      pngValidationIncompleteReasons.add("content-unavailable");
      addDiagnostic({
        severity: "warning",
        code: "png-content-unavailable",
        path: file.normalizedPath,
        reference: null,
        source: "png",
        dedupeIdentity: `${dedupeIdentity}:content`,
        message: "Complete PNG bytes are required for bounded structural and CRC validation.",
      });
      continue;
    }
    inspectedPngFiles += 1;
    const result = inspectResourcepackPng(file.content, {
      limits: options.pngLimits,
      onDiagnostic: (diagnostic) => {
        addDiagnostic({
          severity: diagnostic.severity,
          code: diagnostic.code,
          path: file.normalizedPath,
          reference: diagnostic.chunkType
            ? `${diagnostic.chunkType}@${diagnostic.offset}`
            : `byte:${diagnostic.offset}`,
          source: "png",
          dedupeIdentity: `${dedupeIdentity}:${diagnostic.code}:${diagnostic.offset}:${diagnostic.chunkType ?? ""}`,
          message: diagnostic.message,
        });
      },
    });
    if (
      result.valid &&
      result.width !== null &&
      result.height !== null &&
      localPaths.has(`${file.normalizedPath}.mcmeta`)
    ) {
      textureDimensions.set(file.normalizedPath, { width: result.width, height: result.height });
    }
    pngValidationComplete &&= result.validationComplete;
    for (const name of result.exceededLimits) {
      if (name !== "maxDiagnostics") {
        pngExceededLimits.add(name);
      }
    }
    if (!result.validationComplete) {
      if (result.exceededLimits.includes("maxInputBytes")) {
        pngValidationIncompleteReasons.add("input-limit-exceeded");
      } else if (result.exceededLimits.includes("maxChunks")) {
        pngValidationIncompleteReasons.add("chunk-limit-exceeded");
      } else {
        pngValidationIncompleteReasons.add("structural-scan-stopped");
      }
    }
  }
  validationComplete &&= pngValidationComplete;
  if (!pngValidationComplete) {
    incompleteReasons.add("png-validation-incomplete");
  }

  const duplicatePaths = new Set<string>();
  for (const file of projectFiles) {
    if (!file.validPath) {
      addDiagnostic({
        severity: "error",
        code: "invalid-project-path",
        path: file.normalizedPath || file.path,
        reference: file.path,
        message:
          "Resource-pack file paths must be relative and must not contain '.' or '..' segments, drive prefixes, or control characters.",
      });
    }
    if (file.validPath && !file.validAssetPath) {
      addDiagnostic({
        severity: "error",
        code: "invalid-resource-path",
        path: file.normalizedPath,
        reference: file.path,
        message:
          "Resource-pack blockstate, item, language, model, sound, and texture asset paths must use lowercase resource-location-safe namespaces and path segments.",
      });
    }
  }
  for (let index = 1; index < projectFiles.length; index += 1) {
    if (
      projectFiles[index]?.validPath &&
      projectFiles[index - 1]?.validPath &&
      projectFiles[index]?.validAssetPath &&
      projectFiles[index - 1]?.validAssetPath &&
      projectFiles[index]?.normalizedPath === projectFiles[index - 1]?.normalizedPath
    ) {
      duplicatePaths.add(projectFiles[index]?.normalizedPath ?? "");
    }
  }
  for (const path of [...duplicatePaths].sort(compareCodeUnits)) {
    addDiagnostic({
      severity: "error",
      code: "duplicate-file-path",
      path,
      reference: path,
      message: "The project contains the same normalized resource-pack path more than once.",
    });
  }

  const packMetadata = projectFiles.filter(
    (file) => file.validPath && file.normalizedPath === "pack.mcmeta",
  );
  if (!options.embeddedAssets && packMetadata.length === 0) {
    incompleteReasons.add("pack-metadata-unavailable");
    validationComplete = false;
  }
  for (const file of packMetadata) {
    if (file.content === undefined) {
      incompleteReasons.add("pack-metadata-unavailable");
      validationComplete = false;
      continue;
    }
    const result = options.validateContent({ path: file.normalizedPath, content: file.content });
    if (!result.validated && result.valid) {
      incompleteReasons.add("file-schema-unavailable");
      validationComplete = false;
    }
    for (const issue of result.issues) {
      addDiagnostic({
        severity: "error",
        code: "invalid-pack-metadata",
        path: file.normalizedPath,
        reference: null,
        source: issue.source,
        message: issue.message,
      });
    }
    const parsed = file.parsedJson ?? projectJson(file.content);
    if ("json" in parsed) {
      parsedJsonFiles += 1;
      if (!Object.hasOwn(parsed.json, "pack")) {
        addDiagnostic({
          severity: "error",
          code: "invalid-pack-metadata",
          path: file.normalizedPath,
          reference: null,
          source: "$.pack",
          message: "Root pack.mcmeta must contain a pack section.",
        });
      }
      const overlays = parsed.json.overlays;
      if (
        isJsonObject(overlays) &&
        Array.isArray(overlays.entries) &&
        overlays.entries.length > 0
      ) {
        markUnsupported("pack-overlays");
      }
      if (Object.hasOwn(parsed.json, "filter")) {
        markUnsupported("pack-filters");
      }
    }
  }
  const checkTextureMetadata = (path: string, metadata: JsonObject): void => {
    const texturePath = path.slice(0, -".mcmeta".length);
    const dimensions = textureDimensions.get(texturePath);
    if (!dimensions || duplicatePaths.has(path) || duplicatePaths.has(texturePath)) {
      markUnsupported("asset-metadata");
      return;
    }
    const result = validateTextureMetadata(metadata, dimensions.width, dimensions.height);
    if (!result.validationComplete) markUnsupported("asset-metadata");
    for (const diagnostic of result.diagnostics) {
      addDiagnostic({
        severity: "error",
        code: "invalid-texture-metadata",
        path,
        reference: texturePath,
        source: diagnostic.path,
        message: diagnostic.message,
      });
    }
  };

  const modelsByPath = new Map<string, ParsedModel>();
  const itemDefinitions: Array<{ file: ProjectFile; json: JsonObject }> = [];
  const blockstates: Array<{ file: ProjectFile; json: JsonObject }> = [];
  let blockstateFiles = 0;
  for (const file of projectFiles) {
    if (!file.validPath) continue;
    const category = /^assets\/[^/]+\/([^/]+)\//.exec(file.normalizedPath)?.[1];
    const unsupported =
      category && Object.hasOwn(unsupportedAssetGraphKinds, category)
        ? unsupportedAssetGraphKinds[category]
        : undefined;
    if (unsupported) markUnsupported(unsupported);
    const isMetadata = /^assets\/.+\.mcmeta$/.test(file.normalizedPath);
    const isTextureMetadata = category === "textures" && isMetadata && file.validAssetPath;
    if (isMetadata && !isTextureMetadata) markUnsupported("asset-metadata");
    if (!file.validAssetPath) continue;

    const auxiliaryJson =
      isTextureMetadata ||
      ((category === "lang" || unsupported !== undefined) && file.normalizedPath.endsWith(".json"));
    const modelId = modelIdFromPath(file.normalizedPath);
    const isBlockstate = blockstatePath(file.normalizedPath);
    if (isBlockstate) blockstateFiles += 1;
    if (!auxiliaryJson && !modelId && !itemDefinitionPath(file.normalizedPath) && !isBlockstate) {
      continue;
    }
    const parsed = file.parsedJson ?? projectJson(file.content);
    if (isTextureMetadata && !("json" in parsed)) markUnsupported("asset-metadata");
    if ("error" in parsed) {
      addDiagnostic({
        severity: "error",
        code: "invalid-json",
        path: file.normalizedPath,
        reference: null,
        message: parsed.error,
      });
      continue;
    }
    if ("unavailable" in parsed) {
      validationComplete = false;
      incompleteReasons.add("content-unavailable");
      if (auxiliaryJson) continue;
      addDiagnostic({
        severity: "error",
        code: "json-content-unavailable",
        path: file.normalizedPath,
        reference: null,
        message: "JSON content is required to validate model and blockstate references.",
      });
      continue;
    }
    parsedJsonFiles += 1;
    if (isTextureMetadata) checkTextureMetadata(file.normalizedPath, parsed.json);
    if (
      category === "lang" &&
      Object.values(parsed.json).some((value) => value === null || typeof value === "object")
    ) {
      addDiagnostic({
        severity: "error",
        code: "invalid-translation-value",
        path: file.normalizedPath,
        reference: null,
        message:
          "Language entries must be primitive values. Nested objects, arrays and null are invalid.",
      });
    }
    if (auxiliaryJson) continue;
    if (modelId) {
      modelsByPath.set(file.normalizedPath, {
        id: modelId,
        file,
        json: parsed.json,
        parent: typeof parsed.json.parent === "string" ? parsed.json.parent : null,
      });
    } else if (isBlockstate) {
      blockstates.push({ file, json: parsed.json });
    } else {
      itemDefinitions.push({ file, json: parsed.json });
    }
  }

  const assetExists = (path: string): boolean => localPaths.has(path) || vanillaPaths.has(path);
  const localNamespaces = new Set<string>(["minecraft"]);
  if (options.embeddedAssets) {
    for (const path of localPaths) {
      const namespace = /^assets\/([^/]+)\//.exec(path)?.[1];
      if (namespace) localNamespaces.add(namespace);
    }
    if (![...localPaths].some((path) => path.startsWith("assets/"))) {
      addDiagnostic({
        severity: "error",
        code: "no-pack-content",
        path: "assets/",
        reference: null,
        message: "No embedded files were supplied under assets/.",
      });
    }
  }
  const missingAsset = (path: string, issue: ResourcepackProjectDiagnostic): void => {
    const namespace = path.split("/", 2)[1];
    if (!options.embeddedAssets || !namespace || localNamespaces.has(namespace)) {
      addDiagnostic(issue);
      return;
    }
    validationComplete = false;
    incompleteReasons.add("external-reference");
    addDiagnostic({
      ...issue,
      severity: "warning",
      code: "external-reference-unverified",
      message: `${issue.message} Verify the namespace and any mod providing this asset.`,
    });
  };
  const explicitModelRoots = new Set<string>();

  for (const { file, json } of blockstates) {
    if (modelGraphLimitReached) break;
    const consume = (): boolean => consumeModelGraphOperations(1, file.normalizedPath);
    if (!consume()) break;
    const invalid = (source: string, message: string, reference: string | null = null): void => {
      addDiagnostic({
        severity: "error",
        code: "invalid-blockstate-model",
        path: file.normalizedPath,
        reference,
        source,
        message,
      });
    };
    const inspectModel = (value: unknown, source: string): void => {
      if (!consume()) return;
      if (!isJsonObject(value) || typeof value.model !== "string") {
        invalid(
          source,
          "Blockstate model applications must be objects with a model resource-location string.",
        );
        return;
      }
      checkedReferences += 1;
      const reference = value.model;
      const path = modelAssetPath(reference);
      if (!path) {
        invalid(
          `${source}.model`,
          "Blockstate model reference must be a valid resource location.",
          reference,
        );
      } else if (!assetExists(path)) {
        missingAsset(path, {
          severity: "error",
          code: "missing-blockstate-model",
          path: file.normalizedPath,
          reference,
          source: `${source}.model`,
          message: `Blockstate model '${diagnosticValue(reference)}' was not found locally or in vanilla assets for ${options.version}.`,
        });
      } else if (modelsByPath.has(path)) {
        explicitModelRoots.add(path);
      }
    };
    const inspectApplication = (value: unknown, source: string): void => {
      if (!consume()) return;
      if (Array.isArray(value)) {
        if (value.length === 0)
          invalid(source, "Blockstate model application arrays must not be empty.");
        for (let index = 0; index < value.length && !modelGraphLimitReached; index += 1) {
          inspectModel(value[index], `${source}[${index}]`);
        }
      } else {
        inspectModel(value, source);
      }
    };
    if (Object.hasOwn(json, "variants")) {
      if (!isJsonObject(json.variants)) {
        invalid("$.variants", "Blockstate variants must be an object.");
      } else {
        for (const [variant, value] of Object.entries(json.variants)) {
          if (modelGraphLimitReached) break;
          inspectApplication(value, `$.variants[${JSON.stringify(variant)}]`);
        }
      }
    }
    if (Object.hasOwn(json, "multipart")) {
      if (!Array.isArray(json.multipart)) {
        invalid("$.multipart", "Blockstate multipart must be an array.");
      } else {
        for (let index = 0; index < json.multipart.length && !modelGraphLimitReached; index += 1) {
          if (!consume()) break;
          const part = json.multipart[index];
          const source = `$.multipart[${index}]`;
          if (!isJsonObject(part)) {
            invalid(source, "Blockstate multipart entries must be objects with an apply field.");
          } else {
            inspectApplication(part.apply, `${source}.apply`);
          }
        }
      }
    }
    if (!Object.hasOwn(json, "variants") && !Object.hasOwn(json, "multipart")) {
      markUnsupported("blockstate-format");
    }
  }

  for (const itemDefinition of itemDefinitions) {
    const references: string[] = [];
    collectItemModelReferences(itemDefinition.json, references, new Set());
    for (const reference of references.sort(compareCodeUnits)) {
      checkedReferences += 1;
      const path = modelAssetPath(reference);
      if (!path) {
        const displayedReference = diagnosticValue(reference);
        addDiagnostic({
          severity: "error",
          code: "invalid-model-reference",
          path: itemDefinition.file.normalizedPath,
          reference: displayedReference,
          message: `Item definition model reference '${displayedReference}' is not a valid resource location.`,
        });
      } else if (!assetExists(path)) {
        const displayedReference = diagnosticValue(reference);
        missingAsset(path, {
          severity: "error",
          code: "missing-item-model",
          path: itemDefinition.file.normalizedPath,
          reference: displayedReference,
          message: `Item definition model '${displayedReference}' was not found locally or in vanilla assets for ${options.version}.`,
        });
      } else if (modelsByPath.has(path)) {
        explicitModelRoots.add(path);
      }
    }
  }

  const parentEdges = new Map<string, string>();
  for (const model of [...modelsByPath.values()].sort((left, right) =>
    left.file.normalizedPath.localeCompare(right.file.normalizedPath),
  )) {
    if (model.parent) {
      checkedReferences += 1;
      const builtIn = builtInModelReferences.has(model.parent.replace(/^minecraft:/, ""));
      const parentPath = modelAssetPath(model.parent);
      if (!builtIn && !parentPath) {
        const displayedParent = diagnosticValue(model.parent);
        addDiagnostic({
          severity: "error",
          code: "invalid-model-parent",
          path: model.file.normalizedPath,
          reference: displayedParent,
          message: `Model parent '${displayedParent}' is not a valid resource location.`,
        });
      } else if (!builtIn && parentPath && !assetExists(parentPath)) {
        const displayedParent = diagnosticValue(model.parent);
        missingAsset(parentPath, {
          severity: "error",
          code: "missing-model-parent",
          path: model.file.normalizedPath,
          reference: displayedParent,
          message: `Model parent '${displayedParent}' was not found locally or in vanilla assets for ${options.version}.`,
        });
      } else if (!builtIn && parentPath && modelsByPath.has(parentPath)) {
        parentEdges.set(model.file.normalizedPath, parentPath);
      }
    }

    for (const reference of collectLegacyOverrideModelReferences(model.json)) {
      checkedReferences += 1;
      const path = modelAssetPath(reference);
      if (!path) {
        const displayedReference = diagnosticValue(reference);
        addDiagnostic({
          severity: "error",
          code: "invalid-model-override",
          path: model.file.normalizedPath,
          reference: displayedReference,
          message: `Legacy model override '${displayedReference}' is not a valid resource location.`,
        });
      } else if (!assetExists(path)) {
        const displayedReference = diagnosticValue(reference);
        missingAsset(path, {
          severity: "error",
          code: "missing-model-override",
          path: model.file.normalizedPath,
          reference: displayedReference,
          message: `Legacy model override '${displayedReference}' was not found locally or in vanilla assets for ${options.version}.`,
        });
      } else if (modelsByPath.has(path)) {
        explicitModelRoots.add(path);
      }
    }
  }

  const referencedAsLocalParent = new Set(parentEdges.values());
  const textureUsageByModel = new Map<string, ModelTextureUsage>();
  for (const model of [...modelsByPath.values()].sort((left, right) =>
    left.file.normalizedPath.localeCompare(right.file.normalizedPath),
  )) {
    const usage = collectModelTextureUsage({
      model,
      consume: () => consumeModelGraphOperations(1, model.file.normalizedPath),
    });
    if (!usage) {
      break;
    }
    textureUsageByModel.set(model.file.normalizedPath, usage);
  }
  const contextRoots = modelGraphLimitReached
    ? []
    : [...modelsByPath.values()]
        .filter(
          (model) =>
            explicitModelRoots.has(model.file.normalizedPath) ||
            !referencedAsLocalParent.has(model.file.normalizedPath),
        )
        .sort((left, right) => left.file.normalizedPath.localeCompare(right.file.normalizedPath));
  for (const contextRoot of contextRoots) {
    const chain = localParentChain({
      root: contextRoot,
      modelsByPath,
      consume: () => consumeModelGraphOperations(1, contextRoot.file.normalizedPath),
    });
    if (!chain) {
      break;
    }
    const usages: Array<{ reference: string; sourcePath: string; variable: string }> = [];
    const textureValues = new Map<string, unknown>();
    for (const sourceModel of chain) {
      const textures = isJsonObject(sourceModel.json.textures) ? sourceModel.json.textures : null;
      const cachedUsages = textureUsageByModel.get(sourceModel.file.normalizedPath);
      for (const entry of cachedUsages?.textureEntries ?? []) {
        if (!consumeModelGraphOperations(1, contextRoot.file.normalizedPath)) {
          break;
        }
        if (textures && !textureValues.has(entry.key)) {
          textureValues.set(entry.key, textures[entry.key]);
        }
        if (textures) {
          usages.push({
            reference: entry.reference,
            sourcePath: sourceModel.file.normalizedPath,
            variable: entry.key,
          });
        }
      }
      if (modelGraphLimitReached) {
        break;
      }
      for (const reference of cachedUsages?.references ?? []) {
        if (!consumeModelGraphOperations(1, contextRoot.file.normalizedPath)) {
          break;
        }
        if (reference.variable !== null) {
          usages.push({
            reference: reference.reference,
            sourcePath: sourceModel.file.normalizedPath,
            variable: reference.variable,
          });
        } else {
          checkedReferences += 1;
          const displayedReference = diagnosticValue(reference.reference);
          const displayedSourcePath = diagnosticValue(sourceModel.file.normalizedPath);
          addDiagnostic({
            severity: "error",
            code: "invalid-texture-reference",
            path: contextRoot.file.normalizedPath,
            reference: displayedReference,
            message: `Model face texture '${displayedReference}' used by '${displayedSourcePath}' must reference a texture variable beginning with '#'.`,
          });
        }
      }
      if (modelGraphLimitReached) {
        break;
      }
    }
    if (modelGraphLimitReached) {
      break;
    }
    const lastModel = chain.at(-1);
    const parentReference = lastModel?.parent ?? null;
    const parentPath = parentReference ? modelAssetPath(parentReference) : null;
    const missingStatus: "missing" | "unknown" =
      parentReference &&
      !builtInModelReferences.has(parentReference.replace(/^minecraft:/, "")) &&
      parentPath &&
      vanillaPaths.has(parentPath)
        ? "unknown"
        : "missing";
    const resolutionCache = new Map<string, TextureVariableResolution>();
    for (const usage of usages) {
      if (!consumeModelGraphOperations(1, contextRoot.file.normalizedPath)) {
        break;
      }
      checkedReferences += 1;
      const resolved = resolveTextureVariable({
        variable: usage.variable,
        textureValues,
        missingStatus,
        cache: resolutionCache,
        consume: () => consumeModelGraphOperations(1, contextRoot.file.normalizedPath),
        variableReference: textureVariableReference,
        validResourceLocation,
      });
      if (!resolved) {
        break;
      }
      const displayedResolvedReference = diagnosticValue(resolved.reference);
      const displayedUsageReference = diagnosticValue(usage.reference);
      const displayedUsageSourcePath = diagnosticValue(usage.sourcePath);
      if (resolved.status === "resolved") {
        const texturePath = cachedTextureAssetPath(resolved.reference);
        if (texturePath && !assetExists(texturePath)) {
          missingAsset(texturePath, {
            severity: "error",
            code: "missing-texture",
            path: contextRoot.file.normalizedPath,
            reference: displayedResolvedReference,
            message: `Texture '${displayedResolvedReference}' used by '${displayedUsageSourcePath}' was not found locally or in vanilla assets for ${options.version}.`,
          });
        }
        continue;
      }
      if (resolved.status === "unknown") {
        validationComplete = false;
        incompleteReasons.add("vanilla-model-content-unavailable");
        addDiagnostic({
          severity: "warning",
          code: "unverified-vanilla-texture-variable",
          path: contextRoot.file.normalizedPath,
          reference: displayedResolvedReference,
          message: `Texture variable '${displayedResolvedReference}' used by '${displayedUsageSourcePath}' could only be resolved from a vanilla parent whose contents are not bundled.`,
        });
        continue;
      }
      if (resolved.status === "invalid") {
        addDiagnostic({
          severity: "error",
          code: "invalid-texture-reference",
          path: contextRoot.file.normalizedPath,
          reference: displayedResolvedReference,
          message: `Texture variable '${displayedUsageReference}' used by '${displayedUsageSourcePath}' resolves to invalid texture reference '${displayedResolvedReference}'.`,
        });
        continue;
      }
      addDiagnostic({
        severity: "error",
        code: resolved.status === "cycle" ? "texture-variable-cycle" : "missing-texture-variable",
        path: contextRoot.file.normalizedPath,
        reference: displayedResolvedReference,
        message:
          resolved.status === "cycle"
            ? `Texture variable '${displayedResolvedReference}' used by '${displayedUsageSourcePath}' resolves through a cycle in this model context.`
            : `Texture variable '${displayedResolvedReference}' used by '${displayedUsageSourcePath}' is not defined by this model context or its local parents.`,
      });
    }
    if (modelGraphLimitReached) {
      break;
    }
  }

  const boundedModelCycleReference = (cycle: readonly string[]): string => {
    let result = "";
    for (let index = 0; index <= cycle.length; index += 1) {
      const path = cycle[index % cycle.length] ?? "";
      const modelId = modelsByPath.get(path)?.id ?? path;
      const addition = `${index === 0 ? "" : " -> "}${modelId}`;
      if (result.length + addition.length <= options.limits.maxDiagnosticTextLength) {
        result += addition;
        continue;
      }
      const omitted = cycle.length - index + 1;
      const suffix = ` -> … (${omitted} model${omitted === 1 ? "" : "s"} omitted)`;
      return `${result.slice(
        0,
        Math.max(0, options.limits.maxDiagnosticTextLength - suffix.length),
      )}${suffix}`;
    }
    return result;
  };
  const visitedParents = new Set<string>();
  parentCycleTraversal: for (const rootPath of [...modelsByPath.keys()].sort(compareCodeUnits)) {
    if (modelGraphLimitReached) {
      break;
    }
    if (visitedParents.has(rootPath)) {
      continue;
    }
    const path: string[] = [];
    const activeIndex = new Map<string, number>();
    let current: string | undefined = rootPath;
    while (current && !visitedParents.has(current)) {
      if (!consumeModelGraphOperations(1, rootPath)) {
        break parentCycleTraversal;
      }
      const cycleStart = activeIndex.get(current);
      if (cycleStart !== undefined) {
        const cycle = canonicalCycle(path.slice(cycleStart));
        const first = cycle[0];
        if (first) {
          const reference = boundedModelCycleReference(cycle);
          addDiagnostic({
            severity: "error",
            code: "model-parent-cycle",
            path: first,
            reference,
            source: first,
            message: `Model parent references form a cycle: ${reference}.`,
          });
        }
        break;
      }
      activeIndex.set(current, path.length);
      path.push(current);
      current = parentEdges.get(current);
    }
    for (const visited of path) {
      visitedParents.add(visited);
    }
  }

  const soundValidation = validateResourcepackSounds({
    files: projectFiles,
    localPaths,
    limits: options.limits,
    addDiagnostic,
  });
  parsedJsonFiles += soundValidation.parsedJsonFiles;
  checkedReferences += soundValidation.checkedReferences;
  validationComplete &&= soundValidation.soundValidationComplete;
  if (!soundValidation.soundValidationComplete) {
    incompleteReasons.add("sound-validation-incomplete");
  }
  const exceededLimits = [
    ...new Set([...processingExceededLimits, ...soundValidation.exceededLimits]),
  ].sort(compareCodeUnits);
  if (exceededLimits.length > 0) incompleteReasons.add("limit-exceeded");
  if (
    validationComplete &&
    parsedJsonFiles <= packMetadata.length &&
    !pngFiles.some((file) => file.normalizedPath.startsWith("assets/")) &&
    soundValidation.inspectedSoundFiles === 0 &&
    projectFiles.some((file) => file.normalizedPath.startsWith("assets/")) &&
    collector.finish().errorCount === 0
  ) {
    validationComplete = false;
    incompleteReasons.add("no-recognized-pack-content");
    addDiagnostic({
      severity: "warning",
      code: "no-recognized-pack-content",
      path: "assets/",
      reference: null,
      message: "No supported assets were inspected. Check directory names and file extensions.",
    });
  }
  const summary = collector.finish();

  return {
    schemaVersion: 1,
    edition: "java",
    version: options.version,
    valid: summary.errorCount === 0,
    totalFiles: projectFiles.length,
    processedFiles: projectFiles.length,
    validationComplete,
    validationIncompleteReasons: [...incompleteReasons].sort(compareCodeUnits),
    unsupportedReferenceKinds: [...unsupportedReferenceKinds].sort(compareCodeUnits),
    appliedLimits: { ...options.limits, maxDiagnostics: options.limit },
    exceededLimits,
    modelFiles: modelsByPath.size,
    packMetadataFiles: packMetadata.length,
    blockstateFiles,
    itemDefinitionFiles: itemDefinitions.length,
    soundDefinitionFiles: soundValidation.soundDefinitionFiles,
    soundEvents: soundValidation.soundEvents,
    soundFileReferences: soundValidation.soundFileReferences,
    soundEventReferences: soundValidation.soundEventReferences,
    soundFiles: soundValidation.soundFiles,
    inspectedSoundFiles: soundValidation.inspectedSoundFiles,
    soundValidationComplete: soundValidation.soundValidationComplete,
    soundValidationIncompleteReasons: soundValidation.incompleteReasons,
    pngFiles: pngFiles.length,
    inspectedPngFiles,
    pngValidationComplete,
    pngValidationIncompleteReasons: [...pngValidationIncompleteReasons].sort(compareCodeUnits),
    pngExceededLimits: [...pngExceededLimits].sort(compareCodeUnits),
    binaryFiles: projectFiles.filter((file) => binaryAssetPath(file.normalizedPath)).length,
    parsedJsonFiles,
    checkedReferences,
    errorCount: summary.errorCount,
    warningCount: summary.warningCount,
    diagnosticTotal: summary.diagnosticTotal,
    retainedDiagnosticCount: summary.diagnostics.length,
    omittedDiagnosticCount: summary.diagnosticTotal - summary.diagnostics.length,
    truncated: summary.diagnosticTotal > summary.diagnostics.length,
    diagnostics: summary.diagnostics,
    notes: resourcepackValidationNotes(options.version),
  };
}
