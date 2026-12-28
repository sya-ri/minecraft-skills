import { describe, expect, it } from "vitest";
import {
  defaultDatapackProjectValidationLimits,
  resolveDatapackProjectValidationLimits,
  validateDatapackProject,
} from "./index.js";

const packMetadata = {
  path: "pack.mcmeta",
  content: { pack: { pack_format: 48, description: "Datapack project validation fixture" } },
};

describe("datapack recipe output expectations", () => {
  const path = "data/example/recipe/tools/arrows.json";
  const expected = { recipe: "example:tools/arrows", item: "minecraft:spectral_arrow", count: 4 };
  const recipe = {
    type: "minecraft:crafting_shaped",
    pattern: ["AA"],
    key: { A: { item: "minecraft:arrow" } },
    result: { id: expected.item, count: 4 },
  };

  it.each([
    ["minecraft:dirt", 4],
    ["minecraft:spectral_arrow", 3],
  ] as const)("rejects an unexpected output of %s x%d only when requested", (id, count) => {
    const content = JSON.stringify({ ...recipe, result: { id, count } });
    const input = { version: "1.21", files: [packMetadata, { path, content }] };
    expect(validateDatapackProject(input).valid).toBe(true);
    const result = validateDatapackProject({ ...input, expectedRecipeResults: [expected] });
    expect(result.valid).toBe(false);
    expect(result.invalidContentFiles).toBe(1);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "recipe-result-mismatch",
        path,
        reference: expected.recipe,
        source: "$.result",
        message: `Expected ${expected.item} x4, got ${id} x${count}.`,
      }),
    );
  });

  it.each([
    ["1.20.4", 26, "crafting_shaped", { item: "spectral_arrow", count: 4 }, undefined, 4],
    ["1.20.4", 26, "stonecutting", "spectral_arrow", 4, 4],
    ["1.20.4", 26, "smelting", "spectral_arrow", undefined, 1],
    ["1.20.5", 41, "crafting_shaped", { id: "spectral_arrow", count: 4 }, undefined, 4],
    ["1.21", 48, "crafting_shaped", { id: "spectral_arrow" }, undefined, 1],
    ["26.2", 107, "crafting_shapeless", { id: expected.item, count: 4 }, undefined, 4],
  ] as const)(
    "checks Java %s (format %d) %s output",
    (version, format, type, output, rootCount, count) => {
      const directory = format >= 48 ? "recipe" : "recipes";
      const result = validateDatapackProject({
        version,
        files: [
          { path: "pack.mcmeta", content: { pack: { pack_format: format, description: "test" } } },
          {
            path: `data/example/${directory}/tools/arrows.json`,
            content: {
              type: `minecraft:${type}`,
              result: output,
              ...(rootCount === undefined ? {} : { count: rootCount }),
            },
          },
        ],
        expectedRecipeResults: [{ ...expected, count }],
      });
      expect(result.valid).toBe(true);
      expect(result.validationIncompleteReasons).toContain("unsupported-reference-kind");
    },
  );

  it.each([
    { path, content: { ...recipe, type: "example:custom" } },
    { path, content: { ...recipe, result: {} } },
    { path, content: { ...recipe, result: { item: expected.item, count: 4 } } },
    { path, content: { ...recipe, result: { id: expected.item, count: null } } },
    { path },
    { path: "data/example/recipe/other.json", content: recipe },
  ])("fails an unverifiable expectation for $path (case %#)", (file) => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [packMetadata, file],
      expectedRecipeResults: [expected],
    });
    expect(result.valid).toBe(false);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ path, code: "recipe-result-unverified", severity: "error" }),
    );
  });

  it("does not treat a root recipe as authoritative when an overlay may override it", () => {
    const input = {
      version: "1.21",
      files: [
        {
          ...packMetadata,
          content: {
            ...packMetadata.content,
            overlays: { entries: [{ directory: "overlay", formats: 48 }] },
          },
        },
        { path, content: recipe },
        {
          path: `overlay/${path}`,
          content: { ...recipe, result: { id: expected.item, count: 8 } },
        },
      ],
    };
    expect(validateDatapackProject(input)).toMatchObject({
      valid: true,
      validationComplete: false,
    });
    const result = validateDatapackProject({ ...input, expectedRecipeResults: [expected] });
    expect(result.valid).toBe(false);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "recipe-result-unverified",
        path: "pack.mcmeta",
        reference: expected.recipe,
        source: "$.overlays.entries",
      }),
    );
  });

  it("does not confirm a transmute result that depends on the input stack", () => {
    const result = validateDatapackProject({
      version: "26.3",
      files: [
        { path: "pack.mcmeta", content: { pack: { pack_format: 121, description: "test" } } },
        {
          path,
          content: {
            type: "minecraft:crafting_transmute",
            add_material_count_to_result: true,
            result: recipe.result,
          },
        },
      ],
      expectedRecipeResults: [expected],
    });
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ path, code: "recipe-result-unverified", severity: "error" }),
    );
  });

  it("counts all failed expectations even when only one diagnostic is retained", () => {
    const result = validateDatapackProject({
      version: "1.21",
      limit: 1,
      limits: { maxDiagnosticTextLength: 32 },
      files: [packMetadata, { path, content: recipe }],
      expectedRecipeResults: [
        { ...expected, count: 1 },
        { ...expected, recipe: "example:absent" },
      ],
    });
    expect(result.valid).toBe(false);
    expect(result.errorCount).toBe(2);
    expect(result.invalidContentFiles).toBe(1);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]?.message.length).toBeLessThanOrEqual(32);
    expect(result.truncated).toBe(true);
  });

  it("rejects malformed, oversized or duplicate expectations before comparison", () => {
    for (const invalid of [
      null,
      [null],
      [{ ...expected, extra: 1 }],
      [{ ...expected, count: "1" }],
      [{ ...expected, count: 0 }],
      [{ ...expected, count: 1.5 }],
      [{ ...expected, item: "a".repeat(defaultDatapackProjectValidationLimits.maxPathLength + 1) }],
      [{ ...expected, recipe: "..:invalid" }],
      [{ ...expected, item: "minecraft:../invalid" }],
      [{ ...expected, recipe: "invalid id" }],
      [
        { ...expected, recipe: "arrows" },
        { ...expected, recipe: "minecraft:arrows" },
      ],
      Array(defaultDatapackProjectValidationLimits.maxFiles + 1),
    ]) {
      expect(() =>
        validateDatapackProject({
          version: "1.21",
          files: [],
          expectedRecipeResults: invalid as never,
        }),
      ).toThrow(/expectedRecipeResults/);
    }
  });
});

describe("datapack project validation", () => {
  it("validates local functions, tags, registry entries, and advancement parents", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        {
          path: "data/example/function/root.mcfunction",
          content: [
            "function example:child",
            "execute as @a run function #example:loaders",
            "schedule function example:child 1t",
          ].join("\n"),
        },
        { path: "data/example/function/child.mcfunction", content: "say safe" },
        {
          path: "data/example/tags/function/loaders.json",
          content: { values: ["example:child"] },
        },
        {
          path: "data/example/tags/item/tools.json",
          content: { values: ["minecraft:stone"] },
        },
        { path: "data/example/advancement/root.json", content: {} },
        {
          path: "data/example/advancement/child.json",
          content: { parent: "example:root" },
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.validationComplete).toBe(true);
    expect(result.checkedReferences).toBe(6);
    expect(result.resolvedReferences).toBe(6);
    expect(result.missingReferences).toBe(0);
    expect(result.tagFiles).toBe(2);
    expect(result.functionFiles).toBe(2);
    expect(result.advancementFiles).toBe(2);
    expect(result.diagnostics).toEqual([]);
  });

  it("reports missing project metadata and required local or vanilla references", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        {
          path: "data/example/function/root.mcfunction",
          content: "function example:missing\nfunction #example:missing_tag",
        },
        {
          path: "data/example/advancement/child.json",
          content: { parent: "minecraft:not_a_real_advancement" },
        },
        {
          path: "data/example/tags/item/broken.json",
          content: { values: ["minecraft:not_a_real_item"] },
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.missingReferences).toBe(4);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(
      expect.arrayContaining([
        "pack-metadata-missing",
        "missing-datapack-reference",
        "missing-registry-entry",
      ]),
    );
  });

  it("keeps parser excerpts out of metadata diagnostics", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [{ path: "pack.mcmeta", content: "PRIVATE_CONTENT" }],
    });
    expect(result.diagnostics).toMatchObject([{ code: "invalid-json-content" }]);
    expect(JSON.stringify(result.diagnostics)).not.toContain("PRIVATE_CONTENT");
  });

  it("distinguishes optional missing entries from unverified external dependencies", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        {
          path: "data/example/tags/function/load.json",
          content: {
            values: [
              { id: "example:missing", required: false },
              { id: "another_pack:optional", required: false },
              "external_pack:startup",
            ],
          },
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.validationComplete).toBe(false);
    expect(result.optionalMissingReferences).toBe(2);
    expect(result.unverifiedReferences).toBe(1);
    expect(result.validationIncompleteReasons).toContain("external-reference");
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        severity: "warning",
        code: "external-reference-unverified",
        reference: "external_pack:startup",
      }),
    );
  });

  it("validates tag structure even when the versioned file schema is unavailable", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        {
          path: "data/example/tags/function/load.json",
          content: {
            replace: "yes",
            values: [{ id: "example:startup", required: "no" }],
          },
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.invalidContentFiles).toBe(1);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-tag-replace", source: "$.replace" }),
    );
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-tag-entry", source: "$.values[0]" }),
    );
  });

  it("detects tag and advancement parent cycles", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        {
          path: "data/example/tags/function/a.json",
          content: { values: ["#example:b"] },
        },
        {
          path: "data/example/tags/function/b.json",
          content: { values: ["#example:a"] },
        },
        {
          path: "data/example/advancement/a.json",
          content: { parent: "example:b" },
        },
        {
          path: "data/example/advancement/b.json",
          content: { parent: "example:a" },
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.detectedCycles).toBe(2);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(
      expect.arrayContaining(["tag-reference-cycle", "advancement-parent-cycle"]),
    );
  });

  it("keeps tag-cycle graphs isolated by registry category", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        {
          path: "data/example/tags/function/a.json",
          content: { values: ["#example:b"] },
        },
        { path: "data/example/tags/function/b.json", content: { values: [] } },
        {
          path: "data/example/tags/item/b.json",
          content: { values: ["#example:a"] },
        },
        { path: "data/example/tags/item/a.json", content: { values: [] } },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.checkedReferences).toBe(2);
    expect(result.detectedCycles).toBe(0);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).not.toContain(
      "tag-reference-cycle",
    );
  });

  it("rejects unsafe and portable duplicate paths", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        { path: "data/example/function/test.mcfunction", content: "say one" },
        { path: "data/example/function/Test.mcfunction", content: "say two" },
        { path: "data/example/function/alias.mcfunction", content: "say modern" },
        { path: "data/example/functions/alias.mcfunction", content: "say legacy" },
        { path: "data\\example\\function\\unsafe.mcfunction", content: "say unsafe" },
        { path: "../outside.json", content: {} },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(
      expect.arrayContaining([
        "duplicate-file-path",
        "unsafe-file-path",
        "wrong-datapack-directory-layout",
      ]),
    );
  });

  it("gates plural and singular datapack directories by the target version", () => {
    const modern = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        { path: "data/example/functions/legacy.mcfunction", content: "say ignored" },
        { path: "data/example/tags/functions/legacy.json", content: { values: [] } },
      ],
    });
    expect(modern.valid).toBe(false);
    expect(
      modern.diagnostics.filter(
        (diagnostic) => diagnostic.code === "wrong-datapack-directory-layout",
      ),
    ).toHaveLength(2);

    const legacyMetadata = {
      path: "pack.mcmeta",
      content: { pack: { pack_format: 41, description: "Legacy layout fixture" } },
    };
    const legacy = validateDatapackProject({
      version: "1.20.6",
      files: [
        legacyMetadata,
        { path: "data/example/functions/root.mcfunction", content: "function #example:load" },
        { path: "data/example/functions/child.mcfunction", content: "say child" },
        {
          path: "data/example/tags/functions/load.json",
          content: { values: ["example:child"] },
        },
      ],
    });
    expect(legacy.valid).toBe(true);
    expect(legacy.checkedReferences).toBe(2);

    const wrongLegacy = validateDatapackProject({
      version: "1.20.6",
      files: [
        legacyMetadata,
        { path: "data/example/function/modern.mcfunction", content: "say ignored" },
      ],
    });
    expect(wrongLegacy.valid).toBe(false);
    expect(wrongLegacy.diagnostics).toContainEqual(
      expect.objectContaining({ code: "wrong-datapack-directory-layout" }),
    );
  });

  it("allows explicitly declared merged-namespace dependencies without hiding uncertainty", () => {
    const result = validateDatapackProject({
      version: "1.21",
      assumeLocalNamespacesComplete: false,
      files: [
        packMetadata,
        {
          path: "data/example/function/root.mcfunction",
          content: "function example:shared\nfunction minecraft:custom_dependency",
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.validationComplete).toBe(false);
    expect(result.missingReferences).toBe(0);
    expect(result.unverifiedReferences).toBe(2);
    expect(result.validationIncompleteReasons).toContain("external-reference");
  });

  it("recognizes only command-position references and reports arbitrary command macros", () => {
    const result = validateDatapackProject({
      version: "26.2",
      files: [
        {
          path: "pack.mcmeta",
          content: { pack: { pack_format: 107, description: "Command scanner fixture" } },
        },
        { path: "data/example/function/child.mcfunction", content: "say child" },
        {
          path: "data/example/function/root.mcfunction",
          content: [
            "say function example:missing now",
            'tellraw @a {"text":"run function example:missing now"}',
            "execute as @s run say run function example:missing now",
            "execute store result score run function run say hi",
            "execute store result score run function run function example:child",
            "execute if function example:child run function example:child",
            "debug function example:child",
            "# CR comment\rfunction example:child",
            "$$(command) example:target",
            "$execute as @s run $(tail)",
          ].join("\n"),
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.checkedReferences).toBe(5);
    expect(result.resolvedReferences).toBe(5);
    expect(result.missingReferences).toBe(0);
    expect(result.validationComplete).toBe(false);
    expect(result.validationIncompleteReasons).toContain("dynamic-reference");
    expect(result.validationIncompleteReasons).not.toContain("unknown-command-root");
    expect(
      result.diagnostics.filter(
        (diagnostic) => diagnostic.code === "dynamic-function-reference-unverified",
      ),
    ).toHaveLength(2);
  });

  it("flags unknown command names as unverified without rejecting custom commands or vanilla aliases", () => {
    const path = "data/example/function/root.mcfunction";
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        {
          path,
          content: [
            "# not_a_command",
            "tp @s ~ ~ ~",
            "minecraft:xp add @s 1",
            "w @a hi",
            "tell @a hi",
            "tm hi",
            "ignored_nonexistent_command abc",
            "addon:custom hello",
            "minecraft:version",
          ].join("\r\n"),
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.validationComplete).toBe(false);
    expect(result.validationIncompleteReasons).toEqual(["unknown-command-root"]);
    expect(result.warningCount).toBe(3);
    expect(result.checkedReferences).toBe(0);
    expect(result.diagnostics).toMatchObject([
      {
        path,
        severity: "warning",
        code: "command-root-unverified",
        source: "line 7",
        line: 7,
        reference: "ignored_nonexistent_command",
      },
      { source: "line 8", reference: "addon:custom" },
      { source: "line 9", reference: "minecraft:version" },
    ]);

    const newer = validateDatapackProject({
      version: "26.2",
      files: [
        {
          path: "pack.mcmeta",
          content: { pack: { pack_format: 107, description: "Command fixture" } },
        },
        { path, content: "minecraft:version" },
      ],
    });
    expect(newer.validationComplete).toBe(true);
    expect(newer.diagnostics).toEqual([]);
  });

  it("bounds unknown command diagnostics and omits arguments", () => {
    const result = validateDatapackProject({
      version: "1.21",
      limit: 1,
      files: [
        packMetadata,
        {
          path: "data/example/function/root.mcfunction",
          content: "bad$(root) private\nother argument",
        },
      ],
    });
    expect(result.warningCount).toBe(2);
    expect(result.omittedDiagnosticCount).toBe(1);
    expect(result.diagnostics).toMatchObject([{ source: "line 1", reference: null }]);
    expect(JSON.stringify(result.diagnostics)).not.toContain("private");
  });

  it("checks continued commands once at their starting line and limits physical lines", () => {
    const files = [
      packMetadata,
      {
        path: "data/example/function/root.mcfunction",
        content: [
          "say ignored \\  ",
          "  function example:text",
          "execu\\",
          "  te as @s run \\",
          "   function example:missing",
        ].join("\n"),
      },
    ];
    const result = validateDatapackProject({ version: "1.21", files });
    expect(result.checkedReferences).toBe(1);
    expect(result.diagnostics).toMatchObject([
      {
        code: "missing-datapack-reference",
        source: "line 3",
        line: 3,
        reference: "example:missing",
      },
    ]);

    const limited = validateDatapackProject({
      version: "1.21",
      files,
      limits: { maxFunctionLines: 4 },
    });
    expect(limited.validationComplete).toBe(false);
    expect(limited.exceededLimits).toContain("maxFunctionLines");
    expect(limited.checkedReferences).toBe(0);
    expect(limited.diagnostics).toMatchObject([
      { code: "function-line-limit-exceeded", source: "line 5", line: 5 },
    ]);
  });

  it("orders physical lines independently of the truncated display source", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        {
          path: "data/example/function/root.mcfunction",
          content: "function example:missing\n".repeat(20),
        },
      ],
      limits: { maxDiagnosticTextLength: 1 },
    });
    expect(result.diagnostics.map((issue) => issue.line)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
    expect(result.diagnostics.every((issue) => issue.source?.length === 1)).toBe(true);
  });

  it("keeps pre-1.20.2 commands separate after a trailing backslash", () => {
    const result = validateDatapackProject({
      version: "1.20.1",
      files: [
        {
          path: "pack.mcmeta",
          content: { pack: { pack_format: 15, description: "Legacy fixture" } },
        },
        {
          path: "data/example/functions/root.mcfunction",
          content: "say text \\\nfunction example:missing",
        },
      ],
    });
    expect(result.diagnostics).toMatchObject([
      { code: "missing-datapack-reference", source: "line 2", reference: "example:missing" },
    ]);
  });

  it("keeps balanced command arguments together before locating execute redirects", () => {
    const result = validateDatapackProject({
      version: "26.2",
      files: [
        {
          path: "pack.mcmeta",
          content: { pack: { pack_format: 107, description: "Command lexer fixture" } },
        },
        {
          path: "data/example/function/root.mcfunction",
          content:
            'execute if block ~ ~ ~ minecraft:chest{Lock:"", Items:[]} run function example:missing',
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.checkedReferences).toBe(1);
    expect(result.missingReferences).toBe(1);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "missing-datapack-reference",
        reference: "example:missing",
      }),
    );
  });

  it("scans long execute modifier chains without reparsing run-like arguments", () => {
    const repeatedModifiers = "as run summon pig ".repeat(4_000);
    const result = validateDatapackProject({
      version: "26.2",
      files: [
        {
          path: "pack.mcmeta",
          content: { pack: { pack_format: 107, description: "Command complexity fixture" } },
        },
        { path: "data/example/function/child.mcfunction", content: "say child" },
        {
          path: "data/example/function/root.mcfunction",
          content: `execute ${repeatedModifiers}run function example:child`,
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.checkedReferences).toBe(1);
    expect(result.resolvedReferences).toBe(1);
  });

  it("reports fixed limit truncation without retaining unbounded diagnostics", () => {
    const result = validateDatapackProject({
      version: "1.21",
      limit: 1,
      limits: { maxFiles: 2, maxGraphOperations: 1 },
      files: [
        packMetadata,
        { path: "data/example/function/root.mcfunction", content: "function example:a" },
        { path: "data/example/function/a.mcfunction", content: "function example:b" },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.validationComplete).toBe(false);
    expect(result.exceededLimits).toContain("maxFiles");
    expect(result.appliedLimits.maxFiles).toBe(2);
    expect(result.retainedDiagnosticCount).toBe(1);
    expect(result.diagnosticTotal).toBeGreaterThanOrEqual(1);
    expect(result.truncated).toBe(true);
  });

  it("bounds aggregate JSON traversal before running file-schema validation", () => {
    const result = validateDatapackProject({
      version: "1.21",
      limits: { maxContentNodes: 6 },
      files: [
        packMetadata,
        {
          path: "data/example/tags/function/load.json",
          content: { values: ["example:startup"] },
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.validationComplete).toBe(false);
    expect(result.exceededLimits).toContain("maxContentNodes");
    expect(result.invalidContentFiles).toBe(1);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "json-content-limit-exceeded",
        path: "data/example/tags/function/load.json",
        source: "maxContentNodes",
      }),
    );
  });

  it("counts strings inside parsed JSON objects toward the text budget", () => {
    const result = validateDatapackProject({
      version: "1.21",
      limits: { maxTextContentCharacters: 20 },
      files: [
        {
          path: "pack.mcmeta",
          content: { pack: { pack_format: 48, description: "bounded" } },
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.exceededLimits).toContain("maxTextContentCharacters");
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "json-content-limit-exceeded",
        path: "pack.mcmeta",
        source: "maxTextContentCharacters",
      }),
    );
  });

  it("keeps unsupported reference graphs explicit instead of claiming completeness", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        {
          path: "data/example/loot_table/reward.json",
          content: { type: "minecraft:empty", pools: [] },
        },
        {
          path: "data/example/advancement/rewarded.json",
          content: { rewards: { function: "example:grant" } },
        },
        { path: "data/example/worldgen/biome/test.json" },
        { path: "data/example/dimension/test.json", content: {} },
        { path: "data/example/enchantment/test.json", content: {} },
        { path: "data/example/enchantment_provider/test.json", content: {} },
        { path: "data/example/trial_spawner/test.json", content: {} },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.validationComplete).toBe(false);
    expect(result.unsupportedReferenceKinds).toEqual([
      "advancement-rewards",
      "dimension",
      "enchantment",
      "enchantment_provider",
      "loot_table",
      "trial_spawner",
      "worldgen/biome",
    ]);
    expect(result.validationIncompleteReasons).toContain("unsupported-reference-kind");
  });

  it("reports pack overlays as unsupported instead of skipping their graphs silently", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        {
          path: "pack.mcmeta",
          content: {
            pack: { pack_format: 48, description: "Overlay fixture" },
            overlays: {
              entries: [
                {
                  directory: "overlay",
                  formats: { min_inclusive: 48, max_inclusive: 48 },
                },
              ],
            },
          },
        },
        {
          path: "overlay/data/example/function/root.mcfunction",
          content: "function example:missing",
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.validationComplete).toBe(false);
    expect(result.unsupportedReferenceKinds).toContain("pack-overlays");
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ code: "pack-overlays-unverified" }),
    );
  });

  it("bounds deep cyclic tag graphs without stack-wide cycle-key work", () => {
    const tagCount = 400;
    const files = Array.from({ length: tagCount }, (_, index) => ({
      path: `data/example/tags/function/tag_${index}.json`,
      content: {
        values: [`#example:tag_${(index + 1) % tagCount}`, "#example:tag_0"],
      },
    }));
    const result = validateDatapackProject({
      version: "1.21",
      limits: { maxGraphOperations: 4_000 },
      files: [packMetadata, ...files],
    });

    expect(result.exceededLimits).not.toContain("maxGraphOperations");
    expect(result.detectedCycles).toBe(tagCount);
    expect(result.validationComplete).toBe(true);
  });

  it("does not claim completeness when a JSON file has no versioned schema", () => {
    const result = validateDatapackProject({
      version: "1.21",
      files: [
        packMetadata,
        { path: "data/example/custom_registry/value.json", content: { custom: true } },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.validationComplete).toBe(false);
    expect(result.validationIncompleteReasons).toContain("file-schema-unavailable");
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        severity: "warning",
        code: "pack-file-schema-unavailable",
      }),
    );
  });

  it("only permits callers to lower published limits", () => {
    const resolved = resolveDatapackProjectValidationLimits({
      maxFiles: defaultDatapackProjectValidationLimits.maxFiles + 1,
      maxGraphOperations: 25,
      maxContentDepth: 0,
    });

    expect(resolved.maxFiles).toBe(defaultDatapackProjectValidationLimits.maxFiles);
    expect(resolved.maxGraphOperations).toBe(25);
    expect(resolved.maxContentDepth).toBe(defaultDatapackProjectValidationLimits.maxContentDepth);
  });
});
