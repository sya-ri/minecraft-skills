import { describe, expect, it } from "vitest";
import {
  defaultResourcepackProjectValidationLimits,
  getVersionDetail,
  resolveResourcepackProjectValidationLimits,
  validateResourcepackProject,
} from "./index.js";

const version = "1.21";
const packMetadata = {
  path: "pack.mcmeta",
  content: {
    pack: {
      pack_format: getVersionDetail("java", version).packFormats.resource,
      description: "Resourcepack coverage fixture",
    },
  },
};
const blockstate = "assets/example/blockstates/widget.json";

describe("resourcepack metadata and blockstate coverage", () => {
  it("distinguishes dependencies of embedded models from local and vanilla errors", () => {
    const files = [
      { path: blockstate, content: { variants: { "": { model: "another_mod:block/panel" } } } },
    ];
    expect(validateResourcepackProject({ version, files })).toMatchObject({
      valid: false,
      diagnostics: [{ code: "missing-blockstate-model" }],
    });
    expect(validateResourcepackProject({ version, files, embeddedAssets: true })).toMatchObject({
      valid: true,
      validationComplete: false,
      validationIncompleteReasons: ["external-reference"],
      diagnostics: [
        {
          code: "external-reference-unverified",
          severity: "warning",
          reference: "another_mod:block/panel",
        },
      ],
    });
    const local = validateResourcepackProject({
      version,
      embeddedAssets: true,
      files: [
        ...files,
        { path: "assets/another_mod/lang/en_us.json", content: {} },
        {
          path: "assets/example/models/item/vanilla.json",
          content: { parent: "block/invalid_vanilla_parent_fixture" },
        },
      ],
    });
    expect(local.errorCount).toBe(2);
    expect(local.warningCount).toBe(0);
    expect(validateResourcepackProject({ version, embeddedAssets: true, files: [] })).toMatchObject(
      {
        valid: false,
        diagnostics: [{ code: "no-pack-content" }],
      },
    );
  });

  it("validates metadata with the existing target-version schema for object and text input", () => {
    for (const content of [packMetadata.content, JSON.stringify(packMetadata.content)]) {
      expect(
        validateResourcepackProject({ version, files: [{ path: "pack.mcmeta", content }] }),
      ).toMatchObject({
        valid: true,
        validationComplete: true,
        validationIncompleteReasons: [],
        packMetadataFiles: 1,
        parsedJsonFiles: 1,
        diagnostics: [],
      });
    }
    for (const content of [
      "PRIVATE_CONTENT",
      {},
      null,
      { pack: { pack_format: 0, description: "wrong" } },
    ]) {
      const result = validateResourcepackProject({
        version,
        files: [{ path: "pack.mcmeta", content }],
      });
      expect(result.valid).toBe(false);
      expect(JSON.stringify(result.diagnostics)).not.toContain("PRIVATE_CONTENT");
      expect(result.diagnostics).toContainEqual(
        expect.objectContaining({
          code: "invalid-pack-metadata",
          path: "pack.mcmeta",
        }),
      );
    }
  });

  it("allows partial projects while reporting missing metadata as incomplete", () => {
    for (const files of [[], [{ path: "pack.mcmeta" }]]) {
      expect(validateResourcepackProject({ version, files })).toMatchObject({
        valid: true,
        validationComplete: false,
        validationIncompleteReasons: ["pack-metadata-unavailable"],
        diagnostics: [],
      });
    }
  });

  it("checks variants and multipart applications against local and versioned vanilla models", () => {
    const result = validateResourcepackProject({
      version,
      files: [
        packMetadata,
        { path: "assets/example/models/block/widget.json", content: {} },
        {
          path: blockstate,
          content: {
            variants: {
              "": { model: "example:block/widget" },
              "facing=north": [{ model: "minecraft:block/stone" }, { model: "block/dirt" }],
            },
            multipart: [
              { when: { north: "true" }, apply: { model: "example:block/widget" } },
              { apply: [{ model: "minecraft:block/stone" }] },
            ],
          },
        },
      ],
    });
    expect(result).toMatchObject({
      valid: true,
      validationComplete: true,
      blockstateFiles: 1,
      parsedJsonFiles: 3,
      checkedReferences: 5,
      diagnostics: [],
    });

    const files = [
      { path: blockstate, content: { variants: { "": { model: "minecraft:block/crafter" } } } },
    ];
    expect(validateResourcepackProject({ version: "1.21", files }).valid).toBe(true);
    expect(validateResourcepackProject({ version: "1.20.1", files }).diagnostics).toContainEqual(
      expect.objectContaining({ code: "missing-blockstate-model" }),
    );
  });

  it("retains the source of missing references and rejects malformed applications", () => {
    const result = validateResourcepackProject({
      version,
      files: [
        packMetadata,
        {
          path: blockstate,
          content: {
            variants: {
              "facing=north": [{ model: "example:missing" }, { model: "example:../unsafe" }],
              "facing=south": [],
              "facing=east": { model: 7 },
            },
            multipart: [{ apply: { model: "example:missing" } }, {}, null],
          },
        },
      ],
    });
    expect(result.valid).toBe(false);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "missing-blockstate-model",
        reference: "example:missing",
        source: '$.variants["facing=north"][0].model',
      }),
    );
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "missing-blockstate-model",
        source: "$.multipart[0].apply.model",
      }),
    );
    expect(
      result.diagnostics.filter((entry) => entry.code === "invalid-blockstate-model"),
    ).toHaveLength(5);
    const containers = validateResourcepackProject({
      version,
      files: [packMetadata, { path: blockstate, content: { variants: [], multipart: {} } }],
    });
    expect(containers.diagnostics.map((entry) => entry.source)).toEqual([
      "$.multipart",
      "$.variants",
    ]);
  });

  it("validates a blockstate-selected parent model in its own texture context", () => {
    const files = [
      packMetadata,
      {
        path: "assets/example/models/block/base.json",
        content: {
          elements: [{ faces: { north: { texture: "#surface" } } }],
        },
      },
      {
        path: "assets/example/models/block/child.json",
        content: {
          parent: "example:block/base",
          textures: { surface: "minecraft:block/stone" },
        },
      },
    ];
    expect(validateResourcepackProject({ version, files }).valid).toBe(true);
    const result = validateResourcepackProject({
      version,
      files: [
        ...files,
        { path: blockstate, content: { variants: { "": { model: "example:block/base" } } } },
      ],
    });
    expect(result.valid).toBe(false);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "missing-texture-variable",
        path: "assets/example/models/block/base.json",
      }),
    );
  });

  it("reports unsupported asset graphs, overlays, and metadata as completeness gaps", () => {
    const result = validateResourcepackProject({
      version,
      files: [
        {
          path: "pack.mcmeta",
          content: {
            ...packMetadata.content,
            overlays: {
              entries: [{ directory: "overlay", formats: packMetadata.content.pack.pack_format }],
            },
            filter: { block: [{ namespace: "minecraft" }] },
          },
        },
        ...["font", "fonts", "atlases", "particles", "equipment", "shaders", "post_effect"].map(
          (category) => ({
            path: `assets/example/${category}/test.json`,
            content: {},
          }),
        ),
        { path: "assets/example/textures/test.png.mcmeta", content: { animation: {} } },
        { path: "overlay/assets/example/models/block/test.json", content: {} },
      ],
    });
    expect(result.valid).toBe(true);
    expect(result.validationComplete).toBe(false);
    expect(result.validationIncompleteReasons).toEqual(["unsupported-reference-kind"]);
    expect(result.unsupportedReferenceKinds).toEqual([
      "asset-metadata",
      "atlas",
      "equipment",
      "font",
      "pack-filters",
      "pack-overlays",
      "particle",
      "post-effect",
      "shader",
    ]);
    expect(
      validateResourcepackProject({
        version,
        files: [packMetadata, { path: "assets/example/constructor/test.json", content: {} }],
      }).unsupportedReferenceKinds,
    ).toEqual([]);
  });

  it("rejects malformed JSON in known assets without reporting the source text", () => {
    const paths = [
      "lang/en_us.json",
      "font/default.json",
      "fonts/default.json",
      "atlases/blocks.json",
      "particles/widget.json",
      "equipment/widget.json",
      "shaders/core/widget.json",
      "post_effect/widget.json",
      "textures/item/widget.png.mcmeta",
    ].map((path) => `assets/example/${path}`);
    const result = validateResourcepackProject({
      version,
      files: [packMetadata, ...paths.map((path) => ({ path, content: "private-text" }))],
    });
    expect(result).toMatchObject({
      valid: false,
      errorCount: paths.length,
      parsedJsonFiles: 1,
      validationIncompleteReasons: ["unsupported-reference-kind"],
    });
    expect(result.diagnostics.map((entry) => entry.path).sort()).toEqual(paths.sort());
    for (const diagnostic of result.diagnostics) {
      expect(diagnostic.code).toBe("invalid-json");
      expect(diagnostic.message).not.toContain("private-text");
    }
  });

  it("counts known JSON objects once and leaves custom formats and non-JSON assets alone", () => {
    const result = validateResourcepackProject({
      version,
      files: [
        packMetadata,
        { path: "assets/example/lang/en_us.json", content: '{"key":"value"}' },
        { path: "assets/example/font/default.json", content: { providers: [] } },
        { path: "assets/example/textures/item/widget.png.mcmeta", content: "{}" },
        { path: "assets/example/font/widget.ttf", content: "binary" },
        { path: "assets/example/shaders/core/widget.vsh", content: "void main() {}" },
        { path: "assets/example/custom/widget.json", content: "{" },
        { path: "assets/example/constructor/widget.json", content: "{" },
        { path: "assets/example/sounds.json", content: "{}" },
      ],
    });
    expect(result).toMatchObject({
      valid: true,
      parsedJsonFiles: 5,
      checkedReferences: 0,
      validationComplete: false,
      unsupportedReferenceKinds: ["asset-metadata", "font", "shader"],
      diagnostics: [],
    });
  });

  it("reports omitted auxiliary JSON as incomplete without rejecting partial projects", () => {
    const result = validateResourcepackProject({
      version,
      files: [
        packMetadata,
        { path: "assets/example/lang/en_us.json" },
        { path: "assets/example/font/default.json" },
        { path: "assets/example/textures/item/widget.png.mcmeta" },
      ],
    });
    expect(result).toMatchObject({
      valid: true,
      parsedJsonFiles: 1,
      validationComplete: false,
      validationIncompleteReasons: ["content-unavailable", "unsupported-reference-kind"],
      diagnostics: [],
    });
  });

  it("applies the shared limits before reporting auxiliary JSON errors", () => {
    const result = validateResourcepackProject({
      version,
      limits: { maxContentDepth: 3 },
      files: [
        { path: "assets/example/lang/en_us.json", content: "{" },
        { path: "assets/example/font/default.json", content: '{"providers":[{"type":"space"}]}' },
      ],
    });
    expect(result).toMatchObject({
      valid: false,
      processedFiles: 0,
      parsedJsonFiles: 0,
      exceededLimits: ["maxContentDepth"],
      diagnostics: [{ code: "resourcepack-validation-limit-exceeded" }],
    });
  });

  it("checks the same object root for supplied JSON text and parsed contents", () => {
    for (const content of ["[]", [], "null", null]) {
      expect(
        validateResourcepackProject({
          version,
          files: [packMetadata, { path: "assets/example/lang/en_us.json", content }],
        }),
      ).toMatchObject({
        valid: false,
        parsedJsonFiles: 1,
        diagnostics: [{ code: "invalid-json" }],
      });
    }
  });

  it("keeps missing content and unsupported blockstate formats explicit", () => {
    expect(
      validateResourcepackProject({ version, files: [packMetadata, { path: blockstate }] }),
    ).toMatchObject({
      valid: false,
      blockstateFiles: 1,
      validationComplete: false,
      validationIncompleteReasons: ["content-unavailable"],
    });
    expect(
      validateResourcepackProject({
        version,
        files: [packMetadata, { path: blockstate, content: {} }],
      }),
    ).toMatchObject({
      valid: true,
      validationComplete: false,
      unsupportedReferenceKinds: ["blockstate-format"],
    });
    expect(
      validateResourcepackProject({
        version,
        files: [packMetadata, { path: blockstate, content: "{" }],
      }),
    ).toMatchObject({ valid: false, blockstateFiles: 1 });
  });

  it("uses explicit aggregate budgets without lifting unrelated resource limits", () => {
    const defaults = defaultResourcepackProjectValidationLimits;
    expect(resolveResourcepackProjectValidationLimits(undefined)).toEqual(defaults);
    const limits = {
      maxTextContentCharacters: 37_000_000,
      maxContentNodes: 2_300_000,
      maxModelGraphOperations: 4_500_000,
    };
    expect(
      resolveResourcepackProjectValidationLimits({
        ...limits,
        maxBinaryContentBytes: defaults.maxBinaryContentBytes + 1,
      }),
    ).toEqual({ ...defaults, ...limits });
  });

  it("checks references beyond the default text budget and honors lower limits", () => {
    // Reuse one chunk so this fixture does not allocate a multi-megabyte string.
    const padding = Array<string>(1_024).fill("x".repeat(16 * 1_024));
    const files = [
      packMetadata,
      {
        path: blockstate,
        content: { padding, variants: { "": { model: "example:block/missing" } } },
      },
    ];
    expect(validateResourcepackProject({ version, files })).toMatchObject({
      processedFiles: 0,
      exceededLimits: ["maxTextContentCharacters"],
    });
    expect(
      validateResourcepackProject({
        version,
        files,
        limits: { maxTextContentCharacters: 18_000_000 },
      }),
    ).toMatchObject({
      processedFiles: 2,
      exceededLimits: [],
      valid: false,
      diagnostics: [{ code: "missing-blockstate-model" }],
    });
    const limits = {
      maxTextContentCharacters: 256,
      maxContentNodes: 2_048,
      maxModelGraphOperations: 32,
    };
    expect(validateResourcepackProject({ version, files, limits })).toMatchObject({
      appliedLimits: limits,
      processedFiles: 0,
      exceededLimits: ["maxTextContentCharacters"],
    });
  });

  it("bounds raw mcmeta parsing and graph work before schema or reference processing", () => {
    const metadata = {
      pack: packMetadata.content.pack,
      filter: { block: [{ extra: { nested: true } }] },
    };
    const depthLimited = validateResourcepackProject({
      version,
      limits: { maxContentDepth: 4 },
      files: [{ path: "pack.mcmeta", content: JSON.stringify(metadata) }],
    });
    expect(depthLimited).toMatchObject({
      valid: false,
      processedFiles: 0,
      validationComplete: false,
      validationIncompleteReasons: ["limit-exceeded"],
      exceededLimits: ["maxContentDepth"],
    });
    const graphLimited = validateResourcepackProject({
      version,
      limits: { maxModelGraphOperations: 4 },
      files: [
        packMetadata,
        {
          path: blockstate,
          content: {
            variants: { "": Array.from({ length: 20 }, () => ({ model: "example:missing" })) },
          },
        },
      ],
    });
    expect(graphLimited.checkedReferences).toBe(2);
    expect(graphLimited.exceededLimits).toEqual(["maxModelGraphOperations"]);
    expect(graphLimited.validationIncompleteReasons).toEqual(["limit-exceeded"]);
    expect(
      graphLimited.diagnostics.filter(
        (entry) => entry.code === "resourcepack-validation-limit-exceeded",
      ),
    ).toHaveLength(1);
  });

  it("bounds diagnostics while retaining occurrence counts and deterministic source order", () => {
    const result = validateResourcepackProject({
      version,
      limit: 2,
      limits: { maxDiagnosticTextLength: 32 },
      files: [
        packMetadata,
        {
          path: blockstate,
          content: {
            multipart: Array.from({ length: 6 }, () => ({
              apply: { model: `example:${"long".repeat(40)}` },
            })),
          },
        },
      ],
    });
    expect(result).toMatchObject({
      errorCount: 6,
      diagnosticTotal: 6,
      retainedDiagnosticCount: 2,
      omittedDiagnosticCount: 4,
      truncated: true,
    });
    for (const diagnostic of result.diagnostics) {
      expect(diagnostic.message.length).toBeLessThanOrEqual(32);
      expect(diagnostic.path.length).toBeLessThanOrEqual(32);
      expect(diagnostic.reference?.length).toBeLessThanOrEqual(32);
    }
  });

  it("rejects unsafe blockstate paths and preserves duplicate-file diagnostics", () => {
    const result = validateResourcepackProject({
      version,
      files: [
        packMetadata,
        { path: "assets/Example/blockstates/test.json", content: { variants: {} } },
        { path: "assets/example/blockstates/../test.json", content: { variants: {} } },
        { path: blockstate, content: { variants: {} } },
        { path: blockstate, content: { variants: {} } },
      ],
    });
    expect(result.valid).toBe(false);
    expect(result.diagnostics.map((entry) => entry.code)).toEqual(
      expect.arrayContaining([
        "invalid-resource-path",
        "invalid-project-path",
        "duplicate-file-path",
      ]),
    );
  });
});

describe("resourcepack texture metadata", () => {
  const texture = {
    path: "assets/example/textures/item/widget.png",
    // Transparent 16-by-32 RGBA image with two square animation frames.
    content: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAABAAAAAgCAYAAAAbifjMAAAAGElEQVR4nGNgGAWjYBSMglEwCkbBKEAFAAggAAGm0bC9AAAAAElFTkSuQmCC",
      "base64",
    ),
  };
  const metadataPath = `${texture.path}.mcmeta`;
  const invalid = { path: metadataPath, content: '{"animation":{"frames":[0,2]}}' };

  it("checks the paired PNG dimensions regardless of file order", () => {
    const valid = { path: metadataPath, content: { animation: { frames: [0, 1] } } };
    for (const files of [[texture], [valid, texture], [texture, valid]]) {
      expect(
        validateResourcepackProject({ version, files: [packMetadata, ...files] }),
      ).toMatchObject({
        valid: true,
        validationComplete: true,
        parsedJsonFiles: files.length,
        inspectedPngFiles: 1,
        unsupportedReferenceKinds: [],
        diagnostics: [],
      });
    }
    for (const files of [
      [texture, invalid],
      [invalid, texture],
    ]) {
      const result = validateResourcepackProject({ version, files: [packMetadata, ...files] });
      expect(result).toMatchObject({
        valid: false,
        errorCount: 1,
        parsedJsonFiles: 2,
        diagnostics: [
          {
            severity: "error",
            code: "invalid-texture-metadata",
            path: metadataPath,
            reference: texture.path,
            source: "/animation/frames/1",
          },
        ],
      });
    }
  });

  it("does not infer dimensions from another path, namespace, or missing bytes", () => {
    for (const files of [
      [],
      [{ ...texture, path: texture.path.replace("example", "elsewhere") }],
      [{ ...texture, path: texture.path.replace("/item/", "/block/") }],
      [{ path: texture.path }],
    ]) {
      expect(
        validateResourcepackProject({ version, files: [packMetadata, invalid, ...files] }),
      ).toMatchObject({
        valid: true,
        validationComplete: false,
        unsupportedReferenceKinds: ["asset-metadata"],
      });
    }
  });

  it("preserves duplicate and invalid PNG diagnostics without inferring metadata errors", () => {
    const corrupted = Buffer.from(texture.content);
    corrupted[42] = 0;
    const parsed = { path: metadataPath, content: { animation: { frames: [2] } } };
    for (const { files, code } of [
      { files: [texture, texture, invalid], code: "duplicate-file-path" },
      { files: [texture, parsed, parsed], code: "duplicate-file-path" },
      { files: [{ ...texture, content: corrupted }, invalid], code: "png.crc-mismatch" },
    ]) {
      const result = validateResourcepackProject({ version, files: [packMetadata, ...files] });
      expect(result).toMatchObject({
        valid: false,
        validationComplete: false,
        unsupportedReferenceKinds: ["asset-metadata"],
      });
      expect(result.diagnostics.map((entry) => entry.code)).toEqual([code]);
    }
  });

  it("leaves future fields and oversized frame lists incomplete", () => {
    for (const animation of [{ future: true }, { frames: Array(100_001).fill(2) }]) {
      const result = validateResourcepackProject({
        version,
        files: [packMetadata, texture, { path: metadataPath, content: { animation } }],
      });
      expect(result).toMatchObject({
        valid: true,
        validationComplete: false,
        unsupportedReferenceKinds: ["asset-metadata"],
        diagnostics: [],
      });
    }
  });

  it("does not read accessors or proxies in caller-provided language files", () => {
    const fail = (): never => {
      throw new Error("Unexpected language access");
    };
    for (const content of [
      Object.defineProperty({}, "title", { get: fail, enumerable: true }),
      new Proxy({}, { ownKeys: fail }),
    ]) {
      const report = validateResourcepackProject({
        version,
        files: [packMetadata, { path: "assets\\demo\\lang\\en_us.json", content }],
      });
      expect(report.validationIncompleteReasons).toContain("content-unavailable");
    }
  });

  it("does not read accessors or proxies in caller-provided texture metadata", () => {
    const fail = (): never => {
      throw new Error("Unexpected metadata access");
    };
    for (const animation of [
      Object.defineProperty({}, "frames", { get: fail }),
      Object.defineProperty({}, "frames", { get: fail, enumerable: true }),
      { frames: Object.defineProperty([], 0, { get: fail }) },
      new Proxy({}, { ownKeys: fail }),
    ]) {
      const result = validateResourcepackProject({
        version,
        files: [packMetadata, texture, { path: metadataPath, content: { animation } }],
      });
      expect(result).toMatchObject({
        valid: true,
        validationComplete: false,
        validationIncompleteReasons: ["content-unavailable", "unsupported-reference-kind"],
      });
    }
  });

  it("applies shared diagnostic limits to distinct metadata errors", () => {
    const result = validateResourcepackProject({
      version,
      limit: 1,
      files: [
        packMetadata,
        texture,
        { path: metadataPath, content: { animation: { frames: [2, 3, 4], future: true } } },
      ],
    });
    expect(result).toMatchObject({
      valid: false,
      validationComplete: false,
      errorCount: 3,
      omittedDiagnosticCount: 2,
      truncated: true,
      diagnostics: [{ code: "invalid-texture-metadata", source: "/animation/frames/0" }],
    });
    const capped = validateResourcepackProject({
      version,
      limit: 2,
      files: [
        packMetadata,
        texture,
        { path: metadataPath, content: { animation: { frames: Array(101).fill(2) } } },
      ],
    });
    expect(capped).toMatchObject({
      errorCount: 100,
      retainedDiagnosticCount: 2,
      omittedDiagnosticCount: 98,
    });
  });
});
