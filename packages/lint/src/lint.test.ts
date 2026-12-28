import {
  closeSync,
  mkdirSync,
  mkdtempSync,
  readSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readBoundedArchiveFile, readBoundedServerProperties } from "./files.js";
import { lint, lintExitCode } from "./index.js";
import { formatLintReport, runLintCli } from "./run.js";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "minecraft-lint-"));
});
afterEach(() => rmSync(root, { force: true, recursive: true }));

function put(path: string, content: string | Buffer) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  return file;
}

function run(...args: string[]) {
  const lines: string[] = [];
  const errors: string[] = [];
  const code = runLintCli(args, {
    write: (line) => lines.push(line),
    error: (line) => errors.push(line),
  });
  return { code, stdout: lines.join("\n"), stderr: errors.join("\n") };
}

describe("standalone lint", () => {
  it("checks the actual project, excluding unrelated repository files", () => {
    put("pack.mcmeta", JSON.stringify({ pack: { pack_format: 48, description: "demo" } }));
    put("data/demo/function/start.mcfunction", "# test\n\nfunction \\\n  demo:missing");
    put("node_modules/private.json", "{");
    const failed = run("datapack", root, "--version", "1.21", "--format", "json");
    expect(failed.code).toBe(1);
    expect(JSON.parse(failed.stdout)).toMatchObject({
      kind: "datapack",
      version: "1.21",
      valid: false,
      errorCount: 1,
      diagnostics: [
        {
          severity: "error",
          line: 3,
          path: "data/demo/function/start.mcfunction",
          reference: "demo:missing",
        },
      ],
    });
    expect(failed.stderr).toBe("");
    expect(run("datapack", root, "--version", "1.21", "--format", "github").stdout).toContain(
      "start.mcfunction,line=3,",
    );
    put("data/demo/function/missing.mcfunction", "say ok");
    expect(run("datapack", root, "--version", "1.21", "--require-complete").code).toBe(0);
  });

  it("checks each requested recipe and reports mismatches as GitHub annotations", () => {
    put("pack.mcmeta", JSON.stringify({ pack: { pack_format: 48, description: "test" } }));
    const recipe = JSON.stringify({
      type: "minecraft:crafting_shapeless",
      ingredients: [{ item: "minecraft:oak_log" }],
      result: { id: "minecraft:oak_planks", count: 4 },
    });
    put("data/demo/recipe/planks.json", recipe);
    put("data/demo/recipe/other.json", recipe);
    const args = [
      "datapack",
      root,
      "--version",
      "1.21",
      "--expect-recipe",
      "demo:planks=oak_planks,4",
      "--expect-recipe",
    ];
    expect(run(...args, "demo:other=minecraft:oak_planks,4").code).toBe(0);
    const mismatch = run(...args, "demo:other=minecraft:stick,4", "--format", "github");
    expect(mismatch.code).toBe(1);
    expect(mismatch.stdout).toContain("other.json,title=recipe-result-mismatch::");
    const malformed = run(...args, "PRIVATE_CONTENT");
    expect(malformed.stderr).toContain("--expect-recipe");
    expect(malformed.stderr).not.toContain("PRIVATE_CONTENT");
    for (const invalid of [
      "demo:other=stone,0",
      "demo:other=stone,1e2",
      "demo:other=stone,1,2",
      "demo:planks=stone,1",
    ]) {
      expect(run(...args, invalid).code).toBe(2);
    }
  });

  it("keeps parser excerpts out of metadata errors without hiding schema locations", () => {
    put("assets/demo/lang/en_us.json", "{}");
    put("pack.mcmeta", "PRIVATE_CONTENT");
    const args = ["resourcepack", root, "--version", "1.21", "--format"];
    for (const format of ["text", "json", "github"]) {
      const result = run(...args, format);
      expect(result.code).toBe(1);
      expect(result.stdout).toContain("invalid-pack-metadata");
      expect(result.stdout).not.toContain("PRIVATE_CONTENT");
    }
    put("pack.mcmeta", "{}");
    const result = run(...args, "json");
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout).diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-pack-metadata", source: "$.pack" }),
    );
  });

  it("identifies unsupported versions without exposing the requested value", () => {
    const result = run("datapack", root, "--version", "PRIVATE_CONTENT");
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("Unsupported Java Edition version.");
    expect(result.stderr).not.toContain("PRIVATE_CONTENT");
  });

  it.each([
    ["datapack", "data/demo/function/start.mcfunction.txt"],
    ["datapack", "data/demo/.gitkeep"],
    ["resourcepack", "assets/.gitkeep"],
    ["assets", "assets/demo/lagn/en_us.json"],
  ])("does not claim full coverage for unrecognized %s content in %s", (kind, path) => {
    put(
      "pack.mcmeta",
      JSON.stringify({ pack: { pack_format: kind === "datapack" ? 48 : 34, description: "test" } }),
    );
    put(path, "{");
    const result = run(kind, root, "--version", "1.21", "--require-complete", "--format", "json");
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({
      validationComplete: false,
      valid: true,
      incompleteReasons: ["no-recognized-pack-content"],
    });
  });

  it("separates complete pack roots from embedded assets", () => {
    const args = [root, "--version", "1.21", "--format", "json"];
    expect(run("assets", ...args).code).toBe(1);
    put("assets/demo/lang/en_us.json", '{"demo.test":"OK"}');
    const pack = run("resourcepack", ...args);
    expect(pack.code).toBe(1);
    expect(pack.stdout).toContain("missing-pack-metadata");
    const embedded = run("assets", ...args);
    expect(embedded.code).toBe(0);
    expect(JSON.parse(embedded.stdout)).toMatchObject({ kind: "assets", valid: true });
    put("assets/demo/lang/en_us.json", '{ "key": PRIVATE_CONTENT }');
    const broken = run("assets", ...args);
    expect(broken.code).toBe(1);
    expect(broken.stdout).toContain("invalid-json");
    expect(broken.stdout).not.toContain("PRIVATE_CONTENT");
    put("assets/demo/lang/en_us.json", '{"menu":{"key":"hidden"}}');
    expect(run("assets", ...args).stdout).toContain("invalid-translation-value");
  });

  it("applies the larger text budget to both reading and checking local assets", () => {
    put("assets/demo/lang/en_us.json", "{}".padEnd(16 * 1_024 * 1_024 + 1));
    const args = ["assets", root, "--version", "1.21"];
    expect(run(...args).code).toBe(2);
    expect(run(...args, "--max-text-bytes", "1.5").stderr).toContain("--max-text-bytes");
    expect(run(...args, "--max-text-bytes", "17000000").code).toBe(0);
    expect(run(...args, "--max-text-bytes", "17000000", "--max-content-nodes", "1").code).toBe(1);
  });

  it("distinguishes missing external resources from local typos in an embedded tree", () => {
    const path = "assets/demo/items/button.json";
    const item = (id: string) => JSON.stringify({ model: { type: "minecraft:model", model: id } });
    put(path, item("addon:item/button"));
    const args = ["assets", root, "--version", "26.2"];
    expect(run(...args).code).toBe(0);
    expect(run(...args, "--require-complete").code).toBe(1);
    expect(run(...args, "--fail-on-warning").stdout).toContain("external-reference-unverified");
    put(path, item("demo:item/button"));
    expect(run(...args).code).toBe(1);
  });

  it("identifies exhausted text budgets without disclosing paths or text", () => {
    put("demo/SKILL.md", "PRIVATE_CONTENT".repeat(80_000));
    const result = run("skill", join(root, "demo"));
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("project budget");
    expect(result.stderr).not.toContain(root);
    expect(result.stderr).not.toContain("PRIVATE_CONTENT");
  });

  it("checks translations across the requested locales", () => {
    put("assets/demo/lang/en_us.json", '{"demo.color":"Color"}');
    const args = [
      "assets",
      root,
      "--version",
      "26.2",
      "--required-locale",
      "en_gb",
      "--fail-on-warning",
    ];
    const missing = run(...args);
    expect(missing.code).toBe(1);
    expect(missing.stdout).toContain("required-locale-unavailable");
    expect(missing.stdout).toContain("assets/demo/lang/en_gb.json");
    const multiple = run(...args, "--required-locale", "fr_fr", "--format", "github");
    expect(multiple.stdout).toContain("fr_fr");
    expect(multiple.stdout).toContain("en_gb");
    expect(multiple.stdout).toContain(
      "::error title=Lint policy::Failed lint policy --fail-on-warning",
    );
    put("assets/demo/lang/en_gb.json", '{"demo.color":"Colour"}');
    expect(run(...args).code).toBe(0);
  });

  it("compares two explicit locales without requiring the default locale", () => {
    put("assets/demo/lang/fr_fr.json", '{"demo.color":"Couleur"}');
    put("assets/demo/lang/de_de.json", '{"demo.color":"Farbe"}');
    const args = [
      "assets",
      root,
      "--version",
      "26.2",
      "--reference-locale",
      "fr_fr",
      "--required-locale",
      "de_de",
      "--fail-on-warning",
    ];
    expect(run(...args).code).toBe(0);
    put("assets/demo/lang/de_de.json", "{}");
    expect(run(...args).code).toBe(1);
  });

  it("assembles short reads before decoding server.properties as UTF-8", () => {
    const content = "\uFEFFmotd=Welcome ★\n";
    const file = put("server.properties", content);
    const result = readBoundedServerProperties(file, {
      read: (fd, buffer, offset, _length, position) => readSync(fd, buffer, offset, 1, position),
    });
    expect(result).toBe(content);
  });

  it.each([
    [0, "archive changed while it was being read"],
    [-1, "invalid local file read length"],
    [4, "invalid local file read length"],
  ] as const)("closes the file and rejects an unexpected read of %i bytes", (length, error) => {
    const file = put("demo.jar", "jar");
    const close = vi.fn(closeSync);
    expect(() =>
      readBoundedArchiveFile(
        file,
        3,
        { command: "test", extension: ".jar" },
        {
          read: () => length,
          close,
        },
      ),
    ).toThrow(error);
    expect(close).toHaveBeenCalledOnce();
  });

  it("reports stable server checks without disclosing property values", () => {
    const file = put("server.properties", "rcon.password=SECRET_MARKER\nserver-port=90000\n");
    const result = run("server-properties", file, "--format", "github");
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("::error ");
    expect(result.stdout).toContain("line=2");
    expect(result.stdout).not.toContain("SECRET_MARKER");
    expect(result.stdout).not.toContain("90000");
    put("server.properties", "server-port=25565\n");
    const clean = lint({ kind: "server-properties", path: file });
    expect(clean.validationComplete).toBe(false);
    expect(lintExitCode(clean)).toBe(0);
    expect(lintExitCode(clean, { requireComplete: true })).toBe(1);
    const strict = run("server-properties", file, "--format", "github", "--require-complete");
    expect(strict.code).toBe(1);
    expect(strict.stdout).toContain("server-properties-stable-subset");
    expect(strict.stdout).toContain(
      "::error title=Lint policy::Failed lint policy --require-complete",
    );
  });

  it("escapes annotation properties, line breaks and legacy workflow commands", () => {
    const report = lint({
      kind: "server-properties",
      path: put("server.properties", "server-port=90000"),
    });
    report.path = "test,a:10%.properties";
    const first = report.diagnostics[0];
    if (!first) throw new Error("Expected a server error");
    first.message = "100%\r\n::error::extra\n##[error]oops";
    const github = formatLintReport(report, "github");
    expect(github).toContain("test%2Ca%3A10%25.properties,line=1");
    expect(github).toContain("100%25");
    expect(github.split("\n")).toHaveLength(2);
    for (const format of ["text", "json", "github"] as const) {
      expect(formatLintReport(report, format)).not.toContain("##[");
    }
    expect(JSON.parse(formatLintReport(report, "json"))).toEqual(report);
  });

  it.each(["paper-jar", "velocity-jar", "fabric-jar"])(
    "reports invalid %s archives as findings",
    (kind) => {
      const file = put("bad.jar", "bad archive");
      const result = run(kind, file, "--format", "json");
      expect(result.code).toBe(1);
      expect(JSON.parse(result.stdout)).toMatchObject({ kind, valid: false });
      if (kind === "fabric-jar") {
        expect(JSON.parse(result.stdout)).toMatchObject({
          validationComplete: false,
          incompleteReasons: ["fabric-archive-unverified"],
        });
      }
    },
  );

  it("checks a Mixin config as text without loading classes", () => {
    const file = put("demo.mixins.json", '{"package":"demo.mixin","mixins":[{"bad":true}]}');
    expect(run("mixin", file).code).toBe(1);
    expect(run("mixin", file, "--version", "1.21").code).toBe(2);
  });

  it("loads a distributed skill and checks local links", () => {
    const dir = join(root, "demo");
    put(
      "demo/SKILL.md",
      "---\nname: demo\ndescription: Example\n---\nSee [More](references/test.md).",
    );
    put(
      "demo/agents/openai.yaml",
      "interface:\n  display_name: Test\n  short_description: Check a sample Minecraft pack\n  default_prompt: Use $demo to check the pack.",
    );
    expect(run("skill", dir).stdout).toContain("skill.reference");
    put("demo/references/test.md", "Use the exact version.");
    expect(run("skill", dir).code).toBe(0);
    put("demo/references/test.md", "Run `minecraft-skills datapack does-not-exist`.");
    expect(run("skill", dir).stdout).toContain("skill.cli-command");
    put("demo/references/test.md", "[missing](./missing.md)");
    expect(run("skill", dir).stdout).toContain("skill.reference");
  });

  it("refuses a linked project root or asset subtree and invalid UTF-8", () => {
    const actual = join(root, "target");
    mkdirSync(actual);
    const link = join(root, "assets");
    symlinkSync(actual, link, process.platform === "win32" ? "junction" : "dir");
    expect(run("resourcepack", root, "--version", "1.21").code).toBe(2);
    expect(run("resourcepack", link, "--version", "1.21").code).toBe(2);
    put("data/demo/function/a.mcfunction", Buffer.from([0xff]));
    expect(run("datapack", root, "--version", "1.21").code).toBe(2);
  });

  it("fails closed on typos, ambiguous roots and unreadable inputs", () => {
    for (const args of [
      [],
      ["unknown", root],
      ["datapack", root],
      ["datapack", root, "--version", "0.0"],
      ["datapack", root, "--version", "1.21", "--max-text-bytes", "100"],
      ["assets", root, "--version", "1.21", "--max-text-bytes", "10", "--max-text-bytes", "20"],
      ["assets", root, "--version", "1.21", "--max-content-nodes", "0"],
      ["assets", root, "--version", "1.21", "--max-model-graph-operations", "9007199254740992"],
      ["resourcepack", root, "--version", "1.21", "--expect-recipe", "demo:a=stone,1"],
      ["assets", root, "--version", "26.2", "--reference-locale", "en_us"],
      ["assets", root, "--version", "26.2", "--required-locale", "en_us"],
      ["datapack", root, "--version", "1.21", root],
      ["skill", root, "--fomat", "github"],
      ["skill", root, "--format", "json", "--format", "github"],
      ["datapack", root, "--version", "1.21", "--version", "1.21"],
      ["paper-jar", join(root, "missing.jar")],
      ["server-properties", join(root, "::error::INJECTED")],
    ]) {
      const result = run(...args);
      expect(result.code, args.join(" ")).toBe(2);
      expect(result.stdout).toBe("");
      expect(result.stderr).not.toContain("INJECTED");
    }
    expect(run("--help").code).toBe(0);
  });
});
